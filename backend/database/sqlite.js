const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const config = require('../config/env');

let dbInstance = null;

const run = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });

const get = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });

const all = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

const each = (db, sql, params, onRow) =>
  new Promise((resolve, reject) => {
    db.each(
      sql,
      params,
      (err, row) => {
        if (err) return reject(err);
        onRow(row);
      },
      (err, count) => {
        if (err) return reject(err);
        resolve(count);
      }
    );
  });

const initializeSchema = async (db) => {
  await run(db, 'PRAGMA foreign_keys = ON');
  await run(db, 'PRAGMA journal_mode = WAL');

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK(length(trim(name)) >= 2),
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('author', 'reviewer', 'chair')),
      affiliation TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  );

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  );

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS papers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL,
      track_id INTEGER NOT NULL,
      title TEXT NOT NULL CHECK(length(trim(title)) >= 3),
      abstract TEXT NOT NULL CHECK(length(trim(abstract)) >= 20),
      keywords TEXT NOT NULL DEFAULT '',
      pdf_path TEXT NOT NULL,
      original_filename TEXT NOT NULL DEFAULT 'manuscript.pdf',
      file_size INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'submitted'
        CHECK(status IN ('submitted', 'under_review', 'accepted', 'rejected', 'revision_required')),
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE RESTRICT
    )`
  );

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS review_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paper_id INTEGER NOT NULL,
      reviewer_id INTEGER NOT NULL,
      assigned_by INTEGER NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(paper_id, reviewer_id),
      FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT
    )`
  );

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL UNIQUE,
      score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 10),
      comments TEXT NOT NULL CHECK(length(trim(comments)) >= 10),
      recommendation TEXT NOT NULL
        CHECK(recommendation IN ('strong_accept', 'accept', 'weak_accept', 'borderline', 'reject', 'strong_reject', 'revision_required')),
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (assignment_id) REFERENCES review_assignments(id) ON DELETE CASCADE
    )`
  );

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paper_id INTEGER NOT NULL UNIQUE,
      chair_id INTEGER NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('accepted', 'rejected', 'revision_required')),
      remarks TEXT NOT NULL DEFAULT '',
      decided_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
      FOREIGN KEY (chair_id) REFERENCES users(id) ON DELETE RESTRICT
    )`
  );

  // Useful indexes for search, filter, and joins
  await run(db, 'CREATE INDEX IF NOT EXISTS idx_papers_track ON papers(track_id)');
  await run(db, 'CREATE INDEX IF NOT EXISTS idx_papers_author ON papers(author_id)');
  await run(db, 'CREATE INDEX IF NOT EXISTS idx_papers_status ON papers(status)');
  await run(db, 'CREATE INDEX IF NOT EXISTS idx_assignments_reviewer ON review_assignments(reviewer_id)');
  await run(db, 'CREATE INDEX IF NOT EXISTS idx_assignments_paper ON review_assignments(paper_id)');
};

const connectSQLite = async (customPath = null) => {
  if (dbInstance && !customPath) return dbInstance;

  const targetPath = customPath || config.sqliteDbPath;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = await new Promise((resolve, reject) => {
    const conn = new sqlite3.Database(targetPath, (err) => {
      if (err) return reject(err);
      resolve(conn);
    });
  });

  await initializeSchema(db);
  if (!customPath) dbInstance = db;
  return db;
};

const getDb = () => {
  if (!dbInstance) {
    throw new Error('SQLite database not initialized. Call connectSQLite() first.');
  }
  return dbInstance;
};

const closeSQLite = async () => {
  if (!dbInstance) return;
  const conn = dbInstance;
  dbInstance = null;
  await new Promise((resolve, reject) => {
    conn.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
};

module.exports = {
  connectSQLite,
  getDb,
  closeSQLite,
  run,
  get,
  all,
  each,
};
