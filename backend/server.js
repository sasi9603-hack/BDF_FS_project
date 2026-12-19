const config = require('./config/env');
const { ensureDirectories } = require('./services/fileService');
const { connectSQLite, closeSQLite } = require('./database/sqlite');
const app = require('./app');

let server;

const startServer = async () => {
  await ensureDirectories();
  await connectSQLite();

  server = app.listen(config.port, () => {
    console.log(
      `[Server] LG-7 Conference API listening on http://localhost:${config.port} (DB_MODE=${config.dbMode})`
    );
  });
};

const shutdown = async (signal) => {
  console.log(`\n[Server] Received ${signal}. Closing server gracefully...`);
  if (server) {
    server.close(async () => {
      await closeSQLite();
      process.exit(0);
    });
  } else {
    await closeSQLite();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
