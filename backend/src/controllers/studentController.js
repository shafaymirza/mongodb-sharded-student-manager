// Async CRUD handlers for /api/students. Every database call goes through mongos.
// Errors are passed to next(err) and turned into safe JSON by errorHandler.js.

const { Double } = require('mongodb');
const { getCollection } = require('../db/connection');
const { validateCreate, validateUpdate, parseStudentId } = require('../validation');

const PROJECTION = { _id: 0, studentId: 1, name: 1, department: 1, semester: 1, email: 1, cgpa: 1 };

// cgpa is always stored as a BSON double (so 4 is saved as 4.0, not as an int)
function toDb(fields) {
  const doc = { ...fields };
  if (doc.cgpa !== undefined) doc.cgpa = new Double(doc.cgpa);
  return doc;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function badId(res, raw) {
  return res.status(400).json({ error: `Invalid studentId "${raw}". It must be a positive integer.` });
}

// GET /api/students?name=&department=&page=1&limit=10
async function listStudents(req, res, next) {
  try {
    const { name, department } = req.query;
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);

    const errors = [];
    if (!Number.isInteger(page) || page < 1) errors.push('page must be a positive integer');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) errors.push('limit must be an integer from 1 to 100');
    if (errors.length) return res.status(400).json({ error: 'Invalid query parameters', details: errors });

    const filter = {};
    if (typeof name === 'string' && name.trim()) {
      filter.name = { $regex: escapeRegex(name.trim()), $options: 'i' };
    }
    if (typeof department === 'string' && department.trim()) {
      filter.department = department.trim();
    }

    const students = getCollection();
    const [total, data] = await Promise.all([
      students.countDocuments(filter),
      students.find(filter, { projection: PROJECTION })
        .sort({ studentId: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray()
    ]);

    res.json({ page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), data });
  } catch (err) {
    next(err);
  }
}

// GET /api/students/:studentId
async function getStudent(req, res, next) {
  try {
    const studentId = parseStudentId(req.params.studentId);
    if (studentId === null) return badId(res, req.params.studentId);

    const student = await getCollection().findOne({ studentId }, { projection: PROJECTION });
    if (!student) return res.status(404).json({ error: `Student ${studentId} not found` });
    res.json({ data: student });
  } catch (err) {
    next(err);
  }
}

// POST /api/students
async function createStudent(req, res, next) {
  try {
    const { value, errors } = validateCreate(req.body);
    if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

    const students = getCollection();
    // Friendly check first; the unique index still guarantees it (code 11000 -> 409)
    if (await students.findOne({ studentId: value.studentId }, { projection: { _id: 1 } })) {
      return res.status(409).json({ error: `A student with studentId ${value.studentId} already exists` });
    }

    await students.insertOne(toDb(value));
    res.status(201).json({ message: 'Student created', data: value });
  } catch (err) {
    next(err);
  }
}

// PUT /api/students/:studentId
async function updateStudent(req, res, next) {
  try {
    const studentId = parseStudentId(req.params.studentId);
    if (studentId === null) return badId(res, req.params.studentId);

    const { value, errors } = validateUpdate(req.body, studentId);
    if (errors) return res.status(400).json({ error: 'Validation failed', details: errors });

    // The filter contains the shard key, so mongos sends this update to one shard only
    const updated = await getCollection().findOneAndUpdate(
      { studentId },
      { $set: toDb(value) },
      { returnDocument: 'after', projection: PROJECTION }
    );
    if (!updated) return res.status(404).json({ error: `Student ${studentId} not found` });
    res.json({ message: 'Student updated', data: updated });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/students/:studentId
async function deleteStudent(req, res, next) {
  try {
    const studentId = parseStudentId(req.params.studentId);
    if (studentId === null) return badId(res, req.params.studentId);

    const result = await getCollection().deleteOne({ studentId });
    if (result.deletedCount === 0) return res.status(404).json({ error: `Student ${studentId} not found` });
    res.json({ message: `Student ${studentId} deleted` });
  } catch (err) {
    next(err);
  }
}

// GET /api/students/stats/distribution  -> documents per shard (from $collStats)
async function shardDistribution(req, res, next) {
  try {
    const stats = await getCollection().aggregate([{ $collStats: { count: {} } }]).toArray();
    const shards = stats.map(s => ({ shard: s.shard || 'not sharded', count: s.count }));
    shards.sort((a, b) => a.shard.localeCompare(b.shard));
    res.json({ total: shards.reduce((n, s) => n + s.count, 0), shards });
  } catch (err) {
    next(err);
  }
}

module.exports = { listStudents, getStudent, createStudent, updateStudent, deleteStudent, shardDistribution };
