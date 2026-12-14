/**
 * Background AI analysis queue.
 * The apply endpoint answers immediately; the resume is scored in the background
 * (max AI_CONCURRENCY at a time so the Gemini free-tier rate limit is respected).
 */
const Application = require('../models/Application');
const { analyzeResume } = require('./ai.service');
const { extractPdfText } = require('./pdf.service');
const { downloadFile } = require('./storage.service');
const n8n = require('./n8n.service');
const { env } = require('../config/env');
const logger = require('../utils/logger');

const queue = [];
const queued = new Set();
let running = 0;
const idleWaiters = [];

async function analyzeApplication(applicationId) {
  const app = await Application.findById(applicationId).select('+resumeText').populate('job');
  if (!app) return null;
  if (!app.job) {
    app.ai.status = 'failed';
    app.ai.errorMessage = 'The job for this application no longer exists.';
    await app.save();
    return app;
  }

  app.ai.status = 'processing';
  await app.save();

  try {
    let text = app.resumeText || '';
    if (text.length < 50 && /^https:\/\/res\.cloudinary\.com\//.test(app.resume?.url || '') && app.resume?.publicId) {
      // Older/missing text: download the stored PDF from Cloudinary and extract again
      const buffer = await downloadFile(app.resume.url);
      text = (await extractPdfText(buffer)).text;
      app.resumeText = text;
    }
    if (text.length < 50) {
      app.ai.status = 'failed';
      app.ai.errorMessage = 'No readable text found in the PDF (it may be a scanned image). Ask the candidate for a text-based PDF.';
      app.ai.score = 0;
      app.ai.analyzedAt = new Date();
      await app.save();
      return app;
    }

    const result = await analyzeResume(app.job, text);
    app.ai = { ...result, status: 'completed', analyzedAt: new Date() };
    await app.save();
    n8n.emit('application.analyzed', n8n.applicationEventData(app, app.job));
  } catch (err) {
    logger.error(`[analysis] ${applicationId} failed: ${err.message}`);
    app.ai.status = 'failed';
    app.ai.errorMessage = String(err.message).slice(0, 300);
    await app.save().catch(() => {});
  }
  return app;
}

function pump() {
  while (running < Math.max(1, env.ai.concurrency) && queue.length) {
    const id = queue.shift();
    running += 1;
    analyzeApplication(id)
      .catch((err) => logger.error(`[analysis] unexpected error for ${id}: ${err.message}`))
      .finally(() => {
        running -= 1;
        queued.delete(id);
        if (!running && !queue.length) idleWaiters.splice(0).forEach((resolve) => resolve());
        pump();
      });
  }
}

/** Adds an application to the analysis queue (duplicates are ignored). */
function queueAnalysis(applicationId) {
  const id = String(applicationId);
  if (queued.has(id)) return;
  queued.add(id);
  queue.push(id);
  setImmediate(pump);
}

/** Resolves when the queue is empty (used by tests and graceful shutdown). */
function whenIdle() {
  if (!running && !queue.length) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

/** On startup, re-queue analyses interrupted by a restart/redeploy. */
async function resumePendingAnalyses() {
  const pending = await Application.find({ 'ai.status': { $in: ['pending', 'processing'] } })
    .select('_id')
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();
  pending.forEach((a) => queueAnalysis(a._id));
  if (pending.length) logger.info(`[analysis] Re-queued ${pending.length} unfinished resume analyses`);
}

module.exports = { queueAnalysis, analyzeApplication, resumePendingAnalyses, whenIdle };
