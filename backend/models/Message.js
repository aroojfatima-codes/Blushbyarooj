const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Please enter your name'], trim: true, maxlength: 80 },
    email: {
      type: String,
      required: [true, 'Please enter your email'],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email'],
    },
    topic: {
      type: String,
      enum: ['An order', 'A product', 'Returns', 'Something else'],
      default: 'Something else',
    },
    orderNumber: { type: String, trim: true, maxlength: 40 },
    message: {
      type: String,
      required: [true, 'Please write a message'],
      trim: true,
      maxlength: [2000, 'Please keep the message under 2000 characters'],
    },
    isResolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
