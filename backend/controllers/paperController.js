const path = require('path');
const { getDb, all, get, run } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');
const {
  safeDeleteFile,
  verifyPdfMagicBytes,
  fileExists,
  resolveSafeUploadPath,
} = require('../services/fileService');

/**
 * Strips confidential review details for authors and strips author identity for blind reviewers.
 */
const formatPaperForRole = (row, role) => {
  const base = {
    id: row.id,
    title: row.title,
    abstract: row.abstract,
    keywords: row.keywords || '',
    track_id: row.track_id,
    track_name: row.track_name,
    status: row.status,
    decision: row.decision || null,
    decision_remarks: row.decision_remarks || null,
    decided_at: row.decided_at || null,
    submitted_at: row.submitted_at,
    updated_at: row.updated_at,
    file_size: row.file_size,
    has_pdf: Boolean(row.pdf_path),
  };

  if (role === 'reviewer') {
    // Blind review: NEVER expose author identity or original filename
    return {
      ...base,
      original_filename: `blind-manuscript-${row.id}.pdf`,
      assignment_id: row.assignment_id || null,
      my_review_id: row.my_review_id || null,
      my_review_score: row.my_review_score || null,
      my_review_recommendation: row.my_review_recommendation || null,
    };
  }

  if (role === 'author') {
    // Authors cannot access confidential review scores/comments/counts
    return {
      ...base,
      author_id: row.author_id,
      author_name: row.author_name,
      author_email: row.author_email,
      original_filename: row.original_filename,
    };
  }

  // Program Chair sees full overview
  return {
    ...base,
    author_id: row.author_id,
    author_name: row.author_name,
    author_email: row.author_email,
    original_filename: row.original_filename,
    assignment_count: Number(row.assignment_count || 0),
    review_count: Number(row.review_count || 0),
    average_score:
      row.average_score !== null && row.average_score !== undefined
        ? Number(Number(row.average_score).toFixed(2))
        : null,
  };
};

const listPapers = asyncHandler(async (req, res) => {
  const db = getDb();
  const { role, id: userId } = req.user;
  const {
    search = '',
    track = '',
    decision = '',
    status = '',
    sort = 'submitted_at',
    order = 'desc',
    page = '1',
    limit = '10',
  } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const offset = (pageNum - 1) * limitNum;

  const where = [];
  const params = [];

  if (role === 'author') {
    where.push('p.author_id = ?');
    params.push(userId);
  } else if (role === 'reviewer') {
    where.push('EXISTS (SELECT 1 FROM review_assignments ra_me WHERE ra_me.paper_id = p.id AND ra_me.reviewer_id = ?)');
    params.push(userId);
  }

  if (search && search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(LOWER(p.title) LIKE LOWER(?) OR LOWER(p.abstract) LIKE LOWER(?) OR LOWER(p.keywords) LIKE LOWER(?))');
    params.push(like, like, like);
  }

  if (track && track.trim()) {
    if (/^\d+$/.test(track.trim())) {
      where.push('p.track_id = ?');
      params.push(Number(track.trim()));
    } else {
      where.push('LOWER(t.track_name) = LOWER(?)');
      params.push(track.trim());
    }
  }

  if (decision && decision.trim()) {
    const dVal = decision.trim().toLowerCase();
    if (dVal === 'pending') {
      where.push('d.decision IS NULL');
    } else {
      where.push('LOWER(d.decision) = LOWER(?)');
      params.push(dVal);
    }
  }

  if (status && status.trim()) {
    where.push('LOWER(p.status) = LOWER(?)');
    params.push(status.trim());
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sortOrder = String(order).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  let orderBySql = `p.submitted_at ${sortOrder}, p.id ${sortOrder}`;
  if (sort === 'averageScore' && role === 'chair') {
    orderBySql = `CASE WHEN average_score IS NULL THEN 1 ELSE 0 END ASC, average_score ${sortOrder}, p.submitted_at DESC`;
  } else if (sort === 'title') {
    orderBySql = `LOWER(p.title) ${sortOrder}`;
  } else if (sort === 'submitted_at' || sort === 'submittedAt') {
    orderBySql = `p.submitted_at ${sortOrder}, p.id ${sortOrder}`;
  }

  const countRow = await get(
    db,
    `SELECT COUNT(DISTINCT p.id) AS total
     FROM papers p
     INNER JOIN tracks t ON t.id = p.track_id
     LEFT JOIN decisions d ON d.paper_id = p.id
     ${whereClause}`,
    params
  );

  const reviewerJoin =
    role === 'reviewer'
      ? `LEFT JOIN review_assignments ra_self ON ra_self.paper_id = p.id AND ra_self.reviewer_id = ${Number(userId)}
         LEFT JOIN reviews r_self ON r_self.assignment_id = ra_self.id`
      : '';
  const reviewerSelect =
    role === 'reviewer'
      ? `, ra_self.id AS assignment_id, r_self.id AS my_review_id, r_self.score AS my_review_score, r_self.recommendation AS my_review_recommendation`
      : '';

  const rows = await all(
    db,
    `SELECT p.*, t.track_name, u.name AS author_name, u.email AS author_email,
            d.decision, d.remarks AS decision_remarks, d.decided_at,
            COUNT(DISTINCT ra.id) AS assignment_count,
            COUNT(DISTINCT r.id) AS review_count,
            AVG(r.score) AS average_score
            ${reviewerSelect}
     FROM papers p
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users u ON u.id = p.author_id
     LEFT JOIN decisions d ON d.paper_id = p.id
     LEFT JOIN review_assignments ra ON ra.paper_id = p.id
     LEFT JOIN reviews r ON r.assignment_id = ra.id
     ${reviewerJoin}
     ${whereClause}
     GROUP BY p.id
     ORDER BY ${orderBySql}
     LIMIT ? OFFSET ?`,
    [...params, limitNum, offset]
  );

  const total = Number(countRow.total || 0);
  const papers = rows.map((row) => formatPaperForRole(row, role));

  return sendSuccess(res, 200, 'Papers fetched successfully', papers, {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  });
});

const getPaperById = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.id;
  const { role, id: userId } = req.user;

  const row = await get(
    db,
    `SELECT p.*, t.track_name, u.name AS author_name, u.email AS author_email,
            d.decision, d.remarks AS decision_remarks, d.decided_at,
            COUNT(DISTINCT ra.id) AS assignment_count,
            COUNT(DISTINCT r.id) AS review_count,
            AVG(r.score) AS average_score
     FROM papers p
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users u ON u.id = p.author_id
     LEFT JOIN decisions d ON d.paper_id = p.id
     LEFT JOIN review_assignments ra ON ra.paper_id = p.id
     LEFT JOIN reviews r ON r.assignment_id = ra.id
     WHERE p.id = ?
     GROUP BY p.id`,
    [paperId]
  );

  if (!row) {
    throw new AppError(404, 'Paper not found');
  }

  if (role === 'author' && Number(row.author_id) !== Number(userId)) {
    throw new AppError(403, 'Forbidden: you can only view your own submitted papers');
  }

  if (role === 'reviewer') {
    const assignment = await get(
      db,
      `SELECT ra.id AS assignment_id, r.id AS my_review_id, r.score AS my_review_score,
              r.comments AS my_review_comments, r.recommendation AS my_review_recommendation
       FROM review_assignments ra
       LEFT JOIN reviews r ON r.assignment_id = ra.id
       WHERE ra.paper_id = ? AND ra.reviewer_id = ?`,
      [paperId, userId]
    );
    if (!assignment) {
      throw new AppError(403, 'Forbidden: this paper is not assigned to you for review');
    }
    const blinded = formatPaperForRole({ ...row, ...assignment }, 'reviewer');
    blinded.my_review_comments = assignment.my_review_comments || null;
    return sendSuccess(res, 200, 'Paper fetched successfully (blind review view)', blinded);
  }

  return sendSuccess(res, 200, 'Paper fetched successfully', formatPaperForRole(row, role));
});

const submitPaper = asyncHandler(async (req, res) => {
  const db = getDb();
  const { title, abstract, track_id, keywords = '' } = req.body;
  const uploadedFile = req.file;

  const cleanup = async () => {
    if (uploadedFile && uploadedFile.path) {
      await safeDeleteFile(uploadedFile.path);
    }
  };

  try {
    const errors = [];
    if (!title || String(title).trim().length < 3) {
      errors.push({ field: 'title', message: 'Title must be at least 3 characters long' });
    }
    if (!abstract || String(abstract).trim().length < 20) {
      errors.push({ field: 'abstract', message: 'Abstract must be at least 20 characters long' });
    }
    if (!track_id || !/^\d+$/.test(String(track_id))) {
      errors.push({ field: 'track_id', message: 'A valid numeric track_id is required' });
    }
    if (!uploadedFile) {
      errors.push({ field: 'pdf', message: 'A PDF manuscript file is required' });
    }
    if (errors.length > 0) {
      throw new AppError(400, 'Validation failed', errors);
    }

    const isValidPdf = await verifyPdfMagicBytes(uploadedFile.path);
    if (!isValidPdf) {
      throw new AppError(400, 'Uploaded file is not a valid PDF document (invalid file signature)');
    }

    const track = await get(db, 'SELECT id, track_name FROM tracks WHERE id = ?', [Number(track_id)]);
    if (!track) {
      throw new AppError(404, 'Selected track does not exist');
    }

    const result = await run(
      db,
      `INSERT INTO papers (author_id, track_id, title, abstract, keywords, pdf_path, original_filename, file_size, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted')`,
      [
        req.user.id,
        Number(track_id),
        String(title).trim(),
        String(abstract).trim(),
        String(keywords || '').trim(),
        uploadedFile.filename,
        path.basename(uploadedFile.originalname || 'manuscript.pdf'),
        uploadedFile.size,
      ]
    );

    const created = await get(
      db,
      `SELECT p.*, t.track_name, u.name AS author_name, u.email AS author_email
       FROM papers p
       INNER JOIN tracks t ON t.id = p.track_id
       INNER JOIN users u ON u.id = p.author_id
       WHERE p.id = ?`,
      [result.lastID]
    );

    return sendSuccess(res, 201, 'Paper submitted successfully', formatPaperForRole(created, req.user.role));
  } catch (err) {
    await cleanup();
    throw err;
  }
});

const updatePaper = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.id;
  const existing = await get(db, 'SELECT * FROM papers WHERE id = ?', [paperId]);

  if (!existing) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(404, 'Paper not found');
  }

  if (req.user.role === 'author' && Number(existing.author_id) !== Number(req.user.id)) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(403, 'Forbidden: you can only update your own papers');
  }

  const decision = await get(db, 'SELECT decision FROM decisions WHERE paper_id = ?', [paperId]);
  if (req.user.role === 'author' && decision && decision.decision !== 'revision_required') {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(409, `Cannot update paper after final decision (${decision.decision})`);
  }

  const newTitle = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  const newAbstract = req.body.abstract !== undefined ? String(req.body.abstract).trim() : existing.abstract;
  const newKeywords = req.body.keywords !== undefined ? String(req.body.keywords).trim() : existing.keywords;
  const newTrackId = req.body.track_id !== undefined ? Number(req.body.track_id) : existing.track_id;

  const errors = [];
  if (newTitle.length < 3) errors.push({ field: 'title', message: 'Title must be at least 3 characters long' });
  if (newAbstract.length < 20) errors.push({ field: 'abstract', message: 'Abstract must be at least 20 characters long' });
  if (!Number.isInteger(newTrackId) || newTrackId < 1) {
    errors.push({ field: 'track_id', message: 'Valid track_id is required' });
  }
  if (errors.length > 0) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(400, 'Validation failed', errors);
  }

  const track = await get(db, 'SELECT id FROM tracks WHERE id = ?', [newTrackId]);
  if (!track) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(404, 'Selected track does not exist');
  }

  let newPdfPath = existing.pdf_path;
  let newOrigName = existing.original_filename;
  let newFileSize = existing.file_size;
  let oldFileToDelete = null;

  if (req.file) {
    const valid = await verifyPdfMagicBytes(req.file.path);
    if (!valid) {
      await safeDeleteFile(req.file.path);
      throw new AppError(400, 'Uploaded file is not a valid PDF document');
    }
    oldFileToDelete = resolveSafeUploadPath(existing.pdf_path);
    newPdfPath = req.file.filename;
    newOrigName = path.basename(req.file.originalname || 'manuscript.pdf');
    newFileSize = req.file.size;
  }

  await run(
    db,
    `UPDATE papers
     SET title = ?, abstract = ?, keywords = ?, track_id = ?, pdf_path = ?, original_filename = ?, file_size = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [newTitle, newAbstract, newKeywords, newTrackId, newPdfPath, newOrigName, newFileSize, paperId]
  );

  if (oldFileToDelete) {
    await safeDeleteFile(oldFileToDelete);
  }

  const updated = await get(
    db,
    `SELECT p.*, t.track_name, u.name AS author_name, u.email AS author_email,
            d.decision, d.remarks AS decision_remarks, d.decided_at
     FROM papers p
     INNER JOIN tracks t ON t.id = p.track_id
     INNER JOIN users u ON u.id = p.author_id
     LEFT JOIN decisions d ON d.paper_id = p.id
     WHERE p.id = ?`,
    [paperId]
  );

  return sendSuccess(res, 200, 'Paper updated successfully', formatPaperForRole(updated, req.user.role));
});

const deletePaper = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.id;
  const existing = await get(db, 'SELECT * FROM papers WHERE id = ?', [paperId]);

  if (!existing) {
    throw new AppError(404, 'Paper not found');
  }

  if (req.user.role === 'author' && Number(existing.author_id) !== Number(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only delete your own papers');
  }

  const decision = await get(db, 'SELECT decision FROM decisions WHERE paper_id = ?', [paperId]);
  if (req.user.role === 'author' && decision) {
    throw new AppError(409, 'Cannot withdraw paper after a decision has been recorded');
  }

  await run(db, 'DELETE FROM papers WHERE id = ?', [paperId]);
  const fullPath = resolveSafeUploadPath(existing.pdf_path);
  if (fullPath) {
    await safeDeleteFile(fullPath);
  }

  return sendSuccess(res, 204);
});

const downloadPaperPdf = asyncHandler(async (req, res) => {
  const db = getDb();
  const paperId = req.params.id;
  const { role, id: userId } = req.user;

  const paper = await get(db, 'SELECT * FROM papers WHERE id = ?', [paperId]);
  if (!paper) {
    throw new AppError(404, 'Paper not found');
  }

  if (role === 'author' && Number(paper.author_id) !== Number(userId)) {
    throw new AppError(403, 'Forbidden: you can only download your own papers');
  }

  if (role === 'reviewer') {
    const assigned = await get(
      db,
      'SELECT id FROM review_assignments WHERE paper_id = ? AND reviewer_id = ?',
      [paperId, userId]
    );
    if (!assigned) {
      throw new AppError(403, 'Forbidden: this paper is not assigned to you');
    }
  }

  const fullPath = resolveSafeUploadPath(paper.pdf_path);
  if (!fullPath || !(await fileExists(fullPath))) {
    throw new AppError(404, 'Manuscript PDF file is missing on server');
  }

  // Blind review: hide original filename from reviewers
  const downloadName =
    role === 'reviewer' ? `blind-manuscript-${paper.id}.pdf` : paper.original_filename || `paper-${paper.id}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${downloadName.replace(/"/g, '')}"`);
  return res.sendFile(fullPath);
});

module.exports = {
  listPapers,
  getPaperById,
  submitPaper,
  updatePaper,
  deletePaper,
  downloadPaperPdf,
};
