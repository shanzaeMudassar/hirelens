const mongoose = require('mongoose');
const { STAGES, AI_STATUSES, RECOMMENDATIONS } = require('../config/constants');

const { ObjectId } = mongoose.Schema.Types;

const interviewQuestionSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    type: { type: String, enum: ['technical', 'behavioral'], default: 'technical' },
    focus: { type: String, default: '' }, // which skill / project / gap the question targets
  },
  { _id: false },
);

const aiSchema = new mongoose.Schema(
  {
    status: { type: String, enum: AI_STATUSES, default: 'pending' },
    score: { type: Number, min: 0, max: 100 }, // 0-100 % Match Score
    summary: { type: String, default: '' }, // 2-line summary
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    strengths: { type: [String], default: [] },
    concerns: { type: [String], default: [] },
    experienceYears: { type: Number, min: 0 },
    recommendation: { type: String, enum: [...RECOMMENDATIONS, null] },
    interviewQuestions: { type: [interviewQuestionSchema], default: [] },
    source: { type: String, enum: ['gemini', 'fallback', null] }, // gemini = AI, fallback = keyword scorer
    modelUsed: { type: String, default: '' },
    analyzedAt: Date,
    errorMessage: { type: String, default: '' },
  },
  { _id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    job: { type: ObjectId, ref: 'Job', required: true, index: true },
    candidate: {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      email: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
      phone: { type: String, trim: true, default: '' }, // normalised digits, e.g. 923001234567
      location: { type: String, trim: true, maxlength: 120, default: '' },
      linkedin: { type: String, trim: true, maxlength: 300, default: '' },
      portfolio: { type: String, trim: true, maxlength: 300, default: '' },
      whatsappOptIn: { type: Boolean, default: true },
    },
    coverLetter: { type: String, maxlength: 5000, default: '' },

    // PDF asset: stored on Cloudinary, only the URL and metadata live in MongoDB.
    resume: {
      url: { type: String, required: true },
      publicId: { type: String, default: '' },
      resourceType: { type: String, default: 'image' },
      originalName: { type: String, default: '' },
      bytes: Number,
      pages: Number,
      thumbnailUrl: { type: String, default: '' },
    },
    resumeText: { type: String, select: false }, // extracted with pdf-parse, hidden by default

    stage: { type: String, enum: STAGES, default: 'Applied', index: true },
    stageHistory: [
      {
        _id: false,
        from: { type: String, enum: [...STAGES, null] },
        to: { type: String, enum: STAGES },
        note: { type: String, default: '' },
        changedBy: { type: ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],

    ai: { type: aiSchema, default: () => ({}) },

    notes: [
      {
        author: { type: ObjectId, ref: 'User' },
        authorName: String,
        text: { type: String, maxlength: 2000 },
        at: { type: Date, default: Date.now },
      },
    ],

    notifications: [
      {
        _id: false,
        channel: { type: String, enum: ['email', 'whatsapp'] },
        event: String,
        status: { type: String, enum: ['sent', 'failed', 'skipped'] },
        detail: String,
        at: { type: Date, default: Date.now },
      },
    ],

    source: { type: String, enum: ['website', 'whatsapp', 'email', 'referral', 'other'], default: 'website' },
  },
  { timestamps: true },
);

// One application per email per job
applicationSchema.index({ job: 1, 'candidate.email': 1 }, { unique: true });
applicationSchema.index({ job: 1, 'ai.score': -1 });
applicationSchema.index({ 'candidate.phone': 1 });
applicationSchema.index({ createdAt: -1 });

applicationSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    delete ret.resumeText;
    return ret;
  },
});

module.exports = mongoose.model('Application', applicationSchema);
