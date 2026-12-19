const { getDb, all, get, run } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');

const listTracks = asyncHandler(async (_req, res) => {
  const db = getDb();
  const tracks = await all(
    db,
    `SELECT t.id, t.track_name, t.description, t.created_at, t.updated_at,
            COUNT(p.id) AS paper_count
     FROM tracks t
     LEFT JOIN papers p ON p.track_id = t.id
     GROUP BY t.id
     ORDER BY t.track_name ASC`
  );
  return sendSuccess(res, 200, 'Tracks fetched successfully', tracks);
});

const getTrackById = asyncHandler(async (req, res) => {
  const db = getDb();
  const track = await get(
    db,
    `SELECT t.id, t.track_name, t.description, t.created_at, t.updated_at,
            COUNT(p.id) AS paper_count
     FROM tracks t
     LEFT JOIN papers p ON p.track_id = t.id
     WHERE t.id = ?
     GROUP BY t.id`,
    [req.params.id]
  );
  if (!track) {
    throw new AppError(404, 'Track not found');
  }
  return sendSuccess(res, 200, 'Track fetched successfully', track);
});

const createTrack = asyncHandler(async (req, res) => {
  const db = getDb();
  const { track_name, description = '' } = req.body;
  const trimmedName = track_name.trim();

  const existing = await get(db, 'SELECT id FROM tracks WHERE track_name = ?', [trimmedName]);
  if (existing) {
    throw new AppError(409, `Track "${trimmedName}" already exists`);
  }

  const result = await run(
    db,
    'INSERT INTO tracks (track_name, description) VALUES (?, ?)',
    [trimmedName, description.trim()]
  );

  const track = await get(db, 'SELECT * FROM tracks WHERE id = ?', [result.lastID]);
  return sendSuccess(res, 201, 'Track created successfully', track);
});

const updateTrack = asyncHandler(async (req, res) => {
  const db = getDb();
  const trackId = req.params.id;
  const { track_name, description } = req.body;

  const existing = await get(db, 'SELECT * FROM tracks WHERE id = ?', [trackId]);
  if (!existing) {
    throw new AppError(404, 'Track not found');
  }

  const trimmedName = track_name.trim();
  const conflict = await get(
    db,
    'SELECT id FROM tracks WHERE track_name = ? AND id != ?',
    [trimmedName, trackId]
  );
  if (conflict) {
    throw new AppError(409, `Another track named "${trimmedName}" already exists`);
  }

  await run(
    db,
    `UPDATE tracks
     SET track_name = ?, description = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [trimmedName, description !== undefined ? description.trim() : existing.description, trackId]
  );

  const updated = await get(db, 'SELECT * FROM tracks WHERE id = ?', [trackId]);
  return sendSuccess(res, 200, 'Track updated successfully', updated);
});

const deleteTrack = asyncHandler(async (req, res) => {
  const db = getDb();
  const trackId = req.params.id;

  const existing = await get(db, 'SELECT id FROM tracks WHERE id = ?', [trackId]);
  if (!existing) {
    throw new AppError(404, 'Track not found');
  }

  const paperCountRow = await get(
    db,
    'SELECT COUNT(*) AS count FROM papers WHERE track_id = ?',
    [trackId]
  );
  if (paperCountRow.count > 0) {
    throw new AppError(
      409,
      `Cannot delete track because ${paperCountRow.count} paper(s) are assigned to it`
    );
  }

  await run(db, 'DELETE FROM tracks WHERE id = ?', [trackId]);
  return sendSuccess(res, 204);
});

module.exports = {
  listTracks,
  getTrackById,
  createTrack,
  updateTrack,
  deleteTrack,
};
