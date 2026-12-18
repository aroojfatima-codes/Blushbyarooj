const asyncHandler = require('express-async-handler');
const Message = require('../models/Message');
const httpError = require('../utils/httpError');
const emailContactMessage = require('../utils/contactEmail');

// @route POST /api/messages
const createMessage = asyncHandler(async (req, res) => {
  const { name, email, topic, orderNumber, message } = req.body;
  const saved = await Message.create({ name, email, topic, orderNumber, message });
  res.status(201).json({ success: true, message: 'Message sent' });
  // Sent in the background: a slow mail server must never stop the form from working
  emailContactMessage(saved);
});

// @route GET /api/messages (admin)
const getMessages = asyncHandler(async (req, res) => {
  const data = await Message.find().sort({ isResolved: 1, createdAt: -1 }).limit(100);
  res.json({ success: true, data });
});

// @route PUT /api/messages/:id (admin)
const updateMessage = asyncHandler(async (req, res) => {
  const message = await Message.findById(req.params.id);
  if (!message) throw httpError(404, 'We could not find that message');
  message.isResolved = Boolean(req.body.isResolved);
  await message.save();
  res.json({ success: true, data: message });
});

module.exports = { createMessage, getMessages, updateMessage };
