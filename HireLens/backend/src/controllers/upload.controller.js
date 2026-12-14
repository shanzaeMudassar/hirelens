/** Image uploads (job covers, avatars, logos) -> Cloudinary. The returned URL is what you save in MongoDB. */
const storage = require('../services/storage.service');
const { env } = require('../config/env');
const { AppError } = require('../utils/helpers');

/** POST /api/uploads/image  (multipart: image=<file>, folder=job-covers|avatars|company|misc) */
exports.uploadImage = async (req, res) => {
  if (!req.file) throw new AppError('Attach an image file in the "image" field.', 400);
  const result = await storage.uploadImage(req.file, req.body.folder);
  res.status(201).json({ success: true, message: 'Image uploaded.', data: result });
};

/** DELETE /api/uploads/image  { publicId } */
exports.deleteImage = async (req, res) => {
  const { publicId } = req.body;
  if (!publicId.startsWith(`${env.cloudinary.folder}/`)) throw new AppError('You can only delete HireLens assets.', 400);
  const deleted = await storage.deleteAsset(publicId, 'image');
  res.json({ success: true, data: { deleted } });
};
