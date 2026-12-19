const config = require('./config/env');
const { ensureDirectories } = require('./services/fileService');
const { connectSQLite, closeSQLite } = require('./database/sqlite');
const { connectMongo, closeMongo } = require('./database/mongo');
const app = require('./app');

let server;

const isMongoMode = () => config.dbMode === 'mongodb' || config.dbMode === 'mongo';

const maskMongoUri = (uri) => String(uri || '').replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:****@');

const connectDatabase = async () => {
  if (isMongoMode()) {
    await connectMongo();
    console.log(`[Database] Connected to MongoDB (${maskMongoUri(config.mongodbUri)})`);
  } else {
    await connectSQLite();
    console.log(`[Database] Connected to SQLite (${config.sqliteDbPath})`);
  }
};

const closeDatabase = async () => {
  if (isMongoMode()) {
    await closeMongo();
  } else {
    await closeSQLite();
  }
};

const startServer = async () => {
  await ensureDirectories();
  await connectDatabase();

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
      await closeDatabase();
      process.exit(0);
    });
  } else {
    await closeDatabase();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
