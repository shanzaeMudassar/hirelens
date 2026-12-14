/**
 * Outgoing automation events -> n8n "Webhook" node.
 * Every event is POSTed as { event, timestamp, source, data } with header "x-hirelens-secret".
 * Events: job.created, job.status_changed, application.created, application.analyzed,
 *         application.stage_changed, chatbot.contact_request, test.ping
 * Calls are fire-and-forget: a slow or sleeping n8n server never slows down the API.
 */
const { env } = require('../config/env');
const logger = require('../utils/logger');

async function emitEvent(event, data = {}) {
  if (!env.features.n8nOutbound) return { delivered: false, skipped: true };
  const payload = { event, timestamp: new Date().toISOString(), source: 'hirelens-backend', data };
  try {
    const res = await fetch(env.n8n.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hirelens-secret': env.n8n.webhookSecret },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      logger.warn(`[n8n] ${event} -> HTTP ${res.status} (is the workflow active and the URL the *production* webhook URL?)`);
      return { delivered: false, status: res.status };
    }
    return { delivered: true, status: res.status };
  } catch (err) {
    logger.warn(`[n8n] ${event} not delivered: ${err.message}`);
    return { delivered: false, error: err.message };
  }
}

/** Non-blocking helper used by controllers. */
const emit = (event, data) => {
  emitEvent(event, data).catch(() => {});
};

/** Safe, compact application payload for automations (no resume text). */
function applicationEventData(app, job) {
  return {
    applicationId: String(app._id),
    candidateName: app.candidate?.name,
    candidateEmail: app.candidate?.email,
    candidatePhone: app.candidate?.phone || '',
    jobId: String(job?._id || app.job?._id || app.job),
    jobTitle: job?.title || app.job?.title || '',
    stage: app.stage,
    resumeUrl: app.resume?.url,
    ai: {
      status: app.ai?.status,
      score: app.ai?.score ?? null,
      recommendation: app.ai?.recommendation || null,
      summary: app.ai?.summary || '',
      matchedSkills: app.ai?.matchedSkills || [],
      missingSkills: app.ai?.missingSkills || [],
      source: app.ai?.source || null,
    },
    dashboardUrl: `${env.publicAppUrl}/hr/applications/${app._id}`,
    createdAt: app.createdAt,
  };
}

module.exports = { emitEvent, emit, applicationEventData };
