/** Tiny timestamped logger (Railway/Render show stdout/stderr in their Logs tab). */
const stamp = () => new Date().toISOString();
const silent = process.env.LOG_LEVEL === 'silent';

const logger = {
  info: (...args) => !silent && console.log(`[${stamp()}] INFO `, ...args),
  warn: (...args) => !silent && console.warn(`[${stamp()}] WARN `, ...args),
  error: (...args) => console.error(`[${stamp()}] ERROR`, ...args),
};

module.exports = logger;
