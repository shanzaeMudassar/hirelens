/**
 * Candidate notifications (email via Brevo + WhatsApp via WAHA).
 * Every attempt is recorded in application.notifications so HR can see what was sent.
 */
const Application = require('../models/Application');
const { sendEmail } = require('./email.service');
const whatsapp = require('./whatsapp.service');
const templates = require('../templates/emailTemplates');
const logger = require('../utils/logger');

async function record(applicationId, entries) {
  if (!entries.length) return;
  await Application.updateOne({ _id: applicationId }, { $push: { notifications: { $each: entries, $slice: -50 } } });
}

async function trySend(channel, event, fn) {
  try {
    const result = await fn();
    if (result?.skipped) return { channel, event, status: 'skipped', detail: result.reason || result.provider || 'not configured' };
    return { channel, event, status: 'sent', detail: result?.messageId || result?.id || '' };
  } catch (err) {
    logger.warn(`[notify] ${channel} ${event} failed: ${err.message}`);
    return { channel, event, status: 'failed', detail: String(err.message).slice(0, 300) };
  }
}

async function notifyApplicationReceived(app, job) {
  const email = templates.applicationReceived({
    candidateName: app.candidate.name,
    jobTitle: job.title,
    applicationId: String(app._id),
    email: app.candidate.email,
  });
  const entries = [
    await trySend('email', 'application.received', () =>
      sendEmail({ to: { email: app.candidate.email, name: app.candidate.name }, ...email, tags: ['application-received'] }),
    ),
  ];
  if (app.candidate.phone && app.candidate.whatsappOptIn) {
    entries.push(
      await trySend('whatsapp', 'application.received', () =>
        whatsapp.sendText(app.candidate.phone, templates.WHATSAPP_STAGE_TEXT.Applied(app.candidate.name, job.title)),
      ),
    );
  }
  await record(app._id, entries);
  return entries;
}

async function notifyStageChange(app, job, { stage, note }) {
  const entries = [];
  const email = templates.stageUpdate({
    candidateName: app.candidate.name,
    jobTitle: job.title,
    stage,
    note,
    applicationId: String(app._id),
    email: app.candidate.email,
  });
  if (email) {
    entries.push(
      await trySend('email', `stage.${stage}`, () =>
        sendEmail({ to: { email: app.candidate.email, name: app.candidate.name }, ...email, tags: [`stage-${stage.toLowerCase()}`] }),
      ),
    );
  }
  const waText = templates.WHATSAPP_STAGE_TEXT[stage];
  if (waText && app.candidate.phone && app.candidate.whatsappOptIn) {
    const text = waText(app.candidate.name, job.title) + (note ? `\n\nMessage from HR: ${note}` : '');
    entries.push(await trySend('whatsapp', `stage.${stage}`, () => whatsapp.sendText(app.candidate.phone, text)));
  }
  await record(app._id, entries);
  return entries;
}

module.exports = { notifyApplicationReceived, notifyStageChange };
