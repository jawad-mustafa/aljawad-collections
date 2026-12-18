const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { signToken } = require('../middleware/auth');
const { ApiError, validate, PHONE_PK } = require('../utils/http');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, createdAt: u.createdAt });

// POST /api/auth/register
exports.register = async (req, res) => {
  const data = validate(req.body, {
    name: { required: true, min: 2, max: 80, label: 'Name' },
    email: { required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: 'Enter a valid email address' },
    phone: { pattern: PHONE_PK, msg: 'Enter a Pakistani mobile number like 0300-1234567' },
    password: { required: true, min: 8, max: 72, msg: 'Password must be at least 8 characters' },
  });
  if (!/[A-Za-z]/.test(data.password) || !/\d/.test(data.password)) {
    throw new ApiError(400, 'Password must contain at least one letter and one number', [{ field: 'password', message: 'Use at least one letter and one number' }]);
  }
  const exists = await User.findOne({ where: { email: data.email.toLowerCase() } });
  if (exists) throw new ApiError(409, 'An account with this email already exists', [{ field: 'email', message: 'Already registered. Try logging in.' }]);

  const user = await User.create({ ...data, passwordHash: await bcrypt.hash(data.password, 10) });
  res.status(201).json({ success: true, data: { user: publicUser(user), token: signToken(user) } });
};

// POST /api/auth/login
exports.login = async (req, res) => {
  const { email, password } = validate(req.body, {
    email: { required: true, label: 'Email' },
    password: { required: true, label: 'Password' },
  });
  const user = await User.scope('withPassword').findOne({ where: { email: email.toLowerCase() } });
  // Same message for wrong email or wrong password, so nobody can check which emails are registered
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, 'Email or password is incorrect');
  }
  res.json({ success: true, data: { user: publicUser(user), token: signToken(user) } });
};

// GET /api/auth/me
exports.me = async (req, res) => {
  res.json({ success: true, data: publicUser(req.user) });
};

// PUT /api/auth/me
exports.updateMe = async (req, res) => {
  const data = validate(req.body, {
    name: { min: 2, max: 80, label: 'Name' },
    phone: { pattern: PHONE_PK, msg: 'Enter a Pakistani mobile number like 0300-1234567' },
  });
  await req.user.update(data);
  res.json({ success: true, data: publicUser(req.user) });
};

// PUT /api/auth/password
exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = validate(req.body, {
    currentPassword: { required: true, label: 'Current password' },
    newPassword: { required: true, min: 8, max: 72, msg: 'New password must be at least 8 characters' },
  });
  const user = await User.scope('withPassword').findByPk(req.user.id);
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new ApiError(400, 'Current password is incorrect', [{ field: 'currentPassword', message: 'Incorrect password' }]);
  }
  await user.update({ passwordHash: await bcrypt.hash(newPassword, 10) });
  res.json({ success: true, message: 'Password updated' });
};
