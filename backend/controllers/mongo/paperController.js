const path = require('path');
const mongoose = require('mongoose');
const Paper = require('../../models/Paper');
const Track = require('../../models/Track');
const ReviewAssignment = require('../../models/ReviewAssignment');
const Review = require('../../models/Review');
const Decision = require('../../models/Decision');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');
const {
  safeDeleteFile,
  verifyPdfMagicBytes,
  fileExists,
  resolveSafeUploadPath,
} = require('../../services/fileService');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatPaperForRole = (paperDoc, role, extras = {}) => {
  const trackObj = paperDoc.track_id && typeof paperDoc.track_id === 'object' ? paperDoc.track_id : null;
  const authorObj = paperDoc.author_id && typeof paperDoc.author_id === 'object' ? paperDoc.author_id : null;

  const base = {
    id: String(paperDoc._id),
    title: paperDoc.title,
    abstract: paperDoc.abstract,
    keywords: paperDoc.keywords || '',
    track_id: trackObj ? String(trackObj._id) : String(paperDoc.track_id),
    track_name: trackObj ? trackObj.track_name : extras.track_name || '',
    status: paperDoc.status,
    decision: extras.decision || null,
    decision_remarks: extras.decision_remarks || null,
    decided_at: extras.decided_at || null,
    submitted_at: paperDoc.submitted_at,
    updated_at: paperDoc.updated_at,
    file_size: paperDoc.file_size,
    has_pdf: Boolean(paperDoc.pdf_path),
  };

  if (role === 'reviewer') {
    // Blind review: never expose author identity or original filename
    return {
      ...base,
      original_filename: `blind-manuscript-${paperDoc._id}.pdf`,
      assignment_id: extras.assignment_id || null,
      my_review_id: extras.my_review_id || null,
      my_review_score: extras.my_review_score || null,
      my_review_recommendation: extras.my_review_recommendation || null,
      my_review_comments: extras.my_review_comments || null,
    };
  }

  if (role === 'author') {
    return {
      ...base,
      author_id: authorObj ? String(authorObj._id) : String(paperDoc.author_id),
      author_name: authorObj ? authorObj.name : extras.author_name || '',
      author_email: authorObj ? authorObj.email : extras.author_email || '',
      original_filename: paperDoc.original_filename,
    };
  }

  return {
    ...base,
    author_id: authorObj ? String(authorObj._id) : String(paperDoc.author_id),
    author_name: authorObj ? authorObj.name : extras.author_name || '',
    author_email: authorObj ? authorObj.email : extras.author_email || '',
    original_filename: paperDoc.original_filename,
    assignment_count: Number(extras.assignment_count || 0),
    review_count: Number(extras.review_count || 0),
    average_score:
      extras.average_score !== null && extras.average_score !== undefined
        ? Number(Number(extras.average_score).toFixed(2))
        : null,
  };
};

const listPapers = asyncHandler(async (req, res) => {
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
  const skip = (pageNum - 1) * limitNum;

  const filter = {};
  if (role === 'author') {
    filter.author_id = new mongoose.Types.ObjectId(userId);
  } else if (role === 'reviewer') {
    const myAssignments = await ReviewAssignment.find({ reviewer_id: userId }).select('paper_id').lean();
    const assignedIds = myAssignments.map((a) => a.paper_id);
    filter._id = { $in: assignedIds };
  }

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: rx }, { abstract: rx }, { keywords: rx }];
  }

  if (track && track.trim()) {
    if (isValidId(track.trim())) {
      filter.track_id = new mongoose.Types.ObjectId(track.trim());
    } else {
      const matchedTrack = await Track.findOne({
        track_name: new RegExp(`^${escapeRegex(track.trim())}$`, 'i'),
      }).lean();
      if (!matchedTrack) {
        return sendSuccess(res, 200, 'Papers fetched successfully', [], {
          total: 0,
          page: pageNum,
          limit: limitNum,
          totalPages: 1,
        });
      }
      filter.track_id = matchedTrack._id;
    }
  }

  if (status && status.trim()) {
    filter.status = status.trim().toLowerCase();
  }

  if (decision && decision.trim()) {
    const dVal = decision.trim().toLowerCase();
    if (dVal === 'pending') {
      const decidedIds = await Decision.distinct('paper_id');
      filter._id = filter._id
        ? { ...filter._id, $nin: decidedIds }
        : { $nin: decidedIds };
    } else {
      const matchingDecisions = await Decision.find({ decision: dVal }).select('paper_id').lean();
      const ids = matchingDecisions.map((d) => d.paper_id);
      if (filter._id && filter._id.$in) {
        const idSet = new Set(ids.map(String));
        filter._id = { $in: filter._id.$in.filter((id) => idSet.has(String(id))) };
      } else {
        filter._id = { $in: ids };
      }
    }
  }

  const sortDir = String(order).toLowerCase() === 'asc' ? 1 : -1;

  // Use MongoDB Aggregation with $lookup when sorting by averageScore so pagination is accurate!
  if (sort === 'averageScore' && role === 'chair') {
    const total = await Paper.countDocuments(filter);
    const aggRows = await Paper.aggregate([
      { $match: filter },
      { $lookup: { from: 'tracks', localField: 'track_id', foreignField: '_id', as: 'track' } },
      { $unwind: { path: '$track', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'users', localField: 'author_id', foreignField: '_id', as: 'author' } },
      { $unwind: { path: '$author', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'decisions', localField: '_id', foreignField: 'paper_id', as: 'decisionDoc' } },
      { $unwind: { path: '$decisionDoc', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'reviewassignments',
          localField: '_id',
          foreignField: 'paper_id',
          as: 'assignments',
        },
      },
      {
        $lookup: {
          from: 'reviews',
          localField: 'assignments._id',
          foreignField: 'assignment_id',
          as: 'reviews',
        },
      },
      {
        $addFields: {
          assignment_count: { $size: '$assignments' },
          review_count: { $size: '$reviews' },
          average_score: {
            $cond: [
              { $gt: [{ $size: '$reviews' }, 0] },
              { $avg: '$reviews.score' },
              null,
            ],
          },
          has_score: { $cond: [{ $gt: [{ $size: '$reviews' }, 0] }, 0, 1] },
        },
      },
      { $sort: { has_score: 1, average_score: sortDir, submitted_at: -1 } },
      { $skip: skip },
      { $limit: limitNum },
    ]);

    const papers = aggRows.map((row) =>
      formatPaperForRole(row, 'chair', {
        track_name: row.track?.track_name || '',
        author_name: row.author?.name || '',
        author_email: row.author?.email || '',
        decision: row.decisionDoc?.decision || null,
        decision_remarks: row.decisionDoc?.remarks || null,
        decided_at: row.decisionDoc?.decided_at || null,
        assignment_count: row.assignment_count,
        review_count: row.review_count,
        average_score: row.average_score,
      })
    );

    return sendSuccess(res, 200, 'Papers fetched successfully', papers, {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    });
  }

  // Standard Mongoose populate() path demonstrating populated references
  let sortObj = { submitted_at: sortDir, _id: sortDir };
  if (sort === 'title') {
    sortObj = { title: sortDir };
  }

  const [total, docs] = await Promise.all([
    Paper.countDocuments(filter),
    Paper.find(filter)
      .populate('track_id', 'track_name description')
      .populate(role === 'reviewer' ? '' : 'author_id', 'name email affiliation')
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum)
      .lean(),
  ]);

  const paperIds = docs.map((d) => d._id);
  const decisions = await Decision.find({ paper_id: { $in: paperIds } }).lean();
  const decisionMap = new Map(decisions.map((d) => [String(d.paper_id), d]));

  const assignmentStats = new Map();
  const reviewerExtras = new Map();

  if (role === 'chair') {
    const assignments = await ReviewAssignment.find({ paper_id: { $in: paperIds } }).lean();
    const assignmentIds = assignments.map((a) => a._id);
    const reviews = await Review.find({ assignment_id: { $in: assignmentIds } }).lean();
    const reviewByAssign = new Map(reviews.map((r) => [String(r.assignment_id), r]));

    for (const a of assignments) {
      const pKey = String(a.paper_id);
      if (!assignmentStats.has(pKey)) assignmentStats.set(pKey, { aCount: 0, rCount: 0, sum: 0 });
      const st = assignmentStats.get(pKey);
      st.aCount += 1;
      const rev = reviewByAssign.get(String(a._id));
      if (rev) {
        st.rCount += 1;
        st.sum += rev.score;
      }
    }
  } else if (role === 'reviewer') {
    const myAss = await ReviewAssignment.find({
      paper_id: { $in: paperIds },
      reviewer_id: userId,
    }).lean();
    const myRev = await Review.find({ assignment_id: { $in: myAss.map((a) => a._id) } }).lean();
    const revMap = new Map(myRev.map((r) => [String(r.assignment_id), r]));
    for (const a of myAss) {
      const r = revMap.get(String(a._id));
      reviewerExtras.set(String(a.paper_id), {
        assignment_id: String(a._id),
        my_review_id: r ? String(r._id) : null,
        my_review_score: r ? r.score : null,
        my_review_recommendation: r ? r.recommendation : null,
      });
    }
  }

  const papers = docs.map((doc) => {
    const key = String(doc._id);
    const dec = decisionMap.get(key);
    const st = assignmentStats.get(key);
    const rExt = reviewerExtras.get(key) || {};
    return formatPaperForRole(doc, role, {
      decision: dec?.decision || null,
      decision_remarks: dec?.remarks || null,
      decided_at: dec?.decided_at || null,
      assignment_count: st?.aCount || 0,
      review_count: st?.rCount || 0,
      average_score: st && st.rCount > 0 ? st.sum / st.rCount : null,
      ...rExt,
    });
  });

  return sendSuccess(res, 200, 'Papers fetched successfully', papers, {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  });
});

const getPaperById = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Paper not found');
  const { role, id: userId } = req.user;

  const query = Paper.findById(req.params.id).populate('track_id', 'track_name description');
  if (role !== 'reviewer') {
    query.populate('author_id', 'name email affiliation');
  }
  const doc = await query.lean();
  if (!doc) throw new AppError(404, 'Paper not found');

  const rawAuthorId = doc.author_id?._id ? String(doc.author_id._id) : String(doc.author_id);
  if (role === 'author' && rawAuthorId !== String(userId)) {
    throw new AppError(403, 'Forbidden: you can only view your own submitted papers');
  }

  const dec = await Decision.findOne({ paper_id: doc._id }).lean();

  if (role === 'reviewer') {
    const assignment = await ReviewAssignment.findOne({ paper_id: doc._id, reviewer_id: userId }).lean();
    if (!assignment) {
      throw new AppError(403, 'Forbidden: this paper is not assigned to you for review');
    }
    const myReview = await Review.findOne({ assignment_id: assignment._id }).lean();
    return sendSuccess(
      res,
      200,
      'Paper fetched successfully (blind review view)',
      formatPaperForRole(doc, 'reviewer', {
        decision: dec?.decision || null,
        decision_remarks: dec?.remarks || null,
        decided_at: dec?.decided_at || null,
        assignment_id: String(assignment._id),
        my_review_id: myReview ? String(myReview._id) : null,
        my_review_score: myReview ? myReview.score : null,
        my_review_recommendation: myReview ? myReview.recommendation : null,
        my_review_comments: myReview ? myReview.comments : null,
      })
    );
  }

  let extras = {
    decision: dec?.decision || null,
    decision_remarks: dec?.remarks || null,
    decided_at: dec?.decided_at || null,
  };

  if (role === 'chair') {
    const assignments = await ReviewAssignment.find({ paper_id: doc._id }).lean();
    const reviews = await Review.find({ assignment_id: { $in: assignments.map((a) => a._id) } }).lean();
    extras = {
      ...extras,
      assignment_count: assignments.length,
      review_count: reviews.length,
      average_score:
        reviews.length > 0 ? reviews.reduce((s, r) => s + r.score, 0) / reviews.length : null,
    };
  }

  return sendSuccess(res, 200, 'Paper fetched successfully', formatPaperForRole(doc, role, extras));
});

const submitPaper = asyncHandler(async (req, res) => {
  const { title, abstract, track_id, keywords = '' } = req.body;
  const uploadedFile = req.file;

  const cleanup = async () => {
    if (uploadedFile?.path) await safeDeleteFile(uploadedFile.path);
  };

  try {
    const errors = [];
    if (!title || String(title).trim().length < 3) {
      errors.push({ field: 'title', message: 'Title must be at least 3 characters long' });
    }
    if (!abstract || String(abstract).trim().length < 20) {
      errors.push({ field: 'abstract', message: 'Abstract must be at least 20 characters long' });
    }
    if (!track_id || !isValidId(String(track_id))) {
      errors.push({ field: 'track_id', message: 'A valid track_id is required' });
    }
    if (!uploadedFile) {
      errors.push({ field: 'pdf', message: 'A PDF manuscript file is required' });
    }
    if (errors.length > 0) throw new AppError(400, 'Validation failed', errors);

    const isValidPdf = await verifyPdfMagicBytes(uploadedFile.path);
    if (!isValidPdf) {
      throw new AppError(400, 'Uploaded file is not a valid PDF document (invalid file signature)');
    }

    const track = await Track.findById(track_id);
    if (!track) throw new AppError(404, 'Selected track does not exist');

    const created = await Paper.create({
      author_id: req.user.id,
      track_id: track._id,
      title: String(title).trim(),
      abstract: String(abstract).trim(),
      keywords: String(keywords || '').trim(),
      pdf_path: uploadedFile.filename,
      original_filename: path.basename(uploadedFile.originalname || 'manuscript.pdf'),
      file_size: uploadedFile.size,
      status: 'submitted',
    });

    const populated = await Paper.findById(created._id)
      .populate('track_id', 'track_name')
      .populate('author_id', 'name email')
      .lean();

    return sendSuccess(res, 201, 'Paper submitted successfully', formatPaperForRole(populated, req.user.role));
  } catch (err) {
    await cleanup();
    throw err;
  }
});

const updatePaper = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(404, 'Paper not found');
  }
  const existing = await Paper.findById(req.params.id);
  if (!existing) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(404, 'Paper not found');
  }

  if (req.user.role === 'author' && String(existing.author_id) !== String(req.user.id)) {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(403, 'Forbidden: you can only update your own papers');
  }

  const decision = await Decision.findOne({ paper_id: existing._id });
  if (req.user.role === 'author' && decision && decision.decision !== 'revision_required') {
    if (req.file) await safeDeleteFile(req.file.path);
    throw new AppError(409, `Cannot update paper after final decision (${decision.decision})`);
  }

  if (req.body.title !== undefined) existing.title = String(req.body.title).trim();
  if (req.body.abstract !== undefined) existing.abstract = String(req.body.abstract).trim();
  if (req.body.keywords !== undefined) existing.keywords = String(req.body.keywords).trim();
  if (req.body.track_id !== undefined) {
    if (!isValidId(String(req.body.track_id))) {
      if (req.file) await safeDeleteFile(req.file.path);
      throw new AppError(400, 'Valid track_id is required');
    }
    const track = await Track.findById(req.body.track_id);
    if (!track) {
      if (req.file) await safeDeleteFile(req.file.path);
      throw new AppError(404, 'Selected track does not exist');
    }
    existing.track_id = track._id;
  }

  let oldFileToDelete = null;
  if (req.file) {
    const valid = await verifyPdfMagicBytes(req.file.path);
    if (!valid) {
      await safeDeleteFile(req.file.path);
      throw new AppError(400, 'Uploaded file is not a valid PDF document');
    }
    oldFileToDelete = resolveSafeUploadPath(existing.pdf_path);
    existing.pdf_path = req.file.filename;
    existing.original_filename = path.basename(req.file.originalname || 'manuscript.pdf');
    existing.file_size = req.file.size;
  }

  await existing.save();
  if (oldFileToDelete) await safeDeleteFile(oldFileToDelete);

  const populated = await Paper.findById(existing._id)
    .populate('track_id', 'track_name')
    .populate('author_id', 'name email')
    .lean();

  return sendSuccess(
    res,
    200,
    'Paper updated successfully',
    formatPaperForRole(populated, req.user.role, {
      decision: decision?.decision || null,
      decision_remarks: decision?.remarks || null,
      decided_at: decision?.decided_at || null,
    })
  );
});

const deletePaper = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Paper not found');
  const existing = await Paper.findById(req.params.id);
  if (!existing) throw new AppError(404, 'Paper not found');

  if (req.user.role === 'author' && String(existing.author_id) !== String(req.user.id)) {
    throw new AppError(403, 'Forbidden: you can only delete your own papers');
  }

  const decision = await Decision.findOne({ paper_id: existing._id });
  if (req.user.role === 'author' && decision) {
    throw new AppError(409, 'Cannot withdraw paper after a decision has been recorded');
  }

  const assignments = await ReviewAssignment.find({ paper_id: existing._id }).select('_id');
  await Review.deleteMany({ assignment_id: { $in: assignments.map((a) => a._id) } });
  await ReviewAssignment.deleteMany({ paper_id: existing._id });
  await Decision.deleteOne({ paper_id: existing._id });
  await Paper.findByIdAndDelete(existing._id);

  const fullPath = resolveSafeUploadPath(existing.pdf_path);
  if (fullPath) await safeDeleteFile(fullPath);

  return sendSuccess(res, 204);
});

const downloadPaperPdf = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Paper not found');
  const { role, id: userId } = req.user;
  const paper = await Paper.findById(req.params.id).lean();
  if (!paper) throw new AppError(404, 'Paper not found');

  if (role === 'author' && String(paper.author_id) !== String(userId)) {
    throw new AppError(403, 'Forbidden: you can only download your own papers');
  }

  if (role === 'reviewer') {
    const assigned = await ReviewAssignment.findOne({ paper_id: paper._id, reviewer_id: userId });
    if (!assigned) throw new AppError(403, 'Forbidden: this paper is not assigned to you');
  }

  const fullPath = resolveSafeUploadPath(paper.pdf_path);
  if (!fullPath || !(await fileExists(fullPath))) {
    throw new AppError(404, 'Manuscript PDF file is missing on server');
  }

  const downloadName =
    role === 'reviewer' ? `blind-manuscript-${paper._id}.pdf` : paper.original_filename || `paper-${paper._id}.pdf`;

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
