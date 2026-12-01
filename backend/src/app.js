const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/auth', require('./routes/auth.routes'));
app.use('/services', require('./routes/services.routes'));
app.use('/slots', require('./routes/slots.routes'));
app.use('/bookings', require('./routes/bookings.routes'));
app.use('/notifications', require('./routes/notifications.routes'));
app.use(require('./middleware/errorHandler'));

module.exports = app;
