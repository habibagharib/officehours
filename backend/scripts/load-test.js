// Lightweight repeatable NFR5 check using Node's built-in fetch.
// Requires the API and a seeded PostgreSQL database to be available.
const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const concurrency = Number(process.env.CONCURRENCY || 100);
const totalRequests = Number(process.env.REQUESTS || 500);
const targetP95Ms = Number(process.env.P95_TARGET_MS || 2000);
const email = process.env.STUDENT_EMAIL || 'student@guc.de';
const password = process.env.STUDENT_PASSWORD || 'Student123!';

if (!Number.isInteger(concurrency) || concurrency < 1 ||
    !Number.isInteger(totalRequests) || totalRequests < concurrency ||
    !Number.isFinite(targetP95Ms) || targetP95Ms <= 0) {
  console.error('CONCURRENCY and REQUESTS must be positive integers, REQUESTS must be >= CONCURRENCY, and P95_TARGET_MS must be positive.');
  process.exit(2);
}

const percentile = (values, fraction) =>
  values[Math.max(0, Math.ceil(values.length * fraction) - 1)];

async function main() {
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(10000)
  });
  if (!login.ok) throw new Error(`Login failed with HTTP ${login.status}`);
  const { token } = await login.json();
  if (!token) throw new Error('Login response did not contain a token');

  const date = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const endpoints = [
    { path: '/services', auth: false },
    { path: `/slots?date=${date}`, auth: true }
  ];
  const latencies = [];
  const failures = [];
  let nextRequest = 0;
  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const requestNumber = nextRequest++;
      if (requestNumber >= totalRequests) return;
      const endpoint = endpoints[requestNumber % endpoints.length];
      const headers = endpoint.auth ? { authorization: `Bearer ${token}` } : {};
      const requestStartedAt = performance.now();
      try {
        const response = await fetch(`${baseUrl}${endpoint.path}`, {
          headers,
          signal: AbortSignal.timeout(10000)
        });
        await response.arrayBuffer();
        latencies.push(performance.now() - requestStartedAt);
        if (!response.ok) failures.push(`${endpoint.path}: HTTP ${response.status}`);
      } catch (error) {
        latencies.push(performance.now() - requestStartedAt);
        failures.push(`${endpoint.path}: ${error.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  const elapsedMs = performance.now() - startedAt;
  latencies.sort((a, b) => a - b);
  const p95 = percentile(latencies, 0.95);
  const p99 = percentile(latencies, 0.99);
  const successful = totalRequests - failures.length;

  console.log(`Target: p95 < ${targetP95Ms} ms at ${concurrency} concurrent workers`);
  console.log(`Requests: ${totalRequests} (${successful} successful, ${failures.length} failed)`);
  console.log(`Elapsed: ${(elapsedMs / 1000).toFixed(2)} s; throughput: ${(totalRequests / (elapsedMs / 1000)).toFixed(1)} requests/s`);
  console.log(`Latency: p50 ${percentile(latencies, 0.50).toFixed(1)} ms; p95 ${p95.toFixed(1)} ms; p99 ${p99.toFixed(1)} ms; max ${latencies.at(-1).toFixed(1)} ms`);
  for (const failure of failures.slice(0, 10)) console.error(`Failure: ${failure}`);
  if (failures.length > 10) console.error(`... and ${failures.length - 10} more failures`);

  if (failures.length || p95 >= targetP95Ms) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Load test could not run: ${error.message}`);
  process.exitCode = 1;
});
