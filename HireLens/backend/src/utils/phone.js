const { env } = require('../config/env');

/**
 * Converts any phone format into international digits without "+".
 *   "0300-1234567"     -> "923001234567"   (uses DEFAULT_COUNTRY_CODE, 92 = Pakistan)
 *   "+92 300 1234567"  -> "923001234567"
 *   "0092 300 1234567" -> "923001234567"
 * Returns null when the number is not plausible.
 */
function normalizePhone(input, countryCode = env.waha.defaultCountryCode) {
  if (!input) return null;
  let digits = String(input).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = countryCode + digits.slice(1);
  else if (digits.length <= 10 && countryCode && !digits.startsWith(countryCode)) digits = countryCode + digits;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** WhatsApp chat id used by WAHA, e.g. "923001234567@c.us". */
function toChatId(input) {
  if (!input) return null;
  if (String(input).includes('@')) return String(input);
  const digits = normalizePhone(input);
  return digits ? `${digits}@c.us` : null;
}

module.exports = { normalizePhone, toChatId };
