const multer = require('multer');
const path = require('path');
const httpError = require('../utils/httpError');

const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  // The extension comes from the detected type, never from the uploaded name
  filename: (req, file, cb) =>
    cb(null, `product-${Date.now()}-${Math.round(Math.random() * 1e6)}${TYPES[file.mimetype]}`),
});

module.exports = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    TYPES[file.mimetype] ? cb(null, true) : cb(httpError(400, 'Choose a JPG, PNG, WebP or GIF image')),
});
