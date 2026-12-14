const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const { AppError, safeEqual } = require('../utils/helpers');

const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.jwt.secret, { expiresIn: env.jwt.expiresIn });

const readBearer = (req) => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

/** Requires a valid JWT (HR/Admin routes). Sets req.user. */
async function protect(req, _res, next) {
  const token = readBearer(req);
  if (!token) throw new AppError('Not authenticated. Please log in.', 401);
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.secret);
  } catch {
    throw new AppError('Your session has expired or the token is invalid. Please log in again.', 401);
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw new AppError('Account not found or disabled.', 401);
  req.user = user;
  next();
}

/** Role guard, e.g. authorize('admin'). Use after protect. */
const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    return next();
  };

/** For server-to-server calls from n8n: header "X-Api-Key: <N8N_API_KEY>". */
function requireApiKey(req, _res, next) {
  if (!env.n8n.inboundApiKey) return next(new AppError('N8N_API_KEY is not configured on the server.', 503));
  const key = req.headers['x-api-key'];
  if (typeof key !== 'string' || !safeEqual(key, env.n8n.inboundApiKey)) {
    return next(new AppError('Invalid or missing X-Api-Key header.', 401));
  }
  return next();
}

module.exports = { protect, authorize, requireApiKey, signToken };
