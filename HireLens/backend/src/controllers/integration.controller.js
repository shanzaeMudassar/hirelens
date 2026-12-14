/**
 * Integration endpoints.
 *  - Admin (JWT): status + test buttons for Brevo, WAHA and n8n
 *  - n8n (X-Api-Key): data for workflows + "send email/WhatsApp" actions, so n8n never needs the Brevo key
 */
const Job = require('../models/Job');
const Application = require('../models/Application');
const { sendEmail } = require('../services/email.service');
const whatsapp = require('../services/whatsapp.service');
const n8n = require('../services/n8n.service');
const { checkGemini } = require('../services/ai.service');
const templates = require('../templates/emailTemplates');
const { STAGES } = require('../config/constants');
const { env } = require('../config/env');
const { AppError } = require('../utils/helpers');

const appRow = (a) => ({
  applicationId: String(a._id),
  candidateName: a.candidate?.name,
  candidateEmail: a.candidate?.email,
  jobTitle: a.job?.title || '',
  stage: a.stage,
  score: a.ai?.score ?? null,
  recommendation: a.ai?.recommendation || null,
  aiStatus: a.ai?.status,
  createdAt: a.createdAt,
  dashboardUrl: `${env.publicAppUrl}/hr/applications/${a._id}`,
});

/* ---------------- admin ---------------- */

/** GET /api/integrations/status */
exports.status = async (_req, res) => {
  const [gemini, waha] = await Promise.all([checkGemini(), whatsapp.getSessionStatus()]);
  res.json({
    success: true,
    data: {
      environment: env.nodeEnv,
      features: env.features,
      email: { provider: env.email.provider, from: env.email.fromEmail || null, hrInbox: env.email.hrInbox || null },
      cloudinary: { configured: env.features.cloudinary, folder: env.cloudinary.folder },
      gemini,
      waha,
      n8n: { outboundWebhook: env.features.n8nOutbound, inboundApiKey: env.features.n8nInbound },
      frontendUrls: env.frontendUrls,
    },
  });
};

/** POST /api/integrations/test/email  { to? } */
exports.testEmail = async (req, res) => {
  const to = req.body.to || req.user.email;
  try {
    const result = await sendEmail({
      to,
      subject: `${env.appName} test email`,
      html: templates.genericEmail({ title: 'Email is working!', text: `This test email was sent from the ${env.appName} backend using ${env.email.provider}.` }),
      tags: ['test'],
    });
    res.json({ success: true, message: result.delivered ? `Test email sent to ${to}.` : 'Email provider not configured - printed to server console.', data: result });
  } catch (err) {
    throw new AppError(`Email failed: ${err.message}`, 502);
  }
};

/** POST /api/integrations/test/whatsapp  { to, text? } */
exports.testWhatsapp = async (req, res) => {
  try {
    const result = await whatsapp.sendText(req.body.to, req.body.text || `Hello from ${env.appName}! WhatsApp (WAHA) is connected.`);
    if (result.skipped) throw new AppError(`WhatsApp not sent: ${result.reason}`, 400);
    res.json({ success: true, message: 'WhatsApp message sent.', data: result });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(`WhatsApp failed: ${err.message}`, 502);
  }
};

/** POST /api/integrations/test/n8n */
exports.testN8n = async (req, res) => {
  const result = await n8n.emitEvent('test.ping', { by: req.user.email, message: 'Hello from HireLens' });
  if (result.skipped) throw new AppError('N8N_WEBHOOK_URL is not configured.', 400);
  if (!result.delivered) throw new AppError(`n8n did not accept the event (${result.status || result.error}). Is the workflow active?`, 502);
  res.json({ success: true, message: 'n8n received the test event.', data: result });
};

/* ---------------- n8n (X-Api-Key) ---------------- */

/** GET /api/integrations/n8n/summary?hours=24&minScore=75  - used by the Daily Digest workflow */
exports.n8nSummary = async (req, res) => {
  const { hours, minScore } = req.validatedQuery;
  const since = new Date(Date.now() - hours * 3600000);
  const [newApps, stageChanges, pipelineAgg, openJobs, pendingAnalysis] = await Promise.all([
    Application.find({ createdAt: { $gte: since } })
      .populate('job', 'title')
      .select('candidate.name candidate.email stage ai.status ai.score ai.recommendation job createdAt')
      .sort({ 'ai.score': -1 })
      .limit(100)
      .lean(),
    Application.aggregate([
      { $unwind: '$stageHistory' },
      { $match: { 'stageHistory.at': { $gte: since }, 'stageHistory.from': { $ne: null } } },
      { $group: { _id: '$stageHistory.to', count: { $sum: 1 } } },
    ]),
    Application.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    Job.countDocuments({ status: 'open' }),
    Application.countDocuments({ 'ai.status': { $in: ['pending', 'processing'] } }),
  ]);
  const rows = newApps.map(appRow);
  const topMatches = rows.filter((r) => r.score !== null && r.score >= minScore);
  const pipelineMap = Object.fromEntries(pipelineAgg.map((p) => [p._id, p.count]));
  res.json({
    success: true,
    data: {
      periodHours: hours,
      since,
      generatedAt: new Date(),
      totals: { newApplications: rows.length, topMatches: topMatches.length, openJobs, pendingAnalysis },
      newApplications: rows,
      topMatches,
      stageChanges: Object.fromEntries(stageChanges.map((s) => [s._id, s.count])),
      pipeline: Object.fromEntries(STAGES.map((s) => [s, pipelineMap[s] || 0])),
      dashboardUrl: `${env.publicAppUrl}/hr`,
    },
  });
};

/** GET /api/integrations/n8n/applications?since=ISO&minScore=&limit= */
exports.n8nApplications = async (req, res) => {
  const { since, minScore, limit } = req.validatedQuery;
  const filter = {};
  if (since) filter.createdAt = { $gte: since };
  if (minScore !== undefined) filter['ai.score'] = { $gte: minScore };
  const apps = await Application.find(filter).populate('job', 'title').sort({ createdAt: -1 }).limit(limit).lean();
  res.json({ success: true, data: apps.map(appRow) });
};

/** POST /api/integrations/n8n/email  { to, subject, html? | text?, title? } */
exports.n8nEmail = async (req, res) => {
  const { to, subject, html, text, title } = req.body;
  let fullHtml;
  if (html) fullHtml = /^\s*(<!doctype|<html)/i.test(html) ? html : templates.layout({ title: title || subject, bodyHtml: html });
  else fullHtml = templates.genericEmail({ title: title || subject, text }); // plain text is HTML-escaped
  try {
    const result = await sendEmail({ to: Array.isArray(to) ? to : [to], subject, html: fullHtml, text, tags: ['n8n'] });
    res.json({ success: true, data: result });
  } catch (err) {
    throw new AppError(`Email failed: ${err.message}`, 502);
  }
};

/** POST /api/integrations/n8n/whatsapp  { to, text } */
exports.n8nWhatsapp = async (req, res) => {
  try {
    const result = await whatsapp.sendText(req.body.to, req.body.text);
    res.json({ success: true, data: result });
  } catch (err) {
    throw new AppError(`WhatsApp failed: ${err.message}`, 502);
  }
};
