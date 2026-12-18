const fs = require('fs/promises');
const asyncHandler = require('express-async-handler');
const httpError = require('../utils/httpError');

const cloudinaryIsConfigured = () =>
  Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

// @route POST /api/upload (admin)
// Uses Cloudinary when it is set up, and the local uploads folder when it is not
const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Choose an image to upload');

  if (!cloudinaryIsConfigured()) {
    return res.status(201).json({ success: true, data: { url: `/uploads/${req.file.filename}` } });
  }

  const cloudinary = require('../config/cloudinary');
  const result = await cloudinary.uploader.upload(req.file.path, { folder: 'skincare' });
  await fs.unlink(req.file.path).catch(() => {});
  res.status(201).json({ success: true, data: { url: result.secure_url } });
});

module.exports = { uploadImage };
