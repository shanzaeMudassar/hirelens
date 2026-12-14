const mongoose = require('mongoose');
const Job = require('../models/Job');
const Application = require('../models/Application');
const storage = require('../services/storage.service');
const n8n = require('../services/n8n.service');
const { invalidateJobsCache } = require('../services/chatbot.service');
const { env } = require('../config/env');
const { STAGES } = require('../config/constants');
const { AppError, escapeRegex, paginate, cleanList } = require('../utils/helpers');

const isObjectId = (v) => /^[a-f\d]{24}$/i.test(String(v));

const toPublicJob = (doc) => {
  const j = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete j.createdBy;
  if (!j.salary?.visible) delete j.salary;
  return j;
};

const searchFilter = (q) => {
  const rx = new RegExp(escapeRegex(q), 'i');
  return { $or: [{ title: rx }, { department: rx }, { location: rx }, { requiredSkills: rx }, { description: rx }] };
};

const normalizeJobBody = (body) => {
  const out = { ...body };
  ['requiredSkills', 'niceToHaveSkills'].forEach((k) => {
    if (out[k] !== undefined) out[k] = cleanList(out[k], 30);
  });
  if (out.salary && out.salary.min !== undefined && out.salary.max !== undefined && out.salary.min > out.salary.max) {
    throw new AppError('Salary minimum cannot be greater than maximum.', 400);
  }
  Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
};

const jobEventData = (job) => ({
  jobId: String(job._id),
  title: job.title,
  slug: job.slug,
  status: job.status,
  location: job.location,
  workMode: job.workMode,
  employmentType: job.employmentType,
  requiredSkills: job.requiredSkills,
  deadline: job.deadline || null,
  url: `${env.publicAppUrl}/jobs/${job.slug}`,
});

async function stageCountsFor(jobIds) {
  const rows = await Application.aggregate([
    { $match: { job: { $in: jobIds.map((id) => new mongoose.Types.ObjectId(String(id))) } } },
    {
      $group: {
        _id: { job: '$job', stage: '$stage' },
        count: { $sum: 1 },
        avgScore: { $avg: '$ai.score' },
      },
    },
  ]);
  const map = {};
  rows.forEach((r) => {
    const key = String(r._id.job);
    map[key] = map[key] || { pipeline: Object.fromEntries(STAGES.map((s) => [s, 0])), total: 0 };
    map[key].pipeline[r._id.stage] = r.count;
    map[key].total += r.count;
  });
  return map;
}

/* ---------------- PUBLIC ---------------- */

/** GET /api/jobs  - open jobs with search, filters and pagination */
exports.listPublic = async (req, res) => {
  const { q, location, employmentType, workMode, experienceLevel, page, limit } = req.validatedQuery;
  const filter = { status: 'open', $and: [{ $or: [{ deadline: null }, { deadline: { $gt: new Date() } }] }] };
  if (q) filter.$and.push(searchFilter(q));
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  if (employmentType) filter.employmentType = employmentType;
  if (workMode) filter.workMode = workMode;
  if (experienceLevel) filter.experienceLevel = experienceLevel;

  const p = paginate(page, limit, 50);
  const [items, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    Job.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'public, max-age=30, s-maxage=60');
  res.json({ success: true, data: { items: items.map(toPublicJob), page: p.page, limit: p.limit, total, totalPages: Math.ceil(total / p.limit) } });
};

/** GET /api/jobs/:idOrSlug */
exports.getPublic = async (req, res) => {
  const { idOrSlug } = req.params;
  const job = await Job.findOne(isObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: String(idOrSlug).toLowerCase() });
  if (!job || job.status === 'draft') throw new AppError('Job not found.', 404);
  res.set('Cache-Control', 'public, max-age=30, s-maxage=60');
  res.json({ success: true, data: toPublicJob(job) });
};

/* ---------------- HR ---------------- */

/** GET /api/jobs/manage/all  - every job (any status) with pipeline counts */
exports.listManaged = async (req, res) => {
  const { q, status, location, employmentType, workMode, experienceLevel, page, limit } = req.validatedQuery;
  const filter = {};
  if (status) filter.status = status;
  if (q) Object.assign(filter, searchFilter(q));
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  if (employmentType) filter.employmentType = employmentType;
  if (workMode) filter.workMode = workMode;
  if (experienceLevel) filter.experienceLevel = experienceLevel;

  const p = paginate(page, limit, 100);
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('createdBy', 'name email'),
    Job.countDocuments(filter),
  ]);
  const counts = await stageCountsFor(jobs.map((j) => j._id));
  const items = jobs.map((j) => ({
    ...j.toJSON(),
    pipeline: counts[String(j._id)]?.pipeline || Object.fromEntries(STAGES.map((s) => [s, 0])),
  }));
  res.json({ success: true, data: { items, page: p.page, limit: p.limit, total, totalPages: Math.ceil(total / p.limit) } });
};

/** GET /api/jobs/manage/:id */
exports.getManaged = async (req, res) => {
  const job = await Job.findById(req.params.id).populate('createdBy', 'name email');
  if (!job) throw new AppError('Job not found.', 404);
  const counts = await stageCountsFor([job._id]);
  res.json({
    success: true,
    data: { ...job.toJSON(), pipeline: counts[String(job._id)]?.pipeline || Object.fromEntries(STAGES.map((s) => [s, 0])) },
  });
};

/** POST /api/jobs */
exports.create = async (req, res) => {
  const job = await Job.create({ ...normalizeJobBody(req.body), createdBy: req.user._id });
  invalidateJobsCache();
  n8n.emit('job.created', jobEventData(job));
  res.status(201).json({ success: true, message: 'Job created.', data: job });
};

/** PATCH /api/jobs/:id */
exports.update = async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new AppError('Job not found.', 404);
  const body = normalizeJobBody(req.body);
  const oldCover = job.coverImage?.publicId;
  if (body.coverImage && oldCover && body.coverImage.publicId !== oldCover) await storage.deleteAsset(oldCover, 'image');
  const statusChanged = body.status && body.status !== job.status;
  Object.assign(job, body);
  await job.save();
  invalidateJobsCache();
  if (statusChanged) n8n.emit('job.status_changed', jobEventData(job));
  res.json({ success: true, message: 'Job updated.', data: job });
};

/** PATCH /api/jobs/:id/status  { status: "open" | "closed" | "draft" } */
exports.setStatus = async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new AppError('Job not found.', 404);
  job.status = req.body.status;
  await job.save();
  invalidateJobsCache();
  n8n.emit('job.status_changed', jobEventData(job));
  res.json({ success: true, message: `Job is now ${job.status}.`, data: job });
};

/** DELETE /api/jobs/:id  - also deletes its applications and their Cloudinary files */
exports.remove = async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new AppError('Job not found.', 404);
  const apps = await Application.find({ job: job._id }).select('resume.publicId resume.resourceType').lean();
  await Promise.allSettled(apps.map((a) => storage.deleteAsset(a.resume?.publicId, a.resume?.resourceType || 'image')));
  await Application.deleteMany({ job: job._id });
  if (job.coverImage?.publicId) await storage.deleteAsset(job.coverImage.publicId, 'image');
  await job.deleteOne();
  invalidateJobsCache();
  res.json({ success: true, message: `Job deleted together with ${apps.length} application(s).` });
};

/** GET /api/jobs/:id/ranking  - AI Ranking Board (candidates sorted by Match Score) */
exports.ranking = async (req, res) => {
  const job = await Job.findById(req.params.id).select('title status requiredSkills niceToHaveSkills');
  if (!job) throw new AppError('Job not found.', 404);
  const { stage, limit } = req.validatedQuery;
  const filter = { job: job._id };
  if (stage) filter.stage = stage;
  const apps = await Application.find(filter)
    .select(
      'candidate.name candidate.email candidate.phone stage resume.url resume.thumbnailUrl createdAt ' +
        'ai.status ai.score ai.recommendation ai.summary ai.matchedSkills ai.missingSkills ai.source',
    )
    .sort({ 'ai.score': -1, createdAt: 1 })
    .limit(limit)
    .lean();
  const items = apps.map((a, i) => ({ rank: i + 1, ...a }));
  res.json({ success: true, data: { job, total: items.length, items } });
};
