const { getDb, all, get, run } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');

const listDecisions = asyncHandler(async (_req, res) => {
  const db = getDb();
  const rows = await all(
    db,
    `SELECT d.id, d.paper_id, d.chair_id, d.decision, d.remarks, d.decided_at, d.updated_at,
            p.title AS paper_title, p.status AS paper_status,
            t.track_name,
            au.name AS author_name,
            ch.name AS chair_name,
            COUNT(r.id) AS review_count,
            ROUND(AVG(r.score), 2) AS average_score
     FROM decisions d
     INNER JOIN papers p ON p.id = d.paper_id
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users au ON au.id = p.author_id
     INNER JOIN users ch ON ch.id = d.chair_id
     LEFT JOIN review_assignments ra ON ra.paper_id = p.id
     LEFT JOIN reviews r ON r.assignment_id = ra.id
     GROUP BY d.id
     ORDER BY d.decided_at DESC`
  );
  return sendSuccess(res, 200, 'Decisions fetched successfully', rows);
});

const getDecisionByPaper = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.paperId;

  const paper = await get(db, 'SELECT id, author_id, title, status FROM papers WHERE id = ?', [paperId]);
  if (!paper) {
    throw new AppError(404, 'Paper not found');
  }

  if (req.user.role === 'author' && Number(paper.author_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only view decisions for your own papers');
  }

  const decision = await get(
    db,
    `SELECT d.id, d.paper_id, d.decision, d.remarks, d.decided_at, d.updated_at,
            p.title AS paper_title, p.status AS paper_status,
            ch.name AS chair_name
     FROM decisions d
     INNER JOIN papers p ON p.id = d.paper_id
     INNER JOIN users ch ON ch.id = d.chair_id
     WHERE d.paper_id = ?`,
    [paperId]
  );

  if (!decision) {
    return sendSuccess(res, 200, 'Decision is still pending', {
      paper_id: paper.id,
      paper_title: paper.title,
      paper_status: paper.status,
      decision: null,
    });
  }

  return sendSuccess(res, 200, 'Decision fetched successfully', decision);
});

const createDecision = asyncHandler(async (req, res) => {
  const db = getDb();
  const { paper_id, decision, remarks = '' } = req.body;

  if (!paper_id || !/^\d+$/.test(String(paper_id))) {
    throw new AppError(400, 'A valid numeric paper_id is required');
  }

  const paper = await get(db, 'SELECT id FROM papers WHERE id = ?', [Number(paper_id)]);
  if (!paper) {
    throw new AppError(404, 'Paper not found');
  }

  const existing = await get(db, 'SELECT id FROM decisions WHERE paper_id = ?', [paper.id]);
  if (existing) {
    throw new AppError(409, 'A decision already exists for this paper. Use PUT to update it.');
  }

  const result = await run(
    db,
    'INSERT INTO decisions (paper_id, chair_id, decision, remarks) VALUES (?, ?, ?, ?)',
    [paper.id, req.user.id, decision, remarks.trim()]
  );

  await run(db, `UPDATE papers SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
    decision,
    paper.id,
  ]);

  const created = await get(
    db,
    `SELECT d.*, p.title AS paper_title, ch.name AS chair_name
     FROM decisions d
     INNER JOIN papers p ON p.id = d.paper_id
     INNER JOIN users ch ON ch.id = d.chair_id
     WHERE d.id = ?`,
    [result.lastID]
  );

  return sendSuccess(res, 201, 'Decision recorded successfully', created);
});

const updateDecision = asyncHandler(async (req, res) => {
  const db = getDb();
  const decisionId = req.params.id;
  const { decision, remarks = '' } = req.body;

  const existing = await get(db, 'SELECT * FROM decisions WHERE id = ?', [decisionId]);
  if (!existing) {
    throw new AppError(404, 'Decision not found');
  }

  await run(
    db,
    `UPDATE decisions
     SET decision = ?, remarks = ?, chair_id = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [decision, remarks.trim(), req.user.id, decisionId]
  );

  await run(db, `UPDATE papers SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
    decision,
    existing.paper_id,
  ]);

  const updated = await get(
    db,
    `SELECT d.*, p.title AS paper_title, ch.name AS chair_name
     FROM decisions d
     INNER JOIN papers p ON p.id = d.paper_id
     INNER JOIN users ch ON ch.id = d.chair_id
     WHERE d.id = ?`,
    [decisionId]
  );

  return sendSuccess(res, 200, 'Decision updated successfully', updated);
});

const deleteDecision = asyncHandler(async (req, res) => {
  const db = getDb();
  const decisionId = req.params.id;

  const existing = await get(db, 'SELECT * FROM decisions WHERE id = ?', [decisionId]);
  if (!existing) {
    throw new AppError(404, 'Decision not found');
  }

  await run(db, 'DELETE FROM decisions WHERE id = ?', [decisionId]);
  const assignmentCount = await get(
    db,
    'SELECT COUNT(*) AS count FROM review_assignments WHERE paper_id = ?',
    [existing.paper_id]
  );
  const nextStatus = assignmentCount.count > 0 ? 'under_review' : 'submitted';
  await run(db, `UPDATE papers SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
    nextStatus,
    existing.paper_id,
  ]);

  return sendSuccess(res, 204);
});

module.exports = {
  listDecisions,
  getDecisionByPaper,
  createDecision,
  updateDecision,
  deleteDecision,
};
