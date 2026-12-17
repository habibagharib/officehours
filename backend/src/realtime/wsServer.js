const jwt = require('jsonwebtoken');
const { WebSocketServer, WebSocket } = require('ws');

let wss = null;
let attachedServer = null;
let upgradeHandler = null;
const clientsByUser = new Map();

const extractToken = (req) => {
  const url = new URL(req.url, 'http://localhost');
  const queryToken = url.searchParams.get('token');
  if (queryToken) {
    return queryToken;
  }

  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7);
  }

  return null;
};

const addClient = (userId, socket) => {
  if (!clientsByUser.has(userId)) {
    clientsByUser.set(userId, new Set());
  }
  clientsByUser.get(userId).add(socket);

  socket.on('error', (err) => {
    console.error('Notification WebSocket error:', err.message);
  });

  socket.on('close', () => {
    const sockets = clientsByUser.get(userId);
    if (!sockets) return;
    sockets.delete(socket);
    if (sockets.size === 0) {
      clientsByUser.delete(userId);
    }
  });
};

/**
 * Attaches an authenticated WebSocket server at /ws to an HTTP server.
 */
const attachWebSocketServer = (httpServer) => {
  if (wss) {
    return wss;
  }

  wss = new WebSocketServer({ noServer: true });
  attachedServer = httpServer;

  upgradeHandler = (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws') {
      return;
    }

    const token = extractToken(req);
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      addClient(decoded.id, ws);
      wss.emit('connection', ws, req);
    });
  };

  httpServer.on('upgrade', upgradeHandler);
  return wss;
};

/**
 * Pushes a JSON payload to all active WebSocket connections for userId.
 */
const sendToUser = (userId, payload) => {
  const sockets = clientsByUser.get(userId);
  if (!sockets || sockets.size === 0) {
    return 0;
  }

  const serialized = JSON.stringify(payload);
  let delivered = 0;

  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(serialized, (err) => {
          if (err) console.error('Notification WebSocket send failed:', err.message);
        });
        // Counts accepted send attempts, not browser acknowledgements.
        delivered += 1;
      } catch (err) {
        // A broken connection must not stop delivery to other windows.
        console.error('Notification WebSocket send failed:', err.message);
      }
    }
  }

  return delivered;
};

const closeWebSocketServer = async () => {
  for (const sockets of clientsByUser.values()) {
    for (const socket of sockets) {
      socket.terminate();
    }
  }
  clientsByUser.clear();

  if (attachedServer && upgradeHandler) {
    attachedServer.removeListener('upgrade', upgradeHandler);
  }
  attachedServer = null;
  upgradeHandler = null;

  if (wss) {
    await new Promise((resolve) => wss.close(resolve));
    wss = null;
  }
};

module.exports = {
  attachWebSocketServer,
  sendToUser,
  closeWebSocketServer,
};
