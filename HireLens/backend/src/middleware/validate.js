const { AppError } = require('../utils/helpers');

/**
 * Validates req.body or req.query with a zod schema.
 * - body:  the parsed (cleaned) value replaces req.body
 * - query: Express 5 makes req.query read-only, so the parsed value is put on req.validatedQuery
 */
const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.') || source, message: i.message }));
      return next(new AppError(`Validation failed: ${details[0].field} - ${details[0].message}`, 400, details));
    }
    if (source === 'query') req.validatedQuery = result.data;
    else req[source] = result.data;
    return next();
  };

/** Removes keys that start with "$" or contain "." (MongoDB operator injection). */
function stripDangerousKeys(req, _res, next) {
  const clean = (value, depth = 0) => {
    if (depth > 10 || !value || typeof value !== 'object') return;
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) delete value[key];
      else clean(value[key], depth + 1);
    }
  };
  clean(req.body);
  next();
}

module.exports = { validate, stripDangerousKeys };
