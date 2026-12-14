/** Request validation schemas (zod). Invalid requests get a 400 with field-level details. */
const { z } = require('zod');
const C = require('../config/constants');

const objectId = z.string().trim().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const text = (max) => z.string().trim().max(max);
const email = z.string().trim().toLowerCase().email('Invalid email address').max(120);
const page = z.coerce.number().int().min(1).default(1);

/** Accepts "https://x.com", "x.com/profile" (adds https://) or empty. */
const lenientUrl = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return undefined;
    const s = String(v).trim();
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : `https://${s}`;
  },
  z.union([z.literal(''), z.string().url('Invalid URL').max(300)]).optional(),
);

/** Accepts arrays, JSON arrays or comma separated strings (multipart forms send strings). */
const stringList = (maxItems = 30, maxLen = 80) =>
  z.preprocess(
    (v) => {
      if (v === undefined || v === null || v === '') return [];
      if (Array.isArray(v)) return v;
      if (typeof v === 'string') {
        try {
          const parsed = JSON.parse(v);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          /* not JSON */
        }
        return v.split(/[,\n]/);
      }
      return v;
    },
    z
      .array(z.string().trim().max(maxLen))
      .transform((a) => a.filter(Boolean))
      .pipe(z.array(z.string()).max(maxItems)),
  );

const boolish = z.preprocess(
  (v) => (typeof v === 'string' ? ['true', '1', 'yes', 'on'].includes(v.toLowerCase()) : v),
  z.boolean(),
);

const optionalDate = z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional());

/* ---------------- auth & users ---------------- */
const register = z.object({
  name: text(80).min(2, 'Name is too short'),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  company: text(120).optional(),
});

const login = z.object({ email, password: z.string().min(1, 'Password is required').max(100) });

const updateMe = z
  .object({
    name: text(80).min(2).optional(),
    company: text(120).optional(),
    phone: text(30).optional(),
    avatarUrl: lenientUrl,
    currentPassword: z.string().max(100).optional(),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100).optional(),
  })
  .refine((d) => !d.newPassword || d.currentPassword, { message: 'currentPassword is required', path: ['currentPassword'] });

const createUser = register.extend({ role: z.enum(C.ROLES).default('hr') });
const updateUser = z.object({
  name: text(80).min(2).optional(),
  company: text(120).optional(),
  role: z.enum(C.ROLES).optional(),
  isActive: z.boolean().optional(),
});

/* ---------------- jobs ---------------- */
const jobFields = {
  title: text(120).min(3, 'Title is too short'),
  department: text(80).optional(),
  location: text(120).optional(),
  employmentType: z.enum(C.EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(C.WORK_MODES).optional(),
  experienceLevel: z.enum(C.EXPERIENCE_LEVELS).optional(),
  minExperienceYears: z.coerce.number().min(0).max(40).optional(),
  description: text(10000).min(20, 'Description should be at least 20 characters'),
  responsibilities: stringList(30, 300).optional(),
  requiredSkills: stringList(30).refine((a) => a.length > 0, 'Add at least one required skill'),
  niceToHaveSkills: stringList(30).optional(),
  salary: z
    .object({
      min: z.coerce.number().min(0).optional(),
      max: z.coerce.number().min(0).optional(),
      currency: text(5).optional(),
      visible: z.boolean().optional(),
    })
    .optional(),
  coverImage: z
    .object({ url: z.union([z.literal(''), z.string().url().max(500)]), publicId: text(200).optional() })
    .optional(),
  status: z.enum(C.JOB_STATUSES).optional(),
  deadline: optionalDate,
};
const createJob = z.object(jobFields);
const updateJob = z.object(jobFields).partial();
const jobStatus = z.object({ status: z.enum(C.JOB_STATUSES) });

const publicJobsQuery = z.object({
  q: text(100).optional(),
  location: text(100).optional(),
  employmentType: z.enum(C.EMPLOYMENT_TYPES).optional(),
  workMode: z.enum(C.WORK_MODES).optional(),
  experienceLevel: z.enum(C.EXPERIENCE_LEVELS).optional(),
  page,
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
const manageJobsQuery = publicJobsQuery.extend({
  status: z.enum(C.JOB_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/* ---------------- applications ---------------- */
const apply = z.object({
  jobId: objectId,
  name: text(100).min(2, 'Please enter your full name'),
  email,
  phone: text(30).optional().default(''),
  location: text(120).optional(),
  linkedin: lenientUrl,
  portfolio: lenientUrl,
  coverLetter: text(5000).optional(),
  whatsappOptIn: boolish.optional().default(true),
});

const listApplicationsQuery = z.object({
  jobId: objectId.optional(),
  stage: z.enum(C.STAGES).optional(),
  aiStatus: z.enum(C.AI_STATUSES).optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  q: text(100).optional(),
  sort: z.enum(['-score', 'score', '-createdAt', 'createdAt', 'name']).default('-createdAt'),
  page,
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const statusQuery = z.object({ applicationId: objectId, email });

const updateStage = z.object({
  stage: z.enum(C.STAGES),
  note: text(1000).optional().default(''),
  notify: z.boolean().optional().default(true),
});
const bulkStage = updateStage.extend({ ids: z.array(objectId).min(1).max(100) });
const addNote = z.object({ text: text(2000).min(1, 'Note cannot be empty') });

const rankingQuery = z.object({ stage: z.enum(C.STAGES).optional(), limit: z.coerce.number().int().min(1).max(500).default(200) });
const analyticsQuery = z.object({ jobId: objectId.optional() });

/* ---------------- uploads ---------------- */
const imageUpload = z.object({ folder: z.enum(['job-covers', 'avatars', 'company', 'misc']).default('misc') });
const deleteImage = z.object({ publicId: text(250).min(3) });

/* ---------------- chat ---------------- */
const chat = z.object({
  message: text(2000).min(1, 'Message cannot be empty'),
  sessionId: text(120).optional(),
});
const hrChat = chat.extend({ jobId: objectId.optional(), applicationId: objectId.optional() });
const contact = z.object({
  name: text(100).min(2),
  email,
  phone: text(30).optional(),
  message: text(3000).min(5, 'Message is too short'),
  sessionId: text(120).optional(),
});

/* ---------------- integrations ---------------- */
const n8nEmail = z
  .object({
    to: z.union([email, z.array(email).min(1).max(20)]),
    subject: text(200).min(1),
    title: text(200).optional(),
    html: z.string().max(200000).optional(),
    text: z.string().max(20000).optional(),
  })
  .refine((d) => d.html || d.text, { message: 'Provide html or text', path: ['html'] });
const n8nWhatsapp = z.object({ to: text(60).min(5), text: text(4000).min(1) });
const summaryQuery = z.object({
  hours: z.coerce.number().int().min(1).max(744).default(24),
  minScore: z.coerce.number().min(0).max(100).default(75),
});
const n8nApplicationsQuery = z.object({
  since: z.coerce.date().optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
const testEmail = z.object({ to: email.optional() });
const testWhatsapp = z.object({ to: text(60).min(5), text: text(1000).optional() });

module.exports = {
  register,
  login,
  updateMe,
  createUser,
  updateUser,
  createJob,
  updateJob,
  jobStatus,
  publicJobsQuery,
  manageJobsQuery,
  apply,
  listApplicationsQuery,
  statusQuery,
  updateStage,
  bulkStage,
  addNote,
  rankingQuery,
  analyticsQuery,
  imageUpload,
  deleteImage,
  chat,
  hrChat,
  contact,
  n8nEmail,
  n8nWhatsapp,
  summaryQuery,
  n8nApplicationsQuery,
  testEmail,
  testWhatsapp,
};
