/** GET /api/analytics/overview[?jobId=]  - HR dashboard numbers. */
const mongoose = require('mongoose');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { STAGES } = require('../config/constants');

// From the project slides: manual screening = 180 min per 50 resumes, HireLens = 5 min per 50 resumes.
const MINUTES_SAVED_PER_RESUME = (180 - 5) / 50;

exports.overview = async (req, res) => {
  const { jobId } = req.validatedQuery;
  const scope = jobId ? { job: new mongoose.Types.ObjectId(jobId) } : {};
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13));

  const [jobAgg, total, newThisWeek, stageAgg, scoreAgg, bucketAgg, perDay, topCandidates, recent] = await Promise.all([
    Job.aggregate([{ $match: jobId ? { _id: scope.job } : {} }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Application.countDocuments(scope),
    Application.countDocuments({ ...scope, createdAt: { $gte: weekAgo } }),
    Application.aggregate([{ $match: scope }, { $group: { _id: '$stage', count: { $sum: 1 } } }]),
    Application.aggregate([
      { $match: { ...scope, 'ai.status': 'completed' } },
      { $group: { _id: null, avg: { $avg: '$ai.score' }, max: { $max: '$ai.score' }, count: { $sum: 1 } } },
    ]),
    Application.aggregate([
      { $match: { ...scope, 'ai.status': 'completed' } },
      { $bucket: { groupBy: '$ai.score', boundaries: [0, 40, 60, 80, 101], default: 'other', output: { count: { $sum: 1 } } } },
    ]),
    Application.aggregate([
      { $match: { ...scope, createdAt: { $gte: start } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    Application.find({ ...scope, 'ai.status': 'completed', stage: { $nin: ['Rejected', 'Hired'] } })
      .sort({ 'ai.score': -1 })
      .limit(5)
      .populate('job', 'title')
      .select('candidate.name candidate.email stage ai.score ai.recommendation ai.matchedSkills job createdAt')
      .lean(),
    Application.find(scope)
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('job', 'title')
      .select('candidate.name stage ai.status ai.score job createdAt')
      .lean(),
  ]);

  const jobs = { draft: 0, open: 0, closed: 0, total: 0 };
  jobAgg.forEach((j) => {
    jobs[j._id] = j.count;
    jobs.total += j.count;
  });

  const stageMap = Object.fromEntries(stageAgg.map((s) => [s._id, s.count]));
  const stageDistribution = STAGES.map((stage) => ({ stage, count: stageMap[stage] || 0 }));

  const bucketLabels = { 0: '0-39', 40: '40-59', 60: '60-79', 80: '80-100' };
  const bucketMap = Object.fromEntries(bucketAgg.map((b) => [bucketLabels[b._id] || 'other', b.count]));
  const scoreDistribution = Object.values(bucketLabels).map((range) => ({ range, count: bucketMap[range] || 0 }));

  const dayMap = Object.fromEntries(perDay.map((d) => [d._id, d.count]));
  const applicationsOverTime = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    return { date: day, count: dayMap[day] || 0 };
  });

  const analyzed = scoreAgg[0]?.count || 0;
  res.json({
    success: true,
    data: {
      jobs,
      applications: {
        total,
        newThisWeek,
        analyzed,
        averageScore: analyzed ? Math.round(scoreAgg[0].avg) : null,
        highestScore: analyzed ? scoreAgg[0].max : null,
        shortlisted: stageMap.Shortlisted || 0,
        interviews: stageMap.Interview || 0,
        hired: stageMap.Hired || 0,
      },
      stageDistribution,
      scoreDistribution,
      applicationsOverTime,
      topCandidates,
      recentApplications: recent,
      impact: {
        resumesScreenedByAI: analyzed,
        estimatedMinutesSaved: Math.round(analyzed * MINUTES_SAVED_PER_RESUME),
      },
    },
  });
};
