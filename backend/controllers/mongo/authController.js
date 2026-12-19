const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../../config/env');
const User = require('../../models/User');
const ReviewAssignment = require('../../models/ReviewAssignment');
const { AppError, sendSuccess, asyncHandler } = require('../../services/response');

const signToken = (user) =>
  jwt.sign(
    {
      id: String(user._id || user.id),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

const sanitizeUser = (user) => ({
  id: String(user._id || user.id),
  name: user.name,
  email: user.email,
  role: user.role,
  affiliation: user.affiliation || '',
  created_at: user.created_at,
});

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role = 'author', affiliation = '' } = req.body;

  if (role === 'chair' && !config.allowChairSignup) {
    throw new AppError(
      403,
      'Self-registration as Program Chair is disabled. Contact the conference administrator.'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password_hash: passwordHash,
    role,
    affiliation: String(affiliation || '').trim(),
  });

  const token = signToken(user);
  return sendSuccess(res, 201, 'Registration successful', {
    token,
    user: sanitizeUser(user),
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+password_hash');
  if (!user) {
    throw new AppError(401, 'Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError(401, 'Invalid email or password');
  }

  const token = signToken(user);
  return sendSuccess(res, 200, 'Login successful', {
    token,
    user: sanitizeUser(user),
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError(404, 'User account not found');
  }
  return sendSuccess(res, 200, 'Profile fetched successfully', sanitizeUser(user));
});

const logout = asyncHandler(async (_req, res) =>
  sendSuccess(res, 200, 'Logged out successfully. Please clear your token on the client.')
);

const listReviewers = asyncHandler(async (_req, res) => {
  const reviewers = await User.find({ role: 'reviewer' }).sort({ name: 1 }).lean();
  const counts = await ReviewAssignment.aggregate([
    { $group: { _id: '$reviewer_id', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  const result = reviewers.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    affiliation: u.affiliation || '',
    created_at: u.created_at,
    assigned_count: countMap.get(String(u._id)) || 0,
  }));

  return sendSuccess(res, 200, 'Reviewers fetched successfully', result);
});

module.exports = {
  register,
  login,
  getMe,
  logout,
  listReviewers,
};
