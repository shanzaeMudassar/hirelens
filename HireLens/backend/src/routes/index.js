const router = require('express').Router();
const { protect, authorize, requireApiKey } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { imageUpload } = require('../middleware/upload');
const { chatLimiter } = require('../middleware/rateLimit');
const s = require('../validators/schemas');
const C = require('../config/constants');
const { env } = require('../config/env');
const { isDbConnected } = require('../config/db');

const analytics = require('../controllers/analytics.controller');
const uploads = require('../controllers/upload.controller');
const chat = require('../controllers/chat.controller');
const webhooks = require('../controllers/webhook.controller');
const integrations = require('../controllers/integration.controller');

const hr = [protect, authorize('admin', 'hr')];
const admin = [protect, authorize('admin')];

/* Health check (Railway / Render / UptimeRobot) */
router.get('/health', (_req, res) => {
  const db = isDbConnected();
  res.status(db ? 200 : 503).json({
    success: db,
    status: db ? 'ok' : 'degraded',
    database: db ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
    services: env.features,
    time: new Date().toISOString(),
  });
});

/* Enum values for frontend dropdowns */
router.get('/meta', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({
    success: true,
    data: {
      appName: env.appName,
      companyName: env.companyName,
      stages: C.STAGES,
      jobStatuses: C.JOB_STATUSES,
      employmentTypes: C.EMPLOYMENT_TYPES,
      workModes: C.WORK_MODES,
      experienceLevels: C.EXPERIENCE_LEVELS,
      recommendations: C.RECOMMENDATIONS,
      maxResumeMb: env.upload.maxResumeMb,
      maxImageMb: env.upload.maxImageMb,
      allowHrSignup: env.allowHrSignup,
    },
  });
});

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./user.routes'));
router.use('/jobs', require('./job.routes'));
router.use('/applications', require('./application.routes'));

/* Analytics */
router.get('/analytics/overview', ...hr, validate(s.analyticsQuery, 'query'), analytics.overview);

/* Uploads (Cloudinary) */
router.post('/uploads/image', ...hr, imageUpload, validate(s.imageUpload), uploads.uploadImage);
router.delete('/uploads/image', ...hr, validate(s.deleteImage), uploads.deleteImage);

/* Chatbot */
router.post('/chat', chatLimiter, validate(s.chat), chat.publicChat);
router.post('/chat/contact', chatLimiter, validate(s.contact), chat.contactHr);
router.get('/chat/history/:sessionId', chat.history);
router.post('/chat/hr', ...hr, chatLimiter, validate(s.hrChat), chat.hrChat);

/* Webhooks (WAHA -> backend) */
router.post('/webhooks/waha', webhooks.waha);

/* Integrations: admin tests */
router.get('/integrations/status', ...admin, integrations.status);
router.post('/integrations/test/email', ...admin, validate(s.testEmail), integrations.testEmail);
router.post('/integrations/test/whatsapp', ...admin, validate(s.testWhatsapp), integrations.testWhatsapp);
router.post('/integrations/test/n8n', ...admin, integrations.testN8n);

/* Integrations: n8n -> backend (header X-Api-Key) */
router.get('/integrations/n8n/summary', requireApiKey, validate(s.summaryQuery, 'query'), integrations.n8nSummary);
router.get('/integrations/n8n/applications', requireApiKey, validate(s.n8nApplicationsQuery, 'query'), integrations.n8nApplications);
router.post('/integrations/n8n/email', requireApiKey, validate(s.n8nEmail), integrations.n8nEmail);
router.post('/integrations/n8n/whatsapp', requireApiKey, validate(s.n8nWhatsapp), integrations.n8nWhatsapp);

module.exports = router;
