const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { env } = require('../config/env');
const { AppError } = require('../utils/helpers');

const authResponse = (res, status, user, message) =>
  res.status(status).json({ success: true, message, data: { token: signToken(user), user } });

/**
 * POST /api/auth/register
 * The very first account becomes "admin". After that, sign-up is only open when ALLOW_HR_SIGNUP=true
 * (otherwise an admin creates HR accounts from POST /api/users).
 */
exports.register = async (req, res) => {
  const isFirstUser = !(await User.exists({}));
  if (!isFirstUser && !env.allowHrSignup) {
    throw new AppError('Public sign-up is disabled. Ask an admin to create your HR account.', 403);
  }
  const user = await User.create({ ...req.body, role: isFirstUser ? 'admin' : 'hr' });
  return authResponse(res, 201, user, isFirstUser ? 'Admin account created.' : 'Account created.');
};

/** POST /api/auth/login */
exports.login = async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  if (!user || !(await user.comparePassword(req.body.password))) throw new AppError('Incorrect email or password.', 401);
  if (!user.isActive) throw new AppError('This account has been disabled.', 403);
  user.lastLoginAt = new Date();
  await user.save();
  return authResponse(res, 200, user, 'Logged in.');
};

/** GET /api/auth/me */
exports.me = async (req, res) => {
  res.json({ success: true, data: req.user });
};

/** PATCH /api/auth/me  (profile + optional password change) */
exports.updateMe = async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  const { currentPassword, newPassword, ...profile } = req.body;
  if (newPassword) {
    if (!(await user.comparePassword(currentPassword))) throw new AppError('Current password is incorrect.', 400);
    user.password = newPassword;
  }
  Object.entries(profile).forEach(([k, v]) => {
    if (v !== undefined) user[k] = v;
  });
  await user.save();
  res.json({ success: true, message: 'Profile updated.', data: user });
};
