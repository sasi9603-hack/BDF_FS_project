const mongoose = require('mongoose');
const Review = require('../../models/Review');
const ReviewAssignment = require('../../models/ReviewAssignment');
const Paper = require('../../models/Paper');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const listReviews = asyncHandler(async (req, res) => {
  const { role, id: userId } = req.user;
  if (role === 'author') {
    throw new AppError(403, 'Forbidden: authors cannot access confidential reviews');
  }

  const assignmentFilter = {};
  if (role === 'reviewer') assignmentFilter.reviewer_id = userId;
  if (req.query.paper_id && isValidId(req.query.paper_id)) assignmentFilter.paper_id = req.query.paper_id;

  const matchingAssignments = await ReviewAssignment.find(assignmentFilter).select('_id').lean();
  const reviews = await Review.find({ assignment_id: { $in: matchingAssignments.map((a) => a._id) } })
    .populate({
      path: 'assignment_id',
      populate: [
        {
          path: 'paper_id',
          select: 'title status track_id',
          populate: { path: 'track_id', select: 'track_name' },
        },
        { path: 'reviewer_id', select: 'name email' },
      ],
    })
    .sort({ submitted_at: -1 })
    .lean();

  const rows = reviews.map((r) => ({
    id: String(r._id),
    assignment_id: r.assignment_id ? String(r.assignment_id._id) : null,
    score: r.score,
    comments: r.comments,
    recommendation: r.recommendation,
    submitted_at: r.submitted_at,
    updated_at: r.updated_at,
    paper_id: r.assignment_id?.paper_id ? String(r.assignment_id.paper_id._id) : null,
    reviewer_id: r.assignment_id?.reviewer_id ? String(r.assignment_id.reviewer_id._id) : null,
    paper_title: r.assignment_id?.paper_id?.title || '',
    paper_status: r.assignment_id?.paper_id?.status || '',
    track_name: r.assignment_id?.paper_id?.track_id?.track_name || '',
    reviewer_name: r.assignment_id?.reviewer_id?.name || '',
    reviewer_email: r.assignment_id?.reviewer_id?.email || '',
  }));

  return sendSuccess(res, 200, 'Reviews fetched successfully', rows);
});

const getReviewsByPaper = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.paperId)) throw new AppError(404, 'Paper not found');
  const paper = await Paper.findById(req.params.paperId).lean();
  if (!paper) throw new AppError(404, 'Paper not found');

  const assignments = await ReviewAssignment.find({ paper_id: paper._id }).select('_id').lean();
  const reviews = await Review.find({ assignment_id: { $in: assignments.map((a) => a._id) } })
    .populate({
      path: 'assignment_id',
      populate: { path: 'reviewer_id', select: 'name email' },
    })
    .sort({ submitted_at: -1 })
    .lean();

  const formatted = reviews.map((r) => ({
    id: String(r._id),
    assignment_id: String(r.assignment_id._id),
    score: r.score,
    comments: r.comments,
    recommendation: r.recommendation,
    submitted_at: r.submitted_at,
    updated_at: r.updated_at,
    reviewer_id: r.assignment_id?.reviewer_id ? String(r.assignment_id.reviewer_id._id) : null,
    reviewer_name: r.assignment_id?.reviewer_id?.name || '',
    reviewer_email: r.assignment_id?.reviewer_id?.email || '',
  }));

  const avg =
    formatted.length > 0
      ? Number((formatted.reduce((sum, r) => sum + r.score, 0) / formatted.length).toFixed(2))
      : null;

  return sendSuccess(res, 200, 'Paper reviews fetched successfully', {
    paper_id: String(paper._id),
    paper_title: paper.title,
    review_count: formatted.length,
    average_score: avg,
    reviews: formatted,
  });
});

const getReviewById = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Review not found');
  const r = await Review.findById(req.params.id)
    .populate({
      path: 'assignment_id',
      populate: [
        { path: 'paper_id', select: 'title' },
        { path: 'reviewer_id', select: 'name' },
      ],
    })
    .lean();
  if (!r) throw new AppError(404, 'Review not found');

  const ownerId = r.assignment_id?.reviewer_id?._id
    ? String(r.assignment_id.reviewer_id._id)
    : null;
  if (req.user.role === 'reviewer' && ownerId !== String(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only view your own reviews');
  }

  return sendSuccess(res, 200, 'Review fetched successfully', {
    id: String(r._id),
    assignment_id: String(r.assignment_id._id),
    paper_id: r.assignment_id?.paper_id ? String(r.assignment_id.paper_id._id) : null,
    paper_title: r.assignment_id?.paper_id?.title || '',
    reviewer_id: ownerId,
    reviewer_name: r.assignment_id?.reviewer_id?.name || '',
    score: r.score,
    comments: r.comments,
    recommendation: r.recommendation,
    submitted_at: r.submitted_at,
    updated_at: r.updated_at,
  });
});

const createReview = asyncHandler(async (req, res) => {
  const { assignment_id, paper_id, score, comments, recommendation } = req.body;
  const reviewerId = req.user.id;

  let assignment = null;
  if (assignment_id && isValidId(String(assignment_id))) {
    assignment = await ReviewAssignment.findById(assignment_id).populate('paper_id', 'title');
  } else if (paper_id && isValidId(String(paper_id))) {
    assignment = await ReviewAssignment.findOne({ paper_id, reviewer_id: reviewerId }).populate(
      'paper_id',
      'title'
    );
  } else {
    throw new AppError(400, 'Either assignment_id or paper_id is required');
  }

  if (!assignment) throw new AppError(403, 'Forbidden: you are not assigned to review this paper');
  if (String(assignment.reviewer_id) !== String(reviewerId)) {
    throw new AppError(403, 'Forbidden: this review assignment belongs to another reviewer');
  }

  const existing = await Review.findOne({ assignment_id: assignment._id });
  if (existing) {
    throw new AppError(409, 'A review has already been submitted for this assignment. Use PUT to update it.');
  }

  const created = await Review.create({
    assignment_id: assignment._id,
    score: Number(score),
    comments: comments.trim(),
    recommendation,
  });

  return sendSuccess(res, 201, 'Review submitted successfully', {
    ...created.toJSON(),
    paper_id: assignment.paper_id ? String(assignment.paper_id._id) : null,
    paper_title: assignment.paper_id?.title || '',
  });
});

const updateReview = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Review not found');
  const existing = await Review.findById(req.params.id).populate('assignment_id');
  if (!existing) throw new AppError(404, 'Review not found');

  if (String(existing.assignment_id.reviewer_id) !== String(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only update your own review');
  }

  existing.score = Number(req.body.score);
  existing.comments = req.body.comments.trim();
  existing.recommendation = req.body.recommendation;
  await existing.save();

  return sendSuccess(res, 200, 'Review updated successfully', existing.toJSON());
});

const deleteReview = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Review not found');
  const existing = await Review.findById(req.params.id).populate('assignment_id');
  if (!existing) throw new AppError(404, 'Review not found');

  if (req.user.role === 'reviewer' && String(existing.assignment_id.reviewer_id) !== String(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only delete your own review');
  }

  await Review.findByIdAndDelete(existing._id);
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
