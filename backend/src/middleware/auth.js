const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { ApiError } = require('../utils/http');

const secret = () => process.env.JWT_SECRET || 'dev-secret-change-me';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, secret(), { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

// Reads "Authorization: Bearer <token>", loads the user and puts it on req.user
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new ApiError(401, 'Please log in to continue'));
  try {
    const payload = jwt.verify(token, secret());
    const user = await User.findByPk(payload.sub);
    if (!user) return next(new ApiError(401, 'Your account no longer exists'));
    req.user = user;
    next();
  } catch {
    next(new ApiError(401, 'Your session has expired. Please log in again'));
  }
}

// Same as requireAuth but does not fail when no token is sent
async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  return requireAuth(req, res, (err) => next(err && err.status === 401 ? undefined : err));
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return next(new ApiError(403, 'Only admins can do this'));
  next();
}

module.exports = { signToken, requireAuth, optionalAuth, requireAdmin };
