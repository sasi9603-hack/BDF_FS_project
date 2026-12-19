const fs = require('fs');
const { Readable } = require('stream');
const User = require('../../models/User');
const Track = require('../../models/Track');
const Paper = require('../../models/Paper');
const ReviewAssignment = require('../../models/ReviewAssignment');
const Review = require('../../models/Review');
const Decision = require('../../models/Decision');
const { sendSuccess, asyncHandler, AppError } = require('../../services/response');
const {
  generateRankedCsvFromStream,
  generateRankedCsvFromCsvFile,
} = require('../../services/reportService');

const getOverview = asyncHandler(async (_req, res) => {
  const [
    total_authors,
    total_reviewers,
    total_tracks,
    total_papers,
    total_assignments,
    total_reviews,
    total_decisions,
    accepted_papers,
    rejected_papers,
    revision_papers,
    byTrackAgg,
    byStatusAgg,
    topPapersAgg,
  ] = await Promise.all([
    User.countDocuments({ role: 'author' }),
    User.countDocuments({ role: 'reviewer' }),
    Track.countDocuments(),
    Paper.countDocuments(),
    ReviewAssignment.countDocuments(),
    Review.countDocuments(),
    Decision.countDocuments(),
    Decision.countDocuments({ decision: 'accepted' }),
    Decision.countDocuments({ decision: 'rejected' }),
    Decision.countDocuments({ decision: 'revision_required' }),
    Track.aggregate([
      { $lookup: { from: 'papers', localField: '_id', foreignField: 'track_id', as: 'papers' } },
      { $project: { id: { $toString: '$_id' }, track_name: 1, paper_count: { $size: '$papers' } } },
      { $sort: { paper_count: -1, track_name: 1 } },
    ]),
    Paper.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Paper.aggregate([
      { $lookup: { from: 'tracks', localField: 'track_id', foreignField: '_id', as: 'track' } },
      { $unwind: { path: '$track', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'reviewassignments', localField: '_id', foreignField: 'paper_id', as: 'assignments' } },
      { $lookup: { from: 'reviews', localField: 'assignments._id', foreignField: 'assignment_id', as: 'reviews' } },
      {
        $project: {
          id: { $toString: '$_id' },
          title: 1,
          status: 1,
          track_name: '$track.track_name',
          review_count: { $size: '$reviews' },
          average_score: { $round: [{ $avg: '$reviews.score' }, 2] },
        },
      },
      { $match: { review_count: { $gt: 0 } } },
      { $sort: { average_score: -1, review_count: -1 } },
      { $limit: 10 },
    ]),
  ]);

  return sendSuccess(res, 200, 'Conference overview fetched successfully', {
    summary: {
      total_authors,
      total_reviewers,
      total_tracks,
      total_papers,
      total_assignments,
      total_reviews,
      total_decisions,
      accepted_papers,
      rejected_papers,
      revision_papers,
    },
    by_track: byTrackAgg,
    by_status: byStatusAgg.map((s) => ({ status: s._id, count: s.count })),
    top_ranked_papers: topPapersAgg,
  });
});

/**
 * Uses a Mongoose aggregation cursor as an object-mode Readable stream
 * so large review collections are streamed row-by-row into ScoreAggregatorTransform.
 */
const downloadRankedCsv = asyncHandler(async (req, res) => {
  const cursor = Paper.aggregate([
    { $lookup: { from: 'tracks', localField: 'track_id', foreignField: '_id', as: 'track' } },
    { $unwind: { path: '$track', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'decisions', localField: '_id', foreignField: 'paper_id', as: 'decisionDoc' } },
    { $unwind: { path: '$decisionDoc', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'reviewassignments', localField: '_id', foreignField: 'paper_id', as: 'assignment' } },
    { $unwind: { path: '$assignment', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'reviews', localField: 'assignment._id', foreignField: 'assignment_id', as: 'review' } },
    { $unwind: { path: '$review', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        paper_id: { $toString: '$_id' },
        title: 1,
        track_name: { $ifNull: ['$track.track_name', 'Unassigned'] },
        reviewer_id: { $toString: '$assignment.reviewer_id' },
        score: '$review.score',
        recommendation: '$review.recommendation',
        decision: { $ifNull: ['$decisionDoc.decision', '$status'] },
      },
    },
  ]).cursor({ batchSize: 50 });

  const sourceStream = Readable.from(cursor);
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
  if (!report) throw new AppError(500, 'Failed to generate ranked CSV from sample file');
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
