const Application = require('../models/Application');
const Job = require('../models/Job');
const storage = require('../services/storage.service');
const { extractPdfText } = require('../services/pdf.service');
const { queueAnalysis } = require('../services/analysis.service');
const { notifyApplicationReceived, notifyStageChange } = require('../services/notification.service');
const n8n = require('../services/n8n.service');
const { normalizePhone } = require('../utils/phone');
const { AppError, escapeRegex, paginate } = require('../utils/helpers');
const logger = require('../utils/logger');

const SORTS = {
  '-score': { 'ai.score': -1, createdAt: -1 },
  score: { 'ai.score': 1, createdAt: -1 },
  '-createdAt': { createdAt: -1 },
  createdAt: { createdAt: 1 },
  name: { 'candidate.name': 1 },
};

/* ---------------- PUBLIC ---------------- */

/**
 * POST /api/applications   (multipart/form-data)
 * fields: jobId, name, email, phone?, location?, linkedin?, portfolio?, coverLetter?, whatsappOptIn?
 * file:   resume (PDF)
 * Flow: validate -> extract text (pdf-parse) -> upload PDF to Cloudinary -> save URL in MongoDB
 *       -> queue AI analysis -> confirmation email/WhatsApp -> n8n event
 */
exports.apply = async (req, res) => {
  if (!req.file) throw new AppError('Please attach your resume as a PDF (form field "resume").', 400);
  const d = req.body;

  const job = await Job.findById(d.jobId);
  if (!job || job.status === 'draft') throw new AppError('Job not found.', 404);
  if (!job.isAcceptingApplications) throw new AppError('This job is no longer accepting applications.', 400);
  if (await Application.exists({ job: job._id, 'candidate.email': d.email })) {
    throw new AppError('You have already applied for this job with this email address.', 409);
  }

  const { text, pages } = await extractPdfText(req.file.buffer);
  const stored = await storage.uploadResume(req.file);

  let app;
  try {
    app = await Application.create({
      job: job._id,
      candidate: {
        name: d.name,
        email: d.email,
        phone: normalizePhone(d.phone) || '',
        location: d.location || '',
        linkedin: d.linkedin || '',
        portfolio: d.portfolio || '',
        whatsappOptIn: d.whatsappOptIn,
      },
      coverLetter: d.coverLetter || '',
      resume: { ...stored, pages: stored.pages || pages },
      resumeText: text,
      stageHistory: [{ from: null, to: 'Applied', note: 'Application submitted', at: new Date() }],
      ai: { status: 'pending' },
    });
  } catch (err) {
    await storage.deleteAsset(stored.publicId, stored.resourceType);
    throw err;
  }

  await Job.updateOne({ _id: job._id }, { $inc: { applicationsCount: 1 } });
  queueAnalysis(app._id);
  notifyApplicationReceived(app, job).catch((err) => logger.warn(`[apply] notification error: ${err.message}`));
  n8n.emit('application.created', n8n.applicationEventData(app, job));

  res.status(201).json({
    success: true,
    message: 'Application submitted successfully! A confirmation has been sent to your email.',
    data: {
      applicationId: app._id,
      jobTitle: job.title,
      stage: app.stage,
      textExtracted: text.length >= 50,
    },
  });
};

/** GET /api/applications/status?applicationId=...&email=...  (candidate self-service) */
exports.publicStatus = async (req, res) => {
  const { applicationId, email } = req.validatedQuery;
  const app = await Application.findOne({ _id: applicationId, 'candidate.email': email }).populate('job', 'title slug location');
  if (!app) throw new AppError('No application found with this ID and email.', 404);
  res.json({
    success: true,
    data: {
      applicationId: app._id,
      candidateName: app.candidate.name,
      job: app.job ? { title: app.job.title, slug: app.job.slug, location: app.job.location } : null,
      stage: app.stage,
      appliedAt: app.createdAt,
      updatedAt: app.updatedAt,
      timeline: app.stageHistory.map((h) => ({ stage: h.to, at: h.at })),
    },
  });
};

/* ---------------- HR ---------------- */

/** GET /api/applications  - filter by job, stage, score; search; sort; paginate */
exports.list = async (req, res) => {
  const { jobId, stage, aiStatus, minScore, q, sort, page, limit } = req.validatedQuery;
  const filter = {};
  if (jobId) filter.job = jobId;
  if (stage) filter.stage = stage;
  if (aiStatus) filter['ai.status'] = aiStatus;
  if (minScore !== undefined) filter['ai.score'] = { $gte: minScore };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ 'candidate.name': rx }, { 'candidate.email': rx }, { 'ai.matchedSkills': rx }];
  }
  const p = paginate(page, limit, 100);
  const [items, total] = await Promise.all([
    Application.find(filter)
      .select('-notifications -notes -stageHistory -ai.interviewQuestions -coverLetter')
      .populate('job', 'title slug')
      .sort(SORTS[sort])
      .skip(p.skip)
      .limit(p.limit),
    Application.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, page: p.page, limit: p.limit, total, totalPages: Math.ceil(total / p.limit) } });
};

/** GET /api/applications/:id  - candidate detail view (resume URL, AI summary, questions, history) */
exports.getOne = async (req, res) => {
  const app = await Application.findById(req.params.id)
    .populate('job', 'title slug requiredSkills niceToHaveSkills status')
    .populate('stageHistory.changedBy', 'name email');
  if (!app) throw new AppError('Application not found.', 404);
  res.json({ success: true, data: app });
};

/** PATCH /api/applications/:id/stage  { stage, note?, notify? } */
exports.updateStage = async (req, res) => {
  const app = await Application.findById(req.params.id).populate('job', 'title slug');
  if (!app) throw new AppError('Application not found.', 404);
  const { stage, note, notify } = req.body;
  if (app.stage === stage) throw new AppError(`Candidate is already in "${stage}".`, 400);

  const from = app.stage;
  app.stage = stage;
  app.stageHistory.push({ from, to: stage, note, changedBy: req.user._id, at: new Date() });
  await app.save();

  if (notify && app.job) {
    notifyStageChange(app, app.job, { stage, note }).catch((err) => logger.warn(`[stage] notification error: ${err.message}`));
  }
  n8n.emit('application.stage_changed', {
    ...n8n.applicationEventData(app, app.job),
    previousStage: from,
    note,
    changedBy: req.user.name,
    notified: notify,
  });

  res.json({ success: true, message: `Moved to ${stage}.${notify ? ' The candidate is being notified.' : ''}`, data: app });
};

/** PATCH /api/applications/bulk/stage  { ids: [...], stage, note?, notify? } */
exports.bulkStage = async (req, res) => {
  const { ids, stage, note, notify } = req.body;
  const apps = await Application.find({ _id: { $in: ids } }).populate('job', 'title slug');
  const changed = [];
  for (const app of apps) {
    if (app.stage === stage) continue;
    const from = app.stage;
    app.stage = stage;
    app.stageHistory.push({ from, to: stage, note, changedBy: req.user._id, at: new Date() });
    await app.save();
    changed.push({ app, from });
  }
  // notify one by one in the background (email/WhatsApp rate limits)
  (async () => {
    for (const { app, from } of changed) {
      if (notify && app.job) await notifyStageChange(app, app.job, { stage, note }).catch(() => {});
      n8n.emit('application.stage_changed', { ...n8n.applicationEventData(app, app.job), previousStage: from, note, changedBy: req.user.name, notified: notify });
    }
  })();
  res.json({ success: true, message: `${changed.length} candidate(s) moved to ${stage}.`, data: { updated: changed.map((c) => c.app._id) } });
};

/** POST /api/applications/:id/notes  { text } */
exports.addNote = async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw new AppError('Application not found.', 404);
  app.notes.push({ author: req.user._id, authorName: req.user.name, text: req.body.text, at: new Date() });
  await app.save();
  res.status(201).json({ success: true, message: 'Note added.', data: app.notes });
};

/** DELETE /api/applications/:id/notes/:noteId */
exports.deleteNote = async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw new AppError('Application not found.', 404);
  const note = app.notes.id(req.params.noteId);
  if (!note) throw new AppError('Note not found.', 404);
  if (String(note.author) !== String(req.user._id) && req.user.role !== 'admin') {
    throw new AppError('You can only delete your own notes.', 403);
  }
  note.deleteOne();
  await app.save();
  res.json({ success: true, message: 'Note deleted.', data: app.notes });
};

/** POST /api/applications/:id/reanalyze  - run the AI analysis again */
exports.reanalyze = async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw new AppError('Application not found.', 404);
  app.ai.status = 'pending';
  app.ai.errorMessage = '';
  await app.save();
  queueAnalysis(app._id);
  res.status(202).json({ success: true, message: 'Re-analysis queued. Refresh in a few seconds.', data: { applicationId: app._id } });
};

/** DELETE /api/applications/:id  - removes the record and the Cloudinary PDF */
exports.remove = async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw new AppError('Application not found.', 404);
  await storage.deleteAsset(app.resume?.publicId, app.resume?.resourceType || 'image');
  await app.deleteOne();
  await Job.updateOne({ _id: app.job, applicationsCount: { $gt: 0 } }, { $inc: { applicationsCount: -1 } });
  res.json({ success: true, message: 'Application deleted.' });
};
