const mongoose = require('mongoose');
const ReviewAssignment = require('../../models/ReviewAssignment');
const Paper = require('../../models/Paper');
const User = require('../../models/User');
const Review = require('../../models/Review');
const Decision = require('../../models/Decision');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const listAssignments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.paper_id && isValidId(req.query.paper_id)) filter.paper_id = req.query.paper_id;
  if (req.query.reviewer_id && isValidId(req.query.reviewer_id)) filter.reviewer_id = req.query.reviewer_id;

  const assignments = await ReviewAssignment.find(filter)
    .populate({
      path: 'paper_id',
      select: 'title status track_id',
      populate: { path: 'track_id', select: 'track_name' },
    })
    .populate('reviewer_id', 'name email affiliation')
    .sort({ assigned_at: -1 })
    .lean();

  const reviews = await Review.find({ assignment_id: { $in: assignments.map((a) => a._id) } }).lean();
  const revMap = new Map(reviews.map((r) => [String(r.assignment_id), r]));

  const rows = assignments.map((a) => {
    const rev = revMap.get(String(a._id));
    return {
      id: String(a._id),
      paper_id: a.paper_id ? String(a.paper_id._id) : null,
      reviewer_id: a.reviewer_id ? String(a.reviewer_id._id) : null,
      assigned_by: String(a.assigned_by),
      assigned_at: a.assigned_at,
      paper_title: a.paper_id?.title || '',
      paper_status: a.paper_id?.status || '',
      track_name: a.paper_id?.track_id?.track_name || '',
      reviewer_name: a.reviewer_id?.name || '',
      reviewer_email: a.reviewer_id?.email || '',
      reviewer_affiliation: a.reviewer_id?.affiliation || '',
      review_id: rev ? String(rev._id) : null,
      score: rev ? rev.score : null,
      recommendation: rev ? rev.recommendation : null,
      reviewed_at: rev ? rev.submitted_at : null,
    };
  });

  return sendSuccess(res, 200, 'Assignments fetched successfully', rows);
});

const getMyAssignments = asyncHandler(async (req, res) => {
  // Blind review: strictly omit author_id, author_name, author_email, original_filename
  const assignments = await ReviewAssignment.find({ reviewer_id: req.user.id })
    .populate({
      path: 'paper_id',
      select: 'title abstract keywords status submitted_at file_size track_id',
      populate: { path: 'track_id', select: 'track_name' },
    })
    .sort({ assigned_at: -1 })
    .lean();

  const paperIds = assignments.map((a) => a.paper_id?._id).filter(Boolean);
  const [decisions, reviews] = await Promise.all([
    Decision.find({ paper_id: { $in: paperIds } }).lean(),
    Review.find({ assignment_id: { $in: assignments.map((a) => a._id) } }).lean(),
  ]);

  const decMap = new Map(decisions.map((d) => [String(d.paper_id), d]));
  const revMap = new Map(reviews.map((r) => [String(r.assignment_id), r]));

  const sanitized = assignments
    .filter((a) => a.paper_id)
    .map((a) => {
      const dec = decMap.get(String(a.paper_id._id));
      const rev = revMap.get(String(a._id));
      return {
        assignment_id: String(a._id),
        paper_id: String(a.paper_id._id),
        assigned_at: a.assigned_at,
        title: a.paper_id.title,
        abstract: a.paper_id.abstract,
        keywords: a.paper_id.keywords || '',
        status: a.paper_id.status,
        submitted_at: a.paper_id.submitted_at,
        file_size: a.paper_id.file_size,
        track_id: a.paper_id.track_id ? String(a.paper_id.track_id._id) : null,
        track_name: a.paper_id.track_id?.track_name || '',
        decision: dec?.decision || null,
        review_id: rev ? String(rev._id) : null,
        score: rev ? rev.score : null,
        comments: rev ? rev.comments : null,
        recommendation: rev ? rev.recommendation : null,
        reviewed_at: rev ? rev.submitted_at : null,
        original_filename: `blind-manuscript-${a.paper_id._id}.pdf`,
      };
    });

  return sendSuccess(res, 200, 'Assigned papers fetched successfully', sanitized);
});

const createAssignment = asyncHandler(async (req, res) => {
  const { paper_id, reviewer_id } = req.body;
  if (!isValidId(String(paper_id || '')) || !isValidId(String(reviewer_id || ''))) {
    throw new AppError(400, 'Valid paper_id and reviewer_id are required');
  }

  const paper = await Paper.findById(paper_id);
  if (!paper) throw new AppError(404, 'Paper not found');

  const reviewer = await User.findById(reviewer_id);
  if (!reviewer) throw new AppError(404, 'Reviewer not found');
  if (reviewer.role !== 'reviewer') {
    throw new AppError(400, 'Selected user does not have the reviewer role');
  }
  if (String(paper.author_id) === String(reviewer._id)) {
    throw new AppError(409, 'Conflict of interest: an author cannot review their own paper');
  }

  const existing = await ReviewAssignment.findOne({ paper_id: paper._id, reviewer_id: reviewer._id });
  if (existing) {
    throw new AppError(409, 'This reviewer is already assigned to the selected paper');
  }

  const assignment = await ReviewAssignment.create({
    paper_id: paper._id,
    reviewer_id: reviewer._id,
    assigned_by: req.user.id,
  });

  if (paper.status === 'submitted') {
    paper.status = 'under_review';
    await paper.save();
  }

  return sendSuccess(res, 201, 'Reviewer assigned successfully', {
    id: String(assignment._id),
    paper_id: String(paper._id),
    reviewer_id: String(reviewer._id),
    assigned_by: String(req.user.id),
    assigned_at: assignment.assigned_at,
    paper_title: paper.title,
    reviewer_name: reviewer.name,
    reviewer_email: reviewer.email,
  });
});

const deleteAssignment = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Assignment not found');
  const existing = await ReviewAssignment.findById(req.params.id);
  if (!existing) throw new AppError(404, 'Assignment not found');

  await Review.deleteMany({ assignment_id: existing._id });
  await ReviewAssignment.findByIdAndDelete(existing._id);
  return sendSuccess(res, 204);
});

module.exports = {
  listAssignments,
  getMyAssignments,
  createAssignment,
  deleteAssignment,
};
