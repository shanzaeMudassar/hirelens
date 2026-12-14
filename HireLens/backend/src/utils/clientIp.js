const { env } = require('../config/env');
const { safeEqual } = require('./helpers');

/**
 * Real visitor IP for rate limiting.
 * When traffic comes through the Cloudflare Worker (cloudflare/worker.js) the Worker sends
 * the visitor IP in "x-real-client-ip" together with a shared EDGE_SECRET, so we only trust
 * that header when the secret matches. Otherwise Express' req.ip (with trust proxy) is used.
 */
function clientIp(req) {
  const secret = req.headers['x-edge-secret'];
  if (env.edgeSecret && typeof secret === 'string' && safeEqual(secret, env.edgeSecret)) {
    const forwarded = req.headers['x-real-client-ip'];
    if (typeof forwarded === 'string' && forwarded) return forwarded;
  }
  return req.ip || 'unknown';
}

module.exports = clientIp;
