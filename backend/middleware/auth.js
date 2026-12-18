const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const httpError = require('../utils/httpError');

const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw httpError(401, 'Please sign in to continue');

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw httpError(401, 'Your session has ended. Please sign in again');
  }

  req.user = await User.findById(decoded.id);
  if (!req.user) throw httpError(401, 'This account no longer exists');
  next();
});

const admin = (req, res, next) => {
  if (req.user?.isAdmin) return next();
  next(httpError(403, 'Only store admins can do that'));
};

module.exports = { protect, admin };
