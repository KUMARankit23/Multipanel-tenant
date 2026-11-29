const { isEmail } = require('./http');
const { looksLikeFormula } = require('./csv');

// Validation shared by "create employee", "edit employee" and "bulk import" so the three paths
// cannot drift apart. Returns { value, errors }: `value` holds only the fields that were supplied
// (empty optional fields become null), `errors` is a list of human-readable messages.

const OPTIONAL_TEXT = { department: 100, designation: 100 };
const PHONE_RE = /^\+?[0-9][0-9 ()-]{5,19}$/;
const EMPLOYEE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,49}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

function validDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCFullYear() >= 1950;
}

// mode: 'create' | 'import' (employee_id, full_name, email required) or 'patch' (nothing required, email not editable)
function parseEmployeeFields(input, mode) {
  const value = {};
  const errors = [];
  const src = input || {};
  const requireCore = mode !== 'patch';

  const text = (key, label, max, { required = false, min = 1 } = {}) => {
    const raw = src[key];
    if (isBlank(raw)) {
      if (required && (requireCore || raw !== undefined)) errors.push(`${label} is required`);
      else if (raw !== undefined) value[key] = null; // explicit blank clears an optional field
      return;
    }
    if (typeof raw !== 'string') { errors.push(`${label} must be text`); return; }
    const s = raw.trim();
    if (s.length < min || s.length > max) errors.push(`${label} must be ${min}-${max} characters`);
    else if (looksLikeFormula(s)) errors.push(`${label} must not start with = + - @`);
    else value[key] = s;
  };

  // employee_id
  if (isBlank(src.employee_id)) {
    if (requireCore) errors.push('employee_id is required');
    else if (src.employee_id !== undefined) errors.push('employee_id cannot be cleared');
  } else if (typeof src.employee_id !== 'string' || !EMPLOYEE_ID_RE.test(src.employee_id.trim())) {
    errors.push('employee_id may contain letters, numbers and . _ / - only (max 50)');
  } else value.employee_id = src.employee_id.trim();

  text('full_name', 'full_name', 255, { required: true, min: 2 });
  if (mode === 'patch' && 'full_name' in value && value.full_name === null) errors.push('full_name cannot be cleared');

  if (mode !== 'patch') {
    if (!isEmail(typeof src.email === 'string' ? src.email.trim() : src.email)) errors.push('a valid email is required');
    else value.email = src.email.trim().toLowerCase();
  }

  for (const [key, max] of Object.entries(OPTIONAL_TEXT)) text(key, key, max);

  if (isBlank(src.phone)) { if (src.phone !== undefined) value.phone = null; }
  else if (typeof src.phone !== 'string' || !PHONE_RE.test(src.phone.trim())) errors.push('phone is not a valid number');
  else value.phone = src.phone.trim();

  if (isBlank(src.monthly_salary)) { if (src.monthly_salary !== undefined) value.monthly_salary = null; }
  else {
    const n = Number(src.monthly_salary);
    if (!Number.isFinite(n) || n < 0 || n > 100000000) errors.push('monthly_salary must be a number between 0 and 100000000');
    else value.monthly_salary = Math.round(n * 100) / 100;
  }

  if (isBlank(src.date_of_joining)) { if (src.date_of_joining !== undefined) value.date_of_joining = null; }
  else if (typeof src.date_of_joining !== 'string' || !validDate(src.date_of_joining.trim())) {
    errors.push('date_of_joining must be a valid date as YYYY-MM-DD');
  } else value.date_of_joining = src.date_of_joining.trim();

  return { value, errors };
}

module.exports = { parseEmployeeFields };
