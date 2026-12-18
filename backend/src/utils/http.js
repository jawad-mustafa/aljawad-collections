class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const badRequest = (msg, details) => new ApiError(400, msg, details);
const notFound = (msg = 'Not found') => new ApiError(404, msg);

/**
 * Checks required fields and simple rules. Returns a cleaned object or throws 400 with per-field errors.
 * rules: { field: { required, min, max, pattern, msg, type: 'int'|'string'|'bool', oneOf } }
 */
function validate(body, rules) {
  const out = {};
  const errors = [];
  for (const [field, r] of Object.entries(rules)) {
    let v = body?.[field];
    if (typeof v === 'string') v = v.trim();
    const empty = v === undefined || v === null || v === '';
    if (empty) {
      if (r.required) errors.push({ field, message: r.msg || `${r.label || field} is required` });
      continue;
    }
    if (r.type === 'int') {
      v = Number(v);
      if (!Number.isInteger(v)) { errors.push({ field, message: `${r.label || field} must be a whole number` }); continue; }
      if (r.min !== undefined && v < r.min) { errors.push({ field, message: `${r.label || field} must be at least ${r.min}` }); continue; }
      if (r.max !== undefined && v > r.max) { errors.push({ field, message: `${r.label || field} must be at most ${r.max}` }); continue; }
    } else if (r.type === 'bool') {
      v = v === true || v === 'true' || v === 1 || v === '1';
    } else {
      v = String(v);
      if (r.min !== undefined && v.length < r.min) { errors.push({ field, message: r.msg || `${r.label || field} must be at least ${r.min} characters` }); continue; }
      if (r.max !== undefined && v.length > r.max) { errors.push({ field, message: `${r.label || field} must be at most ${r.max} characters` }); continue; }
      if (r.pattern && !r.pattern.test(v)) { errors.push({ field, message: r.msg || `${r.label || field} is not valid` }); continue; }
    }
    if (r.oneOf && !r.oneOf.includes(v)) { errors.push({ field, message: `${r.label || field} must be one of: ${r.oneOf.join(', ')}` }); continue; }
    out[field] = v;
  }
  if (errors.length) throw badRequest(errors[0].message, errors);
  return out;
}

const PHONE_PK = /^(\+92|0)3\d{2}-?\d{7}$/;

module.exports = { ApiError, badRequest, notFound, validate, PHONE_PK };
