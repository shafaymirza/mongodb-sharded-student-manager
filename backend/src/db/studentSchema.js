// MongoDB $jsonSchema validator for UniversityDB.students.
// The same rules are in cluster-scripts/04-setup-database.js (applied with mongosh).
// They are enforced by the database, so even a direct insert from mongosh or
// Compass that breaks them is rejected with "Document failed validation".

module.exports = {
  bsonType: 'object',
  title: 'Student',
  required: ['studentId', 'name', 'department', 'semester', 'email', 'cgpa'],
  additionalProperties: false,
  properties: {
    _id: { bsonType: 'objectId' },
    studentId: { bsonType: ['int', 'long'], minimum: 1, description: 'studentId must be a positive integer and is required' },
    name: { bsonType: 'string', minLength: 1, maxLength: 100, pattern: '\\S', description: 'name must be a non-empty string and is required' },
    department: { bsonType: 'string', minLength: 1, maxLength: 50, pattern: '\\S', description: 'department must be a non-empty string and is required' },
    semester: { bsonType: 'int', minimum: 1, maximum: 8, description: 'semester must be an integer from 1 to 8 and is required' },
    email: { bsonType: 'string', maxLength: 254, pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', description: 'email must be a valid email address and is required' },
    cgpa: { bsonType: ['double', 'int'], minimum: 0, maximum: 4, description: 'cgpa must be a number from 0.00 to 4.00 and is required' }
  }
};
