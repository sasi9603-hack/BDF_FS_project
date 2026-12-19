const { getDb, all, get, run } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');

const listReviews = asyncHandler(async (req, res) => {
  const db = getDb();
  const { role, id: userId } = req.user;
  const { paper_id } = req.query;

  // Authors can NEVER access confidential reviews
  if (role === 'author') {
    throw new AppError(403, 'Forbidden: authors cannot access confidential reviews');
  }

  const where = [];
  const params = [];

  if (role === 'reviewer') {
    where.push('ra.reviewer_id = ?');
    params.push(userId);
  }
  if (paper_id) {
    where.push('ra.paper_id = ?');
    params.push(Number(paper_id));
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await all(
    db,
    `SELECT r.id, r.assignment_id, r.score, r.comments, r.recommendation, r.submitted_at, r.updated_at,
            ra.paper_id, ra.reviewer_id,
            p.title AS paper_title, p.status AS paper_status,
            t.track_name,
            u.name AS reviewer_name, u.email AS reviewer_email
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     INNER JOIN papers p ON p.id = ra.paper_id
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users u ON u.id = ra.reviewer_id
     ${whereClause}
     ORDER BY r.submitted_at DESC`,
    params
  );

  return sendSuccess(res, 200, 'Reviews fetched successfully', rows);
});

const getReviewsByPaper = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.paperId;

  const paper = await get(db, 'SELECT id, title FROM papers WHERE id = ?', [paperId]);
  if (!paper) {
    throw new AppError(404, 'Paper not found');
  }

  const reviews = await all(
    db,
    `SELECT r.id, r.assignment_id, r.score, r.comments, r.recommendation, r.submitted_at, r.updated_at,
            ra.reviewer_id, u.name AS reviewer_name, u.email AS reviewer_email
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     INNER JOIN users u ON u.id = ra.reviewer_id
     WHERE ra.paper_id = ?
     ORDER BY r.submitted_at DESC`,
    [paperId]
  );

  const avg =
    reviews.length > 0
      ? Number((reviews.reduce((sum, r) => sum + Number(r.score), 0) / reviews.length).toFixed(2))
      : null;

  return sendSuccess(res, 200, 'Paper reviews fetched successfully', {
    paper_id: paper.id,
    paper_title: paper.title,
    review_count: reviews.length,
    average_score: avg,
    reviews,
  });
});

const getReviewById = asyncHandler(async (req, res) => {
  const db = getDb();
  const { role, id: userId } = req.user;
  const review = await get(
    db,
    `SELECT r.*, ra.paper_id, ra.reviewer_id, p.title AS paper_title,
            u.name AS reviewer_name
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     INNER JOIN papers p ON p.id = ra.paper_id
     INNER JOIN users u ON u.id = ra.reviewer_id
     WHERE r.id = ?`,
    [req.params.id]
  );

  if (!review) {
    throw new AppError(404, 'Review not found');
  }

  if (role === 'reviewer' && Number(review.reviewer_id) !== Number(userId)) {
    throw new AppError(403, 'Forbidden: you can only view your own reviews');
  }

  return sendSuccess(res, 200, 'Review fetched successfully', review);
});

const createReview = asyncHandler(async (req, res) => {
  const db = getDb();
  const { assignment_id, paper_id, score, comments, recommendation } = req.body;
  const reviewerId = req.user.id;

  let assignment = null;
  if (assignment_id && /^\d+$/.test(String(assignment_id))) {
    assignment = await get(db, 'SELECT * FROM review_assignments WHERE id = ?', [Number(assignment_id)]);
  } else if (paper_id && /^\d+$/.test(String(paper_id))) {
    assignment = await get(
      db,
      'SELECT * FROM review_assignments WHERE paper_id = ? AND reviewer_id = ?',
      [Number(paper_id), reviewerId]
    );
  } else {
    throw new AppError(400, 'Either assignment_id or paper_id is required');
  }

  if (!assignment) {
    throw new AppError(403, 'Forbidden: you are not assigned to review this paper');
  }
  if (Number(assignment.reviewer_id) !== Number(reviewerId)) {
    throw new AppError(403, 'Forbidden: this review assignment belongs to another reviewer');
  }

  const existing = await get(db, 'SELECT id FROM reviews WHERE assignment_id = ?', [assignment.id]);
  if (existing) {
    throw new AppError(409, 'A review has already been submitted for this assignment. Use PUT to update it.');
  }

  const result = await run(
    db,
    'INSERT INTO reviews (assignment_id, score, comments, recommendation) VALUES (?, ?, ?, ?)',
    [assignment.id, Number(score), comments.trim(), recommendation]
  );

  const created = await get(
    db,
    `SELECT r.*, ra.paper_id, p.title AS paper_title
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     INNER JOIN papers p ON p.id = ra.paper_id
     WHERE r.id = ?`,
    [result.lastID]
  );

  return sendSuccess(res, 201, 'Review submitted successfully', created);
});

const updateReview = asyncHandler(async (req, res) => {
  const db = getDb();
  const reviewId = req.params.id;
  const { score, comments, recommendation } = req.body;

  const existing = await get(
    db,
    `SELECT r.*, ra.reviewer_id
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     WHERE r.id = ?`,
    [reviewId]
  );

  if (!existing) {
    throw new AppError(404, 'Review not found');
  }

  if (Number(existing.reviewer_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only update your own review');
  }

  await run(
    db,
    `UPDATE reviews
     SET score = ?, comments = ?, recommendation = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [Number(score), comments.trim(), recommendation, reviewId]
  );

  const updated = await get(db, 'SELECT * FROM reviews WHERE id = ?', [reviewId]);
  return sendSuccess(res, 200, 'Review updated successfully', updated);
});

const deleteReview = asyncHandler(async (req, res) => {
  const db = getDb();
  const reviewId = req.params.id;

  const existing = await get(
    db,
    `SELECT r.*, ra.reviewer_id
     FROM reviews r
     INNER JOIN review_assignments ra ON ra.id = r.assignment_id
     WHERE r.id = ?`,
    [reviewId]
  );

  if (!existing) {
    throw new AppError(404, 'Review not found');
  }

  if (req.user.role === 'reviewer' && Number(existing.reviewer_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only delete your own review');
  }

  await run(db, 'DELETE FROM reviews WHERE id = ?', [reviewId]);
  return sendSuccess(res, 204);
});

module.exports = {
  listReviews,
  getReviewsByPaper,
  getReviewById,
  createReview,
  updateReview,
  deleteReview,
};
