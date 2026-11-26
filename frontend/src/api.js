const getJson = async (url, token) => {
  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { headers });
  const body = await res.json();

  if (!res.ok) {
    throw new Error(body.error || 'Request failed');
  }

  return body;
};

export const fetchServices = () => getJson('/services');

export const fetchSlots = ({ serviceId, date, token }) => {
  const params = new URLSearchParams();

  if (serviceId) params.set('serviceId', serviceId);
  if (date) params.set('date', date);

  return getJson(`/slots?${params}`, token);
};