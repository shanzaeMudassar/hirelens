const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const { env } = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimit');
const { stripDangerousKeys } = require('./middleware/validate');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.set('trust proxy', env.trustProxy); // Railway / Render / Cloudflare sit in front of the app
app.disable('x-powered-by');

/* CORS: only the Vercel frontend (FRONTEND_URL) may call the API from a browser */
const allowedOrigins = new Set(env.frontendUrls);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true); // curl, Postman, n8n, WAHA (server-to-server)
      if (allowedOrigins.has(origin)) return cb(null, true);
      if (env.allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return cb(null, true);
      if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Api-Key'],
    maxAge: 86400,
  }),
);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(stripDangerousKeys);
if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

app.get('/', (_req, res) => {
  res.json({ success: true, name: `${env.appName} API`, status: 'running', health: '/api/health', docs: 'See backend/docs/API.md' });
});

app.use('/api', apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
