/** Admin-only team management (create/disable HR accounts). */
const User = require('../models/User');
const { AppError } = require('../utils/helpers');

exports.list = async (_req, res) => {
  const users = await User.find().sort({ createdAt: 1 });
  res.json({ success: true, data: users });
};

exports.create = async (req, res) => {
  const user = await User.create(req.body);
  res.status(201).json({ success: true, message: 'User created.', data: user });
};

exports.update = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found.', 404);
  const isSelf = String(user._id) === String(req.user._id);
  if (isSelf && (req.body.isActive === false || (req.body.role && req.body.role !== 'admin'))) {
    throw new AppError('You cannot disable or demote your own account.', 400);
  }
  Object.entries(req.body).forEach(([k, v]) => {
    if (v !== undefined) user[k] = v;
  });
  await user.save();
  res.json({ success: true, message: 'User updated.', data: user });
};

exports.remove = async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new AppError('You cannot delete your own account.', 400);
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw new AppError('User not found.', 404);
  res.json({ success: true, message: 'User deleted.' });
};
