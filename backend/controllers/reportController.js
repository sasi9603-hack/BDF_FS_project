const fs = require('fs');
const { getDb, get, all } = require('../database/sqlite');
const { sendSuccess, asyncHandler, AppError } = require('../services/response');
const {
  createSqliteReviewStream,
  generateRankedCsvFromStream,
  generateRankedCsvFromCsvFile,
} = require('../services/reportService');

const getOverview = asyncHandler(async (_req, res) => {
  const db = getDb();
  const [counts, byTrack, byStatus, topPapers] = await Promise.all([
    get(
      db,
      `SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'author') AS total_authors,
        (SELECT COUNT(*) FROM users WHERE role = 'reviewer') AS total_reviewers,
        (SELECT COUNT(*) FROM tracks) AS total_tracks,
        (SELECT COUNT(*) FROM papers) AS total_papers,
        (SELECT COUNT(*) FROM review_assignments) AS total_assignments,
        (SELECT COUNT(*) FROM reviews) AS total_reviews,
        (SELECT COUNT(*) FROM decisions) AS total_decisions,
        (SELECT COUNT(*) FROM decisions WHERE decision = 'accepted') AS accepted_papers,
        (SELECT COUNT(*) FROM decisions WHERE decision = 'rejected') AS rejected_papers,
        (SELECT COUNT(*) FROM decisions WHERE decision = 'revision_required') AS revision_papers`
    ),
    all(
      db,
      `SELECT t.id, t.track_name, COUNT(p.id) AS paper_count
       FROM tracks t
       LEFT JOIN papers p ON p.track_id = t.id
       GROUP BY t.id
       ORDER BY paper_count DESC, t.track_name ASC`
    ),
    all(
      db,
      `SELECT status, COUNT(*) AS count FROM papers GROUP BY status`
    ),
    all(
      db,
      `SELECT p.id, p.title, t.track_name, p.status,
              COUNT(r.id) AS review_count,
              ROUND(AVG(r.score), 2) AS average_score
       FROM papers p
       INNER JOIN tracks t ON t.id = p.track_id
       LEFT JOIN review_assignments ra ON ra.paper_id = p.id
       LEFT JOIN reviews r ON r.assignment_id = ra.id
       GROUP BY p.id
       HAVING review_count > 0
       ORDER BY average_score DESC, review_count DESC
       LIMIT 10`
    ),
  ]);

  return sendSuccess(res, 200, 'Conference overview fetched successfully', {
    summary: counts,
    by_track: byTrack,
    by_status: byStatus,
    top_ranked_papers: topPapers,
  });
});

const downloadRankedCsv = asyncHandler(async (req, res) => {
  const db = getDb();
  const streamSql = `
    SELECT p.id AS paper_id,
           p.title,
           t.track_name,
           ra.reviewer_id,
           r.score,
           r.recommendation,
           COALESCE(d.decision, p.status) AS decision
    FROM papers p
    INNER JOIN tracks t ON t.id = p.track_id
    LEFT JOIN review_assignments ra ON ra.paper_id = p.id
    LEFT JOIN reviews r ON r.assignment_id = ra.id
    LEFT JOIN decisions d ON d.paper_id = p.id
    ORDER BY p.id ASC, r.id ASC`;

  const sourceStream = createSqliteReviewStream(db, streamSql, []);
  const report = await generateRankedCsvFromStream(sourceStream, 'ranked_papers');

  if (req.query.format === 'json') {
    return sendSuccess(res, 200, 'Ranked CSV report generated successfully', {
      filename: report.filename,
      paper_count: report.paperCount,
      review_count: report.reviewCount,
      rankings: report.rankings,
    });
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
  res.setHeader('X-Report-Filename', report.filename);
  const readStream = fs.createReadStream(report.outputPath);
  readStream.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: `Stream error: ${err.message}` });
    } else {
      res.end();
    }
  });
  return readStream.pipe(res);
});

const generateFromSampleCsv = asyncHandler(async (_req, res) => {
  const report = await generateRankedCsvFromCsvFile();
  if (!report) {
    throw new AppError(500, 'Failed to generate ranked CSV from sample file');
  }
  return sendSuccess(res, 200, 'Sample CSV processed via stream pipeline', {
    input_file: report.inputFile,
    output_filename: report.filename,
    paper_count: report.paperCount,
    review_count: report.reviewCount,
    rankings: report.rankings,
  });
});

module.exports = {
  getOverview,
  downloadRankedCsv,
  generateFromSampleCsv,
};
