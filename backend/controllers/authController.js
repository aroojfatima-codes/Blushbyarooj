const crypto = require('crypto');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const httpError = require('../utils/httpError');
const { sendEmail, emailIsConfigured } = require('../utils/sendEmail');
const { layout } = require('../utils/orderEmails');
const { auth: firebaseAuth } = require('../config/firebase');

// String() stops objects like { "$gt": "" } from reaching the database query
const clean = (value) => String(value ?? '').trim();
const cleanEmail = (value) => clean(value).toLowerCase();

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  isAdmin: user.isAdmin,
  avatar: user.avatar,
  phone: user.phone,
  usesGoogle: Boolean(user.googleId),
  address: user.address,
  createdAt: user.createdAt,
});

const session = (user) => ({ ...publicUser(user), token: generateToken(user._id) });

// @route POST /api/auth/register
const registerUser = asyncHandler(async (req, res) => {
  const email = cleanEmail(req.body.email);

  if (await User.exists({ email })) {
    throw httpError(409, 'An account with this email already exists. Sign in instead', { field: 'email' });
  }

  const user = await User.create({
    name: clean(req.body.name),
    email,
    password: String(req.body.password ?? ''),
  });
  res.status(201).json({ success: true, data: session(user) });
});

// @route POST /api/auth/login
const loginUser = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: cleanEmail(req.body.email) }).select('+password');

  if (user && user.googleId && !user.password) {
    throw httpError(401, 'This account uses Google. Choose "Continue with Google" instead');
  }
  if (!user || !(await user.matchPassword(String(req.body.password ?? '')))) {
    throw httpError(401, 'That email and password do not match. Check both and try again');
  }
  res.json({ success: true, data: session(user) });
});

// @route POST /api/auth/google
const googleLogin = asyncHandler(async (req, res) => {
  if (!firebaseAuth) throw httpError(503, 'Google sign-in is not set up on this store yet');

  let profile;
  try {
    profile = await firebaseAuth.verifyIdToken(clean(req.body.token));
  } catch {
    throw httpError(401, 'Google could not confirm your account. Please try again');
  }

  const { email, name, picture, uid } = profile;
  if (!email || !profile.email_verified) throw httpError(401, 'Google has not confirmed the email on that account');
  let user = await User.findOne({ email }).select('+password');
  if (!user) {
    user = await User.create({ name: name || email.split('@')[0], email, googleId: uid, avatar: picture });
  } else if (!user.googleId) {
    user.googleId = uid;
    user.avatar = picture || user.avatar;
    await user.save();
  }
  res.json({ success: true, data: session(user) });
});

// @route POST /api/auth/forgot-password
// Always gives the same answer, so nobody can use it to test which emails have accounts
const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: cleanEmail(req.body.email) });

  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
    user.resetPasswordExpire = Date.now() + 30 * 60 * 1000;
    await user.save();

    const link = `${(process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0]}/reset-password/${token}`;
    if (emailIsConfigured) {
      const title = 'Choose a new password';
      const message = 'Use this button within 30 minutes. If you did not ask for it, ignore this email and your password stays the same.';
      // Not awaited, so the reply takes the same time whether or not the account exists
      sendEmail({
        to: user.email,
        html: layout({ title, message, button: { url: link, label: 'Choose a new password' } }),
        subject: 'Reset your Blush by Arooj password',
        text: `Open this link within 30 minutes to choose a new password:\n\n${link}\n\nIf you did not ask for this, ignore this email. Your password stays the same.`,
      }).catch((error) => console.error(`Password reset email was not sent: ${error.message}`));
    } else if (process.env.NODE_ENV !== 'production') {
      console.log(`\nPassword reset link for ${user.email}:\n${link}\n`);
    }
  }

  res.json({ success: true, data: { emailIsConfigured } });
});

// @route PUT /api/auth/reset-password/:token
const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    resetPasswordToken: crypto.createHash('sha256').update(req.params.token).digest('hex'),
    resetPasswordExpire: { $gt: new Date() },
  });
  if (!user) throw httpError(400, 'This reset link has expired or was already used. Ask for a new one');

  user.password = String(req.body.password ?? '');
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();
  res.json({ success: true, data: session(user) });
});

// @route GET /api/auth/profile
const getUserProfile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: publicUser(req.user) });
});

// @route PUT /api/auth/profile
const updateUserProfile = asyncHandler(async (req, res) => {
  const { user, body } = req;

  if (body.name !== undefined) user.name = clean(body.name);
  if (body.email !== undefined) user.email = cleanEmail(body.email);
  if (body.phone !== undefined) user.phone = clean(body.phone);
  if (body.address !== undefined) user.address = body.address;

  await user.save();
  res.json({ success: true, data: session(user) });
});

// @route PUT /api/auth/password
const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');

  if (user.password && !(await user.matchPassword(String(req.body.currentPassword ?? '')))) {
    throw httpError(400, 'Your current password is not correct', { field: 'currentPassword' });
  }
  user.password = String(req.body.newPassword ?? '');
  await user.save();
  res.json({ success: true, message: 'Password changed' });
});

module.exports = {
  registerUser,
  loginUser,
  googleLogin,
  forgotPassword,
  resetPassword,
  getUserProfile,
  updateUserProfile,
  changePassword,
};
