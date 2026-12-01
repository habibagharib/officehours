const http = require('http');
const app = require('./app');
const { attachWebSocketServer } = require('./realtime/wsServer');
const { registerBookingNotificationListener } = require('./events/bookingEvents');

const PORT = process.env.PORT || 3000;
const server = http.createServer(app);

attachWebSocketServer(server);
registerBookingNotificationListener();

server.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
