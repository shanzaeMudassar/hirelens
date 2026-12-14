/**
 * WhatsApp messaging through WAHA (WhatsApp HTTP API, self-hosted Docker container).
 * Docs: https://waha.devlike.pro
 */
const { env } = require('../config/env');
const logger = require('../utils/logger');
const { toChatId } = require('../utils/phone');

async function wahaRequest(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${env.waha.url}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(env.waha.apiKey ? { 'X-Api-Key': env.waha.apiKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const raw = await res.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { raw };
  }
  if (!res.ok) {
    const err = new Error(`WAHA ${method} ${path} -> ${res.status}: ${raw.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Sends a WhatsApp text. `to` can be a phone number in any format or a chat id (xxx@c.us / xxx@lid).
 * Resolves to { delivered, skipped?, reason?, id? }. Throws on WAHA errors.
 */
async function sendText(to, text) {
  if (!env.features.waha) return { delivered: false, skipped: true, reason: 'WAHA not configured' };
  const chatId = toChatId(to);
  if (!chatId) return { delivered: false, skipped: true, reason: 'Invalid phone number' };
  const data = await wahaRequest('/api/sendText', {
    method: 'POST',
    body: { session: env.waha.session, chatId, text: String(text).slice(0, 4000) },
  });
  return { delivered: true, id: data?.id?._serialized || data?.id || undefined, chatId };
}

/** Marks a chat as seen and shows "typing..." (best effort, never throws). */
async function showTyping(chatId) {
  if (!env.features.waha) return;
  try {
    await wahaRequest('/api/sendSeen', { method: 'POST', body: { session: env.waha.session, chatId } });
    await wahaRequest('/api/startTyping', { method: 'POST', body: { session: env.waha.session, chatId } });
  } catch (err) {
    logger.warn(`[waha] typing indicator failed: ${err.message}`);
  }
}

async function getSessionStatus() {
  if (!env.features.waha) return { configured: false };
  try {
    const data = await wahaRequest(`/api/sessions/${encodeURIComponent(env.waha.session)}`);
    return { configured: true, session: env.waha.session, status: data.status, me: data.me || null };
  } catch (err) {
    return { configured: true, session: env.waha.session, status: 'UNREACHABLE', error: err.message };
  }
}

module.exports = { sendText, showTyping, getSessionStatus };
