/**
 * Email sending.
 *  - EMAIL_PROVIDER=brevo  (recommended) -> Brevo transactional HTTPS API. Works on Railway/Render free plans,
 *    which block outgoing SMTP ports.
 *  - EMAIL_PROVIDER=smtp   -> Nodemailer over SMTP (e.g. smtp-relay.brevo.com) for local/paid hosting.
 *  - not configured        -> email is printed to the console (development).
 */
const nodemailer = require('nodemailer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let smtpTransport = null;
const getSmtpTransport = () => {
  if (!smtpTransport) {
    smtpTransport = nodemailer.createTransport({
      host: env.email.smtp.host,
      port: env.email.smtp.port,
      secure: env.email.smtp.secure,
      auth: { user: env.email.smtp.user, pass: env.email.smtp.pass },
      connectionTimeout: 10000,
    });
  }
  return smtpTransport;
};

const toRecipients = (to) =>
  (Array.isArray(to) ? to : [to])
    .filter(Boolean)
    .map((r) => (typeof r === 'string' ? { email: r } : { email: r.email, ...(r.name ? { name: r.name } : {}) }));

const stripHtml = (html) =>
  String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Sends an email. Resolves to { delivered, provider, messageId?, skipped? }.
 * Throws on provider errors so callers can record a failed notification.
 */
async function sendEmail({ to, subject, html, text, replyTo, tags = [] }) {
  const recipients = toRecipients(to);
  if (!recipients.length) throw new Error('No email recipient');

  if (!env.features.email) {
    logger.info(`[email:console] To: ${recipients.map((r) => r.email).join(', ')} | Subject: ${subject}`);
    return { delivered: false, skipped: true, provider: 'console' };
  }

  if (env.email.provider === 'brevo') {
    const res = await fetch(process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.email.brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: env.email.fromName, email: env.email.fromEmail },
        to: recipients,
        subject,
        htmlContent: html,
        textContent: text || stripHtml(html),
        ...(replyTo ? { replyTo: typeof replyTo === 'string' ? { email: replyTo } : replyTo } : {}),
        ...(tags.length ? { tags } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Brevo API ${res.status}: ${detail}`);
    }
    const data = await res.json().catch(() => ({}));
    return { delivered: true, provider: 'brevo', messageId: data.messageId };
  }

  // SMTP via Nodemailer
  const info = await getSmtpTransport().sendMail({
    from: `"${env.email.fromName}" <${env.email.fromEmail}>`,
    to: recipients.map((r) => (r.name ? `"${r.name}" <${r.email}>` : r.email)).join(', '),
    subject,
    html,
    text: text || stripHtml(html),
    ...(replyTo ? { replyTo: typeof replyTo === 'string' ? replyTo : replyTo.email } : {}),
  });
  return { delivered: true, provider: 'smtp', messageId: info.messageId };
}

module.exports = { sendEmail };
