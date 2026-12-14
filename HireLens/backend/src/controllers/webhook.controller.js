/**
 * POST /api/webhooks/waha?token=<WAHA_WEBHOOK_TOKEN>
 * WAHA calls this for every incoming WhatsApp message (WHATSAPP_HOOK_EVENTS=message).
 * The chatbot answers the candidate on WhatsApp (open jobs, how to apply, status by phone number).
 */
const chatbot = require('../services/chatbot.service');
const whatsapp = require('../services/whatsapp.service');
const n8n = require('../services/n8n.service');
const { normalizePhone } = require('../utils/phone');
const { env } = require('../config/env');
const { AppError, safeEqual } = require('../utils/helpers');
const logger = require('../utils/logger');

const seenMessages = new Map(); // messageId -> time  (WAHA may retry a webhook)
const perSender = new Map(); // chatId -> [timestamps] (simple anti-spam: 10 msgs/minute)

function isDuplicate(id) {
  if (!id) return false;
  const now = Date.now();
  for (const [k, t] of seenMessages) if (now - t > 10 * 60000) seenMessages.delete(k);
  if (seenMessages.has(id)) return true;
  seenMessages.set(id, now);
  return false;
}

function isFlooding(chatId) {
  const now = Date.now();
  const recent = (perSender.get(chatId) || []).filter((t) => now - t < 60000);
  recent.push(now);
  perSender.set(chatId, recent);
  return recent.length > 10;
}

const IGNORED_SUFFIXES = ['@g.us', '@broadcast', '@newsletter'];

exports.waha = async (req, res) => {
  if (!env.features.wahaWebhook) throw new AppError('WAHA webhook is not configured (set WAHA_WEBHOOK_TOKEN).', 503);
  const token = req.query.token || req.headers['x-webhook-token'];
  if (typeof token !== 'string' || !safeEqual(token, env.waha.webhookToken)) throw new AppError('Invalid webhook token.', 401);

  // Acknowledge immediately so WAHA does not retry; process afterwards.
  res.status(200).json({ success: true, received: true });

  try {
    const { event, payload } = req.body || {};
    if (!['message', 'message.any'].includes(event) || !payload || payload.fromMe) return;
    const from = String(payload.from || '');
    if (!from || IGNORED_SUFFIXES.some((s) => from.endsWith(s))) return;
    if (isDuplicate(payload.id?._serialized || payload.id) || isFlooding(from)) return;

    const text = String(payload.body || '').trim();
    const phone = from.endsWith('@c.us') ? normalizePhone(from.split('@')[0]) : null;
    n8n.emit('whatsapp.message_received', { from, phone, text: text.slice(0, 1000), hasMedia: Boolean(payload.hasMedia) });

    if (!env.waha.autoReply) return;
    if (!text) {
      if (payload.hasMedia) await whatsapp.sendText(from, 'Thanks! I can only read text messages. To apply, please upload your PDF resume on our careers website.');
      return;
    }
    await whatsapp.showTyping(from);
    const { reply } = await chatbot.handleChat({ channel: 'whatsapp', sessionId: `wa:${from}`, message: text.slice(0, 2000), phone });
    await whatsapp.sendText(from, reply);
  } catch (err) {
    logger.error(`[waha-webhook] ${err.message}`);
  }
};
