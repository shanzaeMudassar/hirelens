/** Shared enums used by models, validators and the frontend (via GET /api/meta). */

const ROLES = ['admin', 'hr'];

const JOB_STATUSES = ['draft', 'open', 'closed'];
const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Temporary'];
const WORK_MODES = ['On-site', 'Remote', 'Hybrid'];
const EXPERIENCE_LEVELS = ['Intern', 'Junior', 'Mid', 'Senior', 'Lead'];

// Candidate pipeline (Applied -> Shortlisted -> Interview -> Offered -> Hired, or Rejected)
const STAGES = ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Hired', 'Rejected'];

const AI_STATUSES = ['pending', 'processing', 'completed', 'failed'];
const RECOMMENDATIONS = ['Strong Fit', 'Good Fit', 'Possible Fit', 'Not a Fit'];

module.exports = {
  ROLES,
  JOB_STATUSES,
  EMPLOYMENT_TYPES,
  WORK_MODES,
  EXPERIENCE_LEVELS,
  STAGES,
  AI_STATUSES,
  RECOMMENDATIONS,
};
