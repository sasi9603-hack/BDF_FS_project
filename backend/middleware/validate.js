const { AppError } = require('../services/response');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = ['author', 'reviewer', 'chair'];
const VALID_RECOMMENDATIONS = [
  'strong_accept',
  'accept',
  'weak_accept',
  'borderline',
  'reject',
  'strong_reject',
  'revision_required',
];
const VALID_DECISIONS = ['accepted', 'rejected', 'revision_required'];

const isNonEmptyString = (val) => typeof val === 'string' && val.trim().length > 0;

const assertValid = (errors) => {
  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
};

const validateRegister = (req, _res, next) => {
  const { name, email, password, role } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(name) || name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Name must be at least 2 characters long' });
  }
  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: 'email', message: 'A valid email address is required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters long' });
  }
  if (role !== undefined && !VALID_ROLES.includes(role)) {
    errors.push({ field: 'role', message: `Role must be one of: ${VALID_ROLES.join(', ')}` });
  }

  try {
    assertValid(errors);
    next();
  } catch (err) {
    next(err);
  }
};

const validateLogin = (req, _res, next) => {
  const { email, password } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: 'email', message: 'A valid email address is required' });
  }
  if (!isNonEmptyString(password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  try {
    assertValid(errors);
    next();
  } catch (err) {
    next(err);
  }
};

const validateTrack = (req, _res, next) => {
  const { track_name, description } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(track_name) || track_name.trim().length < 2) {
    errors.push({ field: 'track_name', message: 'Track name must be at least 2 characters long' });
  }
  if (description !== undefined && typeof description !== 'string') {
    errors.push({ field: 'description', message: 'Description must be a string' });
  }

  try {
    assertValid(errors);
    next();
  } catch (err) {
    next(err);
  }
};

const validateReview = (req, _res, next) => {
  const { score, comments, recommendation } = req.body || {};
  const errors = [];
  const numScore = Number(score);

  if (score === undefined || score === null || !Number.isInteger(numScore) || numScore < 1 || numScore > 10) {
    errors.push({ field: 'score', message: 'Score must be an integer between 1 and 10' });
  }
  if (!isNonEmptyString(comments) || comments.trim().length < 10) {
    errors.push({ field: 'comments', message: 'Comments must be at least 10 characters long' });
  }
  if (!isNonEmptyString(recommendation) || !VALID_RECOMMENDATIONS.includes(recommendation)) {
    errors.push({
      field: 'recommendation',
      message: `Recommendation must be one of: ${VALID_RECOMMENDATIONS.join(', ')}`,
    });
  }

  try {
    assertValid(errors);
    next();
  } catch (err) {
    next(err);
  }
};

const validateDecision = (req, _res, next) => {
  const { decision, remarks } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(decision) || !VALID_DECISIONS.includes(decision)) {
    errors.push({
      field: 'decision',
      message: `Decision must be one of: ${VALID_DECISIONS.join(', ')}`,
    });
  }
  if (remarks !== undefined && typeof remarks !== 'string') {
    errors.push({ field: 'remarks', message: 'Remarks must be a string' });
  }

  try {
    assertValid(errors);
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  EMAIL_REGEX,
  VALID_ROLES,
  VALID_RECOMMENDATIONS,
  VALID_DECISIONS,
  validateRegister,
  validateLogin,
  validateTrack,
  validateReview,
  validateDecision,
};
