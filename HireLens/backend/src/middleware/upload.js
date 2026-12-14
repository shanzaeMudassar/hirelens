const multer = require('multer');
const { env } = require('../config/env');
const { AppError } = require('../utils/helpers');

/**
 * Files are kept in MEMORY only (never written to disk or a public folder) and then
 * streamed straight to Cloudinary. MongoDB stores only the resulting URL.
 */
const storage = multer.memoryStorage();

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const resumeUpload = multer({
  storage,
  limits: { fileSize: env.upload.maxResumeMb * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') return cb(null, true);
    return cb(new AppError('Only PDF resumes are accepted.', 400));
  },
}).single('resume');

const imageUpload = multer({
  storage,
  limits: { fileSize: env.upload.maxImageMb * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
    return cb(new AppError('Only JPG, PNG, WEBP or GIF images are accepted.', 400));
  },
}).single('image');

module.exports = { resumeUpload, imageUpload };
