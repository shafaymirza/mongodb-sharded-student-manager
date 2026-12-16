// Application-level validation. It runs before anything reaches MongoDB and
// returns every problem at once, so the user can fix all fields together.
// The database has the same rules as a second line of defence (studentSchema.js).

const MAX_INT32 = 2147483647;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EDITABLE = ['name', 'department', 'semester', 'email', 'cgpa'];
const ALL_FIELDS = ['studentId', ...EDITABLE];

function isPositiveInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_INT32;
}

function isNonEmptyString(v, max) {
  return typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
}

// Checks one field. Returns an error message or null.
const rules = {
  studentId: v => (isPositiveInt(v) ? null : 'studentId must be a positive integer'),
  name: v => (isNonEmptyString(v, 100) ? null : 'name is required (1-100 characters)'),
  department: v => (isNonEmptyString(v, 50) ? null : 'department is required (1-50 characters)'),
  semester: v => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 8 ? null : 'semester must be an integer from 1 to 8'),
  email: v => (typeof v === 'string' && v.trim().length <= 254 && EMAIL_RE.test(v.trim()) ? null : 'email must be a valid email address'),
  cgpa: v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 4 ? null : 'cgpa must be a number from 0.00 to 4.00')
};

// Trims strings, lower-cases the email and rounds cgpa to 2 decimals.
function clean(field, value) {
  if (field === 'name' || field === 'department') return value.trim();
  if (field === 'email') return value.trim().toLowerCase();
  if (field === 'cgpa') return Math.round(value * 100) / 100;
  return value;
}

function unknownFields(body, allowed) {
  return Object.keys(body).filter(k => !allowed.includes(k)).map(k => `unknown field "${k}"`);
}

function isPlainObject(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

// POST: every field is required
function validateCreate(body) {
  if (!isPlainObject(body)) return { errors: ['request body must be a JSON object'] };
  const errors = unknownFields(body, ALL_FIELDS);
  const value = {};
  for (const field of ALL_FIELDS) {
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      errors.push(`${field} is required`);
      continue;
    }
    const msg = rules[field](body[field]);
    if (msg) errors.push(msg);
    else value[field] = clean(field, body[field]);
  }
  return errors.length ? { errors } : { value };
}

// PUT: only the fields that are sent are checked; studentId cannot be changed
// (it is the identifier and the shard key).
function validateUpdate(body, studentId) {
  if (!isPlainObject(body)) return { errors: ['request body must be a JSON object'] };
  const errors = unknownFields(body, ALL_FIELDS);
  if (body.studentId !== undefined && body.studentId !== studentId) {
    errors.push('studentId cannot be changed');
  }
  const value = {};
  for (const field of EDITABLE) {
    if (body[field] === undefined) continue;
    const msg = rules[field](body[field]);
    if (msg) errors.push(msg);
    else value[field] = clean(field, body[field]);
  }
  if (!errors.length && Object.keys(value).length === 0) {
    errors.push(`send at least one of: ${EDITABLE.join(', ')}`);
  }
  return errors.length ? { errors } : { value };
}

// studentId from the URL, e.g. /api/students/1001
function parseStudentId(param) {
  if (!/^\d+$/.test(param)) return null;
  const n = Number(param);
  return isPositiveInt(n) ? n : null;
}

module.exports = { validateCreate, validateUpdate, parseStudentId, EDITABLE };
