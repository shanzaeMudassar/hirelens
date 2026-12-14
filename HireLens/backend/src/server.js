const { env, validateEnv } = require('./config/env');
const logger = require('./utils/logger');

try {
  validateEnv(logger);
} catch (err) {
  logger.error(err.message);
  process.exit(1);
}

const mongoose = require('mongoose');
const app = require('./app');
const { connectDB } = require('./config/db');
const { resumePendingAnalyses, whenIdle } = require('./services/analysis.service');

async function start() {
  await connectDB(env.mongoUri);

  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`${env.appName} API listening on port ${env.port} (${env.nodeEnv})`);
    logger.info(`Integrations: ${Object.entries(env.features).map(([k, v]) => `${k}=${v ? 'on' : 'off'}`).join(', ')}`);
  });

  resumePendingAnalyses().catch((err) => logger.warn(`Could not resume analyses: ${err.message}`));

  const shutdown = async (signal) => {
    logger.info(`${signal} received - shutting down gracefully`);
    server.close();
    await Promise.race([whenIdle(), new Promise((r) => setTimeout(r, 8000))]);
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => logger.error('Unhandled promise rejection:', reason));

start().catch((err) => {
  logger.error('Failed to start server:', err.message);
  process.exit(1);
});
