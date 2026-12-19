const mongoose = require('mongoose');
const Track = require('../../models/Track');
const Paper = require('../../models/Paper');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const listTracks = asyncHandler(async (_req, res) => {
  const tracks = await Track.find().sort({ track_name: 1 }).lean();
  const counts = await Paper.aggregate([{ $group: { _id: '$track_id', count: { $sum: 1 } } }]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  const data = tracks.map((t) => ({
    id: String(t._id),
    track_name: t.track_name,
    description: t.description || '',
    paper_count: countMap.get(String(t._id)) || 0,
    created_at: t.created_at,
    updated_at: t.updated_at,
  }));
  return sendSuccess(res, 200, 'Tracks fetched successfully', data);
});

const getTrackById = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Track not found');
  const track = await Track.findById(req.params.id).lean();
  if (!track) throw new AppError(404, 'Track not found');

  const paperCount = await Paper.countDocuments({ track_id: track._id });
  return sendSuccess(res, 200, 'Track fetched successfully', {
    id: String(track._id),
    track_name: track.track_name,
    description: track.description || '',
    paper_count: paperCount,
    created_at: track.created_at,
    updated_at: track.updated_at,
  });
});

const createTrack = asyncHandler(async (req, res) => {
  const { track_name, description = '' } = req.body;
  const trimmedName = track_name.trim();

  const existing = await Track.findOne({
    track_name: { $regex: `^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });
  if (existing) throw new AppError(409, `Track "${trimmedName}" already exists`);

  const track = await Track.create({ track_name: trimmedName, description: description.trim() });
  return sendSuccess(res, 201, 'Track created successfully', track.toJSON());
});

const updateTrack = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Track not found');
  const track = await Track.findById(req.params.id);
  if (!track) throw new AppError(404, 'Track not found');

  const trimmedName = req.body.track_name.trim();
  const conflict = await Track.findOne({
    _id: { $ne: track._id },
    track_name: { $regex: `^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });
  if (conflict) throw new AppError(409, `Another track named "${trimmedName}" already exists`);

  track.track_name = trimmedName;
  if (req.body.description !== undefined) track.description = req.body.description.trim();
  await track.save();

  return sendSuccess(res, 200, 'Track updated successfully', track.toJSON());
});

const deleteTrack = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Track not found');
  const track = await Track.findById(req.params.id);
  if (!track) throw new AppError(404, 'Track not found');

  const paperCount = await Paper.countDocuments({ track_id: track._id });
  if (paperCount > 0) {
    throw new AppError(409, `Cannot delete track because ${paperCount} paper(s) are assigned to it`);
  }

  await Track.findByIdAndDelete(track._id);
  return sendSuccess(res, 204);
});

module.exports = {
  listTracks,
  getTrackById,
  createTrack,
  updateTrack,
  deleteTrack,
};
