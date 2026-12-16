// Express app (no listen() here). Used by server.js locally and by the
// Netlify function in netlify-functions/api.js when deployed.

const express = require('express');
const cors = require('cors');
const studentRoutes = require('./routes/studentRoutes');
const { ping } = require('./db/connection');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.disable('x-powered-by');

const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '10kb' }));

// GET /api/health -> is the API running and can it reach MongoDB?
app.get('/api/health', async (req, res) => {
  const db = await ping();
  res.status(db.reachable ? 200 : 503).json({
    api: 'running',
    mongodb: db.reachable ? 'reachable' : 'unreachable',
    connectedTo: db.server,
    time: new Date().toISOString()
  });
});

app.use('/api/students', studentRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
