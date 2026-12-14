/**
 * Central configuration. Every setting comes from environment variables
 * (a local .env file during development, the Railway/Render "Variables" tab in production).
 */
require('dotenv').config();

const toBool = (value, fallback = false) =>
  value === undefined || value === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
const toInt = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};
const toList = (value) =>
  String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const trimSlash = (url) => (url ? String(url).trim().replace(/\/+$/, '') : '');

const nodeEnv = process.env.NODE_ENV || 'development';

const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: toInt(process.env.PORT, 5000),
  trustProxy: toInt(process.env.TRUST_PROXY, 1),

  appName: process.env.APP_NAME || 'HireLens',
  companyName: process.env.COMPANY_NAME || 'HireLens',
  companyAbout:
    process.env.COMPANY_ABOUT ||
    'We are a growing software house that hires developers, designers and interns. Apply online with your PDF resume.',

  mongoUri: process.env.MONGODB_URI,

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  // Comma separated. The FIRST url is used in email links (e.g. https://hirelens.vercel.app)
  frontendUrls: toList(process.env.FRONTEND_URL).map(trimSlash),
  allowVercelPreviews: toBool(process.env.ALLOW_VERCEL_PREVIEWS, false),
  allowHrSignup: toBool(process.env.ALLOW_HR_SIGNUP, false),

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    folder: process.env.CLOUDINARY_FOLDER || 'hirelens',
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    // "gemini-flash-latest" is Google's alias that always points at the newest Flash model,
    // so the project keeps working when older model versions are retired.
    model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    fallbackModels: toList(process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-latest,gemini-flash-lite-latest'),
  },

  email: {
    provider: (process.env.EMAIL_PROVIDER || 'brevo').toLowerCase(), // brevo | smtp | console
    brevoApiKey: process.env.BREVO_API_KEY,
    fromEmail: process.env.EMAIL_FROM,
    fromName: process.env.EMAIL_FROM_NAME || 'HireLens Recruitment',
    hrInbox: process.env.HR_NOTIFICATION_EMAIL,
    smtp: {
      host: process.env.SMTP_HOST,
      port: toInt(process.env.SMTP_PORT, 587),
      secure: toBool(process.env.SMTP_SECURE, false),
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  },

  waha: {
    enabled: toBool(process.env.WAHA_ENABLED, true),
    url: trimSlash(process.env.WAHA_URL),
    apiKey: process.env.WAHA_API_KEY,
    session: process.env.WAHA_SESSION || 'default',
    webhookToken: process.env.WAHA_WEBHOOK_TOKEN,
    autoReply: toBool(process.env.WAHA_CHATBOT_AUTOREPLY, true),
    defaultCountryCode: (process.env.DEFAULT_COUNTRY_CODE || '92').replace(/\D/g, ''),
  },

  n8n: {
    webhookUrl: process.env.N8N_WEBHOOK_URL,
    webhookSecret: process.env.N8N_WEBHOOK_SECRET || '',
    inboundApiKey: process.env.N8N_API_KEY,
  },

  edgeSecret: process.env.EDGE_SECRET,

  upload: {
    maxResumeMb: toInt(process.env.MAX_RESUME_MB, 5),
    maxImageMb: toInt(process.env.MAX_IMAGE_MB, 3),
  },

  ai: {
    concurrency: toInt(process.env.AI_CONCURRENCY, 2),
  },
};

env.publicAppUrl = env.frontendUrls[0] || 'http://localhost:5173';

env.features = {
  cloudinary: Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret),
  gemini: Boolean(env.gemini.apiKey),
  email:
    env.email.provider === 'brevo'
      ? Boolean(env.email.brevoApiKey && env.email.fromEmail)
      : env.email.provider === 'smtp'
        ? Boolean(env.email.smtp.host && env.email.smtp.user && env.email.smtp.pass && env.email.fromEmail)
        : false,
  waha: Boolean(env.waha.enabled && env.waha.url),
  wahaWebhook: Boolean(env.waha.webhookToken),
  n8nOutbound: Boolean(env.n8n.webhookUrl),
  n8nInbound: Boolean(env.n8n.inboundApiKey),
};

/** Throws on missing required settings, warns about optional integrations. */
function validateEnv(logger = console) {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.jwt.secret) missing.push('JWT_SECRET');
  if (env.isProd && !env.features.cloudinary) {
    missing.push('CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET');
  }
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
  }
  if (env.jwt.secret.length < 32) logger.warn('[env] JWT_SECRET should be at least 32 random characters.');
  if (env.isProd && env.frontendUrls.length === 0) logger.warn('[env] FRONTEND_URL is empty - browsers will be blocked by CORS.');
  if (!env.features.gemini) logger.warn('[env] GEMINI_API_KEY not set - using the built-in keyword scorer instead of AI.');
  if (!env.features.email) logger.warn('[env] Email provider not configured - emails are printed to the console only.');
  if (!env.features.waha) logger.warn('[env] WAHA_URL not set - WhatsApp notifications are disabled.');
  if (!env.features.n8nOutbound) logger.warn('[env] N8N_WEBHOOK_URL not set - n8n automation events are disabled.');
}

module.exports = { env, validateEnv };
