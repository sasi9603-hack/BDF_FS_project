const { getDb, all, get, run } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');

const listAssignments = asyncHandler(async (req, res) => {
  const db = getDb();
  const { paper_id, reviewer_id } = req.query;
  const where = [];
  const params = [];

  if (paper_id) {
    where.push('ra.paper_id = ?');
    params.push(Number(paper_id));
  }
  if (reviewer_id) {
    where.push('ra.reviewer_id = ?');
    params.push(Number(reviewer_id));
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await all(
    db,
    `SELECT ra.id, ra.paper_id, ra.reviewer_id, ra.assigned_by, ra.assigned_at,
            p.title AS paper_title, p.status AS paper_status,
            t.track_name,
            u.name AS reviewer_name, u.email AS reviewer_email, u.affiliation AS reviewer_affiliation,
            r.id AS review_id, r.score, r.recommendation, r.submitted_at AS reviewed_at
     FROM review_assignments ra
     INNER JOIN papers p ON p.id = ra.paper_id
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users u ON u.id = ra.reviewer_id
     LEFT JOIN reviews r ON r.assignment_id = ra.id
     ${whereClause}
     ORDER BY ra.assigned_at DESC`,
    params
  );

  return sendSuccess(res, 200, 'Assignments fetched successfully', rows);
});

const getMyAssignments = asyncHandler(async (req, res) => {
  const db = getDb();
  // Blind review: strictly omit author_id, author_name, author_email, original_filename
  const rows = await all(
    db,
    `SELECT ra.id AS assignment_id, ra.paper_id, ra.assigned_at,
            p.title, p.abstract, p.keywords, p.status, p.submitted_at, p.file_size,
            t.id AS track_id, t.track_name,
            d.decision,
            r.id AS review_id, r.score, r.comments, r.recommendation, r.submitted_at AS reviewed_at
     FROM review_assignments ra
     INNER JOIN papers p ON p.id = ra.paper_id
     INNER JOIN tracks t ON t.id = p.track_id
     LEFT JOIN decisions d ON d.paper_id = p.id
     LEFT JOIN reviews r ON r.assignment_id = ra.id
     WHERE ra.reviewer_id = ?
     ORDER BY ra.assigned_at DESC`,
    [req.user.id]
  );

  const sanitized = rows.map((row) => ({
    ...row,
    original_filename: `blind-manuscript-${row.paper_id}.pdf`,
  }));

  return sendSuccess(res, 200, 'Assigned papers fetched successfully', sanitized);
});

const createAssignment = asyncHandler(async (req, res) => {
  const db = getDb();
  const { paper_id, reviewer_id } = req.body;

  if (!paper_id || !reviewer_id || !/^\d+$/.test(String(paper_id)) || !/^\d+$/.test(String(reviewer_id))) {
    throw new AppError(400, 'Valid numeric paper_id and reviewer_id are required');
  }

  const paper = await get(db, 'SELECT id, author_id, status FROM papers WHERE id = ?', [Number(paper_id)]);
  if (!paper) {
    throw new AppError(404, 'Paper not found');
  }

  const reviewer = await get(db, 'SELECT id, role, name, email FROM users WHERE id = ?', [Number(reviewer_id)]);
  if (!reviewer) {
    throw new AppError(404, 'Reviewer not found');
  }
  if (reviewer.role !== 'reviewer') {
    throw new AppError(400, 'Selected user does not have the reviewer role');
  }
  if (Number(paper.author_id) === Number(reviewer.id)) {
    throw new AppError(409, 'Conflict of interest: an author cannot review their own paper');
  }

  const existing = await get(
    db,
    'SELECT id FROM review_assignments WHERE paper_id = ? AND reviewer_id = ?',
    [Number(paper_id), Number(reviewer_id)]
  );
  if (existing) {
    throw new AppError(409, 'This reviewer is already assigned to the selected paper');
  }

  const result = await run(
    db,
    'INSERT INTO review_assignments (paper_id, reviewer_id, assigned_by) VALUES (?, ?, ?)',
    [Number(paper_id), Number(reviewer_id), req.user.id]
  );

  // Move paper from submitted -> under_review automatically
  if (paper.status === 'submitted') {
    await run(db, `UPDATE papers SET status = 'under_review', updated_at = datetime('now') WHERE id = ?`, [
      paper.id,
    ]);
  }

  const created = await get(
    db,
    `SELECT ra.*, p.title AS paper_title, u.name AS reviewer_name, u.email AS reviewer_email
     FROM review_assignments ra
     INNER JOIN papers p ON p.id = ra.paper_id
     INNER JOIN users u ON u.id = ra.reviewer_id
     WHERE ra.id = ?`,
    [result.lastID]
  );

  return sendSuccess(res, 201, 'Reviewer assigned successfully', created);
});

const deleteAssignment = asyncHandler(async (req, res) => {
  const db = getDb();
  const assignmentId = req.params.id;
  const existing = await get(db, 'SELECT * FROM review_assignments WHERE id = ?', [assignmentId]);
  if (!existing) {
    throw new AppError(404, 'Assignment not found');
  }

  await run(db, 'DELETE FROM review_assignments WHERE id = ?', [assignmentId]);
  return sendSuccess(res, 204);
});

module.exports = {
  listAssignments,
  getMyAssignments,
  createAssignment,
  deleteAssignment,
};
