const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const requestLogger = require('./middleware/logger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const trackRoutes = require('./routes/trackRoutes');
const paperRoutes = require('./routes/paperRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const decisionRoutes = require('./routes/decisionRoutes');
const reportRoutes = require('./routes/reportRoutes');

const app = express();

// Security & CORS
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin === config.clientUrl || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'X-Report-Filename'],
  })
);

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Request logger
app.use(requestLogger);

// Health check
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'LG-7 Conference Paper Submission and Review API is running',
    data: {
      dbMode: config.dbMode,
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
    },
  });
});

// Primary API routers
app.use('/api/auth', authRoutes);
app.use('/api/tracks', trackRoutes);
app.use('/api/papers', paperRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/decisions', decisionRoutes);
app.use('/api/reports', reportRoutes);

// Convenience alias matching assignment spec (GET /papers?search=...&track=...&decision=...&sort=...&page=...&limit=...)
app.use('/papers', paperRoutes);

// 404 & central error handler
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
