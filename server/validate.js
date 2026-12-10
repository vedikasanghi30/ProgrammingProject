// "needs" = required field, "can" = optional field.
// Field spec: { name, label, type: 'string'|'integer'|'date', required, min, max, ref }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function isBlank(v) {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

// Returns { errors: {field: message}, values: {field: cleanValue} }.
function validate(fields, body) {
  const errors = {};
  const values = {};
  const input = body && typeof body === 'object' ? body : {};

  for (const f of fields) {
    const raw = input[f.name];

    if (isBlank(raw)) {
      if (f.required) errors[f.name] = `${f.label} is required`;
      else values[f.name] = null;
      continue;
    }

    if (f.type === 'string') {
      if (typeof raw !== 'string') { errors[f.name] = `${f.label} must be text`; continue; }
      const s = raw.trim();
      if (f.max && s.length > f.max) { errors[f.name] = `${f.label} must be at most ${f.max} characters`; continue; }
      values[f.name] = s;
    } else if (f.type === 'integer') {
      const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
      if (typeof n !== 'number' || !Number.isInteger(n)) { errors[f.name] = `${f.label} must be a whole number`; continue; }
      if (f.min !== undefined && n < f.min) { errors[f.name] = `${f.label} must be at least ${f.min}`; continue; }
      if (f.max !== undefined && n > f.max) { errors[f.name] = `${f.label} must be at most ${f.max}`; continue; }
      values[f.name] = n;
    } else if (f.type === 'date') {
      if (typeof raw !== 'string' || !isRealDate(raw)) { errors[f.name] = `${f.label} must be a valid date (YYYY-MM-DD)`; continue; }
      values[f.name] = raw;
    } else {
      throw new Error(`Unknown field type: ${f.type}`);
    }
  }
  return { errors, values };
}

module.exports = { validate, isRealDate };
