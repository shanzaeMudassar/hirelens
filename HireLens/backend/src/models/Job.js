const mongoose = require('mongoose');
const { JOB_STATUSES, EMPLOYMENT_TYPES, WORK_MODES, EXPERIENCE_LEVELS } = require('../config/constants');
const { slugify, randomSuffix } = require('../utils/helpers');

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, unique: true, index: true },
    department: { type: String, trim: true, maxlength: 80, default: '' },
    location: { type: String, trim: true, maxlength: 120, default: 'Lahore, Pakistan' },
    employmentType: { type: String, enum: EMPLOYMENT_TYPES, default: 'Full-time' },
    workMode: { type: String, enum: WORK_MODES, default: 'On-site' },
    experienceLevel: { type: String, enum: EXPERIENCE_LEVELS, default: 'Junior' },
    minExperienceYears: { type: Number, min: 0, max: 40, default: 0 },
    description: { type: String, required: true, maxlength: 10000 },
    responsibilities: { type: [String], default: [] },
    requiredSkills: {
      type: [String],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one required skill is needed' },
    },
    niceToHaveSkills: { type: [String], default: [] },
    salary: {
      min: { type: Number, min: 0 },
      max: { type: Number, min: 0 },
      currency: { type: String, default: 'PKR', maxlength: 5 },
      visible: { type: Boolean, default: false },
    },
    // Image asset: only the Cloudinary URL + public id are stored here.
    coverImage: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    status: { type: String, enum: JOB_STATUSES, default: 'open', index: true },
    deadline: Date,
    applicationsCount: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

jobSchema.virtual('isAcceptingApplications').get(function isAccepting() {
  return this.status === 'open' && (!this.deadline || this.deadline > new Date());
});

jobSchema.pre('validate', function makeSlug() {
  if (this.isNew || this.isModified('title')) {
    this.slug = `${slugify(this.title) || 'job'}-${randomSuffix(5)}`;
  }
});

jobSchema.index({ status: 1, createdAt: -1 });

jobSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.__v;
    delete ret.id;
    return ret;
  },
});

module.exports = mongoose.model('Job', jobSchema);
