const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { AppError } = require('../services/response');

const authenticate = (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }

    if (!token) {
      return next(new AppError(401, 'Authentication required. Please provide a Bearer token.'));
    }

    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError(401, 'Authentication token has expired'));
    }
    return next(new AppError(401, 'Invalid authentication token'));
  }
};

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError(401, 'Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        403,
        `Forbidden: role "${req.user.role}" does not have permission to access this resource`
      )
    );
  }
  return next();
};

module.exports = { authenticate, authorize };
