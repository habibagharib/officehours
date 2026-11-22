const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Routes are added in Phase 4b, after the tests are written

app.use(require('./middleware/errorHandler'));

module.exports = app;
