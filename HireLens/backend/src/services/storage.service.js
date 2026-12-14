/**
 * Cloudinary storage. Resumes (PDF) and images are uploaded from memory buffers,
 * and only the returned secure URL + public_id are saved in MongoDB.
 */
const cloudinary = require('cloudinary').v2;
const { env } = require('../config/env');
const logger = require('../utils/logger');
const { AppError } = require('../utils/helpers');

if (env.features.cloudinary) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => (err ? reject(err) : resolve(result)));
    stream.end(buffer);
  });
}

function ensureConfigured(kind) {
  if (env.features.cloudinary) return true;
  if (env.isProd) throw new AppError('File storage (Cloudinary) is not configured on the server.', 503);
  logger.warn(`[storage] Cloudinary not configured - returning a placeholder URL for this ${kind} (development only).`);
  return false;
}

/** Uploads a PDF resume. PDFs are stored as "image" type so Cloudinary can render page-1 thumbnails. */
async function uploadResume(file) {
  if (!ensureConfigured('resume')) {
    return {
      url: `https://res.cloudinary.com/demo/image/upload/dev-placeholder-${Date.now()}.pdf`,
      publicId: '',
      resourceType: 'image',
      originalName: file.originalname,
      bytes: file.size,
      thumbnailUrl: '',
    };
  }
  try {
    const result = await uploadBuffer(file.buffer, {
      folder: `${env.cloudinary.folder}/resumes`,
      resource_type: 'image',
      format: 'pdf',
      unique_filename: true,
      overwrite: false,
      tags: ['hirelens', 'resume'],
    });
    const thumbnailUrl = cloudinary.url(result.public_id, {
      resource_type: 'image',
      format: 'jpg',
      page: 1,
      width: 480,
      crop: 'limit',
      secure: true,
    });
    return {
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      originalName: file.originalname,
      bytes: result.bytes,
      pages: result.pages,
      thumbnailUrl,
    };
  } catch (err) {
    logger.error('[storage] Cloudinary resume upload failed:', err.message || err);
    throw new AppError('Could not store the resume file. Please try again.', 502);
  }
}

/** Uploads an image (job cover, avatar, company logo). */
async function uploadImage(file, folder = 'images') {
  const safeFolder = String(folder).replace(/[^a-z0-9-_]/gi, '').slice(0, 40) || 'images';
  if (!ensureConfigured('image')) {
    return { url: `https://res.cloudinary.com/demo/image/upload/sample.jpg`, publicId: '', width: 0, height: 0 };
  }
  try {
    const result = await uploadBuffer(file.buffer, {
      folder: `${env.cloudinary.folder}/${safeFolder}`,
      resource_type: 'image',
      unique_filename: true,
      overwrite: false,
      tags: ['hirelens', safeFolder],
    });
    // f_auto,q_auto lets Cloudinary's CDN serve WebP/AVIF at the best quality/size automatically.
    const optimizedUrl = cloudinary.url(result.public_id, { fetch_format: 'auto', quality: 'auto', secure: true });
    return { url: optimizedUrl, originalUrl: result.secure_url, publicId: result.public_id, width: result.width, height: result.height };
  } catch (err) {
    logger.error('[storage] Cloudinary image upload failed:', err.message || err);
    throw new AppError('Could not upload the image. Please try again.', 502);
  }
}

/** Deletes an asset; never throws (cleanup should not break the main request). */
async function deleteAsset(publicId, resourceType = 'image') {
  if (!publicId || !env.features.cloudinary) return false;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, invalidate: true });
    return true;
  } catch (err) {
    logger.warn(`[storage] Could not delete ${publicId}: ${err.message}`);
    return false;
  }
}

/** Downloads a stored file (used to re-extract text from an old resume). */
async function downloadFile(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new AppError(`Could not download stored file (HTTP ${res.status}).`, 502);
  return Buffer.from(await res.arrayBuffer());
}

module.exports = { uploadResume, uploadImage, deleteAsset, downloadFile };
