const mongoose = require('mongoose');
const Decision = require('../../models/Decision');
const Paper = require('../../models/Paper');
const ReviewAssignment = require('../../models/ReviewAssignment');
const Review = require('../../models/Review');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const listDecisions = asyncHandler(async (_req, res) => {
  const decisions = await Decision.find()
    .populate({
      path: 'paper_id',
      select: 'title status track_id author_id',
      populate: [
        { path: 'track_id', select: 'track_name' },
        { path: 'author_id', select: 'name' },
      ],
    })
    .populate('chair_id', 'name')
    .sort({ decided_at: -1 })
    .lean();

  const paperIds = decisions.map((d) => d.paper_id?._id).filter(Boolean);
  const assignments = await ReviewAssignment.find({ paper_id: { $in: paperIds } }).lean();
  const reviews = await Review.find({ assignment_id: { $in: assignments.map((a) => a._id) } }).lean();
  const revByAssign = new Map(reviews.map((r) => [String(r.assignment_id), r]));

  const scoreMap = new Map();
  for (const a of assignments) {
    const rev = revByAssign.get(String(a._id));
    if (!rev) continue;
    const pKey = String(a.paper_id);
    if (!scoreMap.has(pKey)) scoreMap.set(pKey, { sum: 0, count: 0 });
    const entry = scoreMap.get(pKey);
    entry.sum += rev.score;
    entry.count += 1;
  }

  const rows = decisions.map((d) => {
    const pId = d.paper_id ? String(d.paper_id._id) : null;
    const stats = pId ? scoreMap.get(pId) : null;
    return {
      id: String(d._id),
      paper_id: pId,
      chair_id: d.chair_id ? String(d.chair_id._id) : null,
      decision: d.decision,
      remarks: d.remarks || '',
      decided_at: d.decided_at,
      updated_at: d.updated_at,
      paper_title: d.paper_id?.title || '',
      paper_status: d.paper_id?.status || '',
      track_name: d.paper_id?.track_id?.track_name || '',
      author_name: d.paper_id?.author_id?.name || '',
      chair_name: d.chair_id?.name || '',
      review_count: stats?.count || 0,
      average_score: stats ? Number((stats.sum / stats.count).toFixed(2)) : null,
    };
  });

  return sendSuccess(res, 200, 'Decisions fetched successfully', rows);
});

const getDecisionByPaper = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.paperId)) throw new AppError(404, 'Paper not found');
  const paper = await Paper.findById(req.params.paperId).lean();
  if (!paper) throw new AppError(404, 'Paper not found');

  if (req.user.role === 'author' && String(paper.author_id) !== String(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only view decisions for your own papers');
  }

  const decision = await Decision.findOne({ paper_id: paper._id })
    .populate('chair_id', 'name')
    .lean();

  if (!decision) {
    return sendSuccess(res, 200, 'Decision is still pending', {
      paper_id: String(paper._id),
      paper_title: paper.title,
      paper_status: paper.status,
      decision: null,
    });
  }

  return sendSuccess(res, 200, 'Decision fetched successfully', {
    id: String(decision._id),
    paper_id: String(paper._id),
    decision: decision.decision,
    remarks: decision.remarks || '',
    decided_at: decision.decided_at,
    updated_at: decision.updated_at,
    paper_title: paper.title,
    paper_status: paper.status,
    chair_name: decision.chair_id?.name || '',
  });
});

const createDecision = asyncHandler(async (req, res) => {
  const { paper_id, decision, remarks = '' } = req.body;
  if (!isValidId(String(paper_id || ''))) {
    throw new AppError(400, 'A valid paper_id is required');
  }

  const paper = await Paper.findById(paper_id);
  if (!paper) throw new AppError(404, 'Paper not found');

  const existing = await Decision.findOne({ paper_id: paper._id });
  if (existing) {
    throw new AppError(409, 'A decision already exists for this paper. Use PUT to update it.');
  }

  const created = await Decision.create({
    paper_id: paper._id,
    chair_id: req.user.id,
    decision,
    remarks: remarks.trim(),
  });

  paper.status = decision;
  await paper.save();

  const populated = await Decision.findById(created._id).populate('chair_id', 'name').lean();
  return sendSuccess(res, 201, 'Decision recorded successfully', {
    id: String(populated._id),
    paper_id: String(paper._id),
    chair_id: String(req.user.id),
    chair_name: populated.chair_id?.name || '',
    paper_title: paper.title,
    decision: populated.decision,
    remarks: populated.remarks,
    decided_at: populated.decided_at,
    updated_at: populated.updated_at,
  });
});

const updateDecision = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Decision not found');
  const existing = await Decision.findById(req.params.id);
  if (!existing) throw new AppError(404, 'Decision not found');

  existing.decision = req.body.decision;
  existing.remarks = (req.body.remarks || '').trim();
  existing.chair_id = req.user.id;
  await existing.save();

  const paper = await Paper.findByIdAndUpdate(
    existing.paper_id,
    { status: req.body.decision },
    { new: true }
  );

  const populated = await Decision.findById(existing._id).populate('chair_id', 'name').lean();
  return sendSuccess(res, 200, 'Decision updated successfully', {
    id: String(populated._id),
    paper_id: String(existing.paper_id),
    chair_id: String(req.user.id),
    chair_name: populated.chair_id?.name || '',
    paper_title: paper?.title || '',
    decision: populated.decision,
    remarks: populated.remarks,
    decided_at: populated.decided_at,
    updated_at: populated.updated_at,
  });
});

const deleteDecision = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Decision not found');
  const existing = await Decision.findById(req.params.id);
  if (!existing) throw new AppError(404, 'Decision not found');

  await Decision.findByIdAndDelete(existing._id);
  const assignCount = await ReviewAssignment.countDocuments({ paper_id: existing.paper_id });
  await Paper.findByIdAndUpdate(existing.paper_id, {
    status: assignCount > 0 ? 'under_review' : 'submitted',
  });
  return sendSuccess(res, 204);
});

module.exports = {
  listDecisions,
  getDecisionByPaper,
  createDecision,
  updateDecision,
  deleteDecision,
};
