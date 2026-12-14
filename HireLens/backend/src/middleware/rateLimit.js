const { rateLimit } = require('express-rate-limit');
const clientIp = require('../utils/clientIp');
const { env } = require('../config/env');

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => clientIp(req),
    skip: () => env.isTest,
    validate: { trustProxy: false, xForwardedForHeader: false },
    message: { success: false, message },
  });

module.exports = {
  apiLimiter: make(15 * 60 * 1000, 900, 'Too many requests, please slow down.'),
  authLimiter: make(15 * 60 * 1000, 25, 'Too many login attempts. Try again in 15 minutes.'),
  applyLimiter: make(60 * 60 * 1000, 15, 'Too many applications from this network. Try again later.'),
  chatLimiter: make(60 * 1000, 20, 'You are sending messages too quickly. Please wait a moment.'),
};
