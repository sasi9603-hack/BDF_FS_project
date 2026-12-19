const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { getDb, get, run, all } = require('../database/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../services/response');

const signToken = (user) =>
  jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  affiliation: user.affiliation || '',
  created_at: user.created_at,
});

const register = asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, email, password, role = 'author', affiliation = '' } = req.body;

  if (role === 'chair' && !config.allowChairSignup) {
    throw new AppError(
      403,
      'Self-registration as Program Chair is disabled. Contact the conference administrator.'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await get(db, 'SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await run(
    db,
    'INSERT INTO users (name, email, password_hash, role, affiliation) VALUES (?, ?, ?, ?, ?)',
    [name.trim(), normalizedEmail, passwordHash, role, String(affiliation || '').trim()]
  );

  const user = await get(
    db,
    'SELECT id, name, email, role, affiliation, created_at FROM users WHERE id = ?',
    [result.lastID]
  );
  const token = signToken(user);

  return sendSuccess(res, 201, 'Registration successful', {
    token,
    user: sanitizeUser(user),
  });
});

const login = asyncHandler(async (req, res) => {
  const db = getDb();
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await get(
    db,
    'SELECT id, name, email, password_hash, role, affiliation, created_at FROM users WHERE email = ?',
    [normalizedEmail]
  );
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
  const db = getDb();
  const user = await get(
    db,
    'SELECT id, name, email, role, affiliation, created_at FROM users WHERE id = ?',
    [req.user.id]
  );
  if (!user) {
    throw new AppError(404, 'User account not found');
  }
  return sendSuccess(res, 200, 'Profile fetched successfully', sanitizeUser(user));
});

const logout = asyncHandler(async (_req, res) => {
  // Stateless JWT logout: client discards token. Provided for complete auth API flow.
  return sendSuccess(res, 200, 'Logged out successfully. Please clear your token on the client.');
});

const listReviewers = asyncHandler(async (_req, res) => {
  const db = getDb();
  const reviewers = await all(
    db,
    `SELECT u.id, u.name, u.email, u.affiliation, u.created_at,
            COUNT(ra.id) AS assigned_count
     FROM users u
     LEFT JOIN review_assignments ra ON ra.reviewer_id = u.id
     WHERE u.role = 'reviewer'
     GROUP BY u.id
     ORDER BY u.name ASC`
  );
  return sendSuccess(res, 200, 'Reviewers fetched successfully', reviewers);
});

module.exports = {
  register,
  login,
  getMe,
  logout,
  listReviewers,
};
