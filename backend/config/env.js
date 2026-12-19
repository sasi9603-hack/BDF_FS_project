const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const backendRoot = path.resolve(__dirname, '..');

// Warn loudly if JWT_SECRET is missing in non-test environments
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production environment');
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
}

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  dbMode: (process.env.DB_MODE || 'sqlite').toLowerCase(),
  sqliteDbPath: path.resolve(backendRoot, process.env.SQLITE_DB_PATH || './database/conference.sqlite'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  allowChairSignup: String(process.env.ALLOW_CHAIR_SIGNUP || 'false').toLowerCase() === 'true',
  maxFileSizeBytes: (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024,
  uploadDir: path.resolve(backendRoot, process.env.UPLOAD_DIR || './uploads'),
  reportDir: path.resolve(backendRoot, process.env.REPORT_DIR || './reports'),
  logDir: path.resolve(backendRoot, process.env.LOG_DIR || './logs'),
};

module.exports = config;
