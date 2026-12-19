const fs = require('fs/promises');
const path = require('path');
const config = require('../config/env');

const ensureDirectories = async () => {
  await Promise.all([
    fs.mkdir(config.uploadDir, { recursive: true }),
    fs.mkdir(config.reportDir, { recursive: true }),
    fs.mkdir(config.logDir, { recursive: true }),
    fs.mkdir(path.dirname(config.sqliteDbPath), { recursive: true }),
  ]);
};

const fileExists = async (filePath) => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

const safeDeleteFile = async (filePath) => {
  if (!filePath) return false;
  try {
    await fs.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
};

const verifyPdfMagicBytes = async (filePath) => {
  let handle;
  try {
    handle = await fs.open(filePath, 'r');
    const buffer = Buffer.alloc(5);
    const { bytesRead } = await handle.read(buffer, 0, 5, 0);
    if (bytesRead < 5) return false;
    return buffer.toString('ascii') === '%PDF-';
  } finally {
    if (handle) await handle.close();
  }
};

const appendLog = async (filename, line) => {
  try {
    await fs.mkdir(config.logDir, { recursive: true });
    await fs.appendFile(path.join(config.logDir, filename), `${line}\n`, 'utf8');
  } catch (err) {
    // Avoid crashing request lifecycle if log write fails
    console.error('[Logger] Failed to write log file:', err.message);
  }
};

const resolveSafeUploadPath = (storedFilename) => {
  const safeName = path.basename(storedFilename || '');
  if (!safeName) return null;
  const fullPath = path.resolve(config.uploadDir, safeName);
  if (!fullPath.startsWith(path.resolve(config.uploadDir))) {
    return null;
  }
  return fullPath;
};

module.exports = {
  ensureDirectories,
  fileExists,
  safeDeleteFile,
  verifyPdfMagicBytes,
  appendLog,
  resolveSafeUploadPath,
};
