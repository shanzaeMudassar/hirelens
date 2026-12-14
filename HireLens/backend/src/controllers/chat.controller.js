const ChatSession = require('../models/ChatSession');
const User = require('../models/User');
const chatbot = require('../services/chatbot.service');
const { sendEmail } = require('../services/email.service');
const templates = require('../templates/emailTemplates');
const n8n = require('../services/n8n.service');
const { env } = require('../config/env');
const { AppError } = require('../utils/helpers');
const logger = require('../utils/logger');

/** POST /api/chat  { message, sessionId? }  - public careers chatbot (website widget) */
exports.publicChat = async (req, res) => {
  const result = await chatbot.handleChat({ channel: 'web', message: req.body.message, sessionId: req.body.sessionId });
  res.json({ success: true, data: result });
};

/** POST /api/chat/hr  { message, sessionId?, jobId?, applicationId? }  - HR Copilot (JWT) */
exports.hrChat = async (req, res) => {
  const { message, sessionId, jobId, applicationId } = req.body;
  const result = await chatbot.handleChat({ channel: 'hr', message, sessionId, user: req.user, jobId, applicationId });
  res.json({ success: true, data: result });
};

/** GET /api/chat/history/:sessionId  - restore a website chat after page reload */
exports.history = async (req, res) => {
  const session = await ChatSession.findOne({ sessionId: String(req.params.sessionId) }).lean();
  if (!session || session.channel !== 'web') throw new AppError('Chat session not found.', 404);
  res.json({ success: true, data: { sessionId: session.sessionId, messages: session.messages } });
};

/**
 * POST /api/chat/contact  { name, email, phone?, message, sessionId? }
 * "Talk to HR" from the chatbot: emails the HR inbox through Brevo and notifies n8n.
 */
exports.contactHr = async (req, res) => {
  const { name, email, phone, message, sessionId } = req.body;
  let hrInbox = env.email.hrInbox;
  if (!hrInbox) hrInbox = (await User.findOne({ role: 'admin', isActive: true }).sort({ createdAt: 1 }).lean())?.email;

  let emailed = false;
  if (hrInbox) {
    try {
      const mail = templates.contactMessage({ name, email, phone, message, source: 'website chatbot' });
      const result = await sendEmail({ to: hrInbox, ...mail, replyTo: { email, name }, tags: ['chatbot-contact'] });
      emailed = Boolean(result.delivered);
    } catch (err) {
      logger.warn(`[chat] contact email failed: ${err.message}`);
    }
  }
  n8n.emit('chatbot.contact_request', { name, email, phone: phone || '', message, sessionId: sessionId || null });

  res.status(201).json({
    success: true,
    message: 'Thanks! Your message has been sent to our HR team. They will reply to your email.',
    data: { emailed },
  });
};
