const { appendLog } = require('../services/fileService');

const requestLogger = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const userTag = req.user ? `user=${req.user.id}(${req.user.role})` : 'guest';
    const line = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms ${userTag} ip=${req.ip}`;
    if (process.env.NODE_ENV !== 'test') {
      console.log(line);
    }
    appendLog('access.log', line);
  });
  next();
};

module.exports = requestLogger;
