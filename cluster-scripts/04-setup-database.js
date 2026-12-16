// A6 - create the sharded UniversityDB.students collection, with database-level
// constraints, and insert the 1,000 test students.
// Run:  mongosh --host localhost --port 27017 --file cluster-scripts\04-setup-database.js
// Safe to run again: nothing is duplicated.
//
// Constraints enforced by MongoDB itself (not only by the API):
//   1. $jsonSchema validator (validationLevel "strict", validationAction "error"):
//        required fields, BSON types, semester 1-8, cgpa 0-4, email pattern,
//        non-empty name/department, and no extra fields.
//   2. Unique index { studentId: 1 }   -> no two students can share a studentId.
//   3. Hashed index { studentId: "hashed" } -> the shard key.
// The same schema is in backend/src/db/studentSchema.js.

if (db.hello().msg !== 'isdbgrid') {
  print('ERROR: connect to mongos on port 27017, not to a shard.');
  quit(1);
}

// Prints one short line per step instead of the full server reply
function step(label, res) {
  const ok = res && (res.ok === 1 || typeof res === 'string');
  print(`${ok ? 'OK  ' : '??  '} ${label}${typeof res === 'string' ? '  (' + res + ')' : ''}`);
}

const DB_NAME = 'UniversityDB';
const COLL = 'students';

const studentSchema = {
  bsonType: 'object',
  title: 'Student',
  required: ['studentId', 'name', 'department', 'semester', 'email', 'cgpa'],
  additionalProperties: false,
  properties: {
    _id: { bsonType: 'objectId' },
    studentId: {
      bsonType: ['int', 'long'],
      minimum: 1,
      description: 'studentId must be a positive integer and is required'
    },
    name: {
      bsonType: 'string',
      minLength: 1,
      maxLength: 100,
      pattern: '\\S',
      description: 'name must be a non-empty string and is required'
    },
    department: {
      bsonType: 'string',
      minLength: 1,
      maxLength: 50,
      pattern: '\\S',
      description: 'department must be a non-empty string and is required'
    },
    semester: {
      bsonType: 'int',
      minimum: 1,
      maximum: 8,
      description: 'semester must be an integer from 1 to 8 and is required'
    },
    email: {
      bsonType: 'string',
      maxLength: 254,
      pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
      description: 'email must be a valid email address and is required'
    },
    cgpa: {
      bsonType: ['double', 'int'],
      minimum: 0,
      maximum: 4,
      description: 'cgpa must be a number from 0.00 to 4.00 and is required'
    }
  }
};

// 1. Enable sharding for the database
step('sh.enableSharding("UniversityDB")', sh.enableSharding(DB_NAME));
const udb = db.getSiblingDB(DB_NAME);

// 2. Create the collection with the validator, or apply it if the collection exists
const exists = udb.getCollectionNames().includes(COLL);
if (!exists) {
  step('createCollection students with $jsonSchema validator', udb.createCollection(COLL, {
    validator: { $jsonSchema: studentSchema },
    validationLevel: 'strict',
    validationAction: 'error'
  }));
} else {
  step('collMod students: apply $jsonSchema validator', udb.runCommand({
    collMod: COLL,
    validator: { $jsonSchema: studentSchema },
    validationLevel: 'strict',
    validationAction: 'error'
  }));
}

// 3. Shard key index and sharding
step('createIndex { studentId: "hashed" }', udb[COLL].createIndex({ studentId: 'hashed' }));
step('sh.shardCollection("UniversityDB.students", { studentId: "hashed" })', sh.shardCollection(`${DB_NAME}.${COLL}`, { studentId: 'hashed' }));

// 4. Uniqueness of studentId. A hashed index cannot be unique, but a normal
//    ascending index on the shard key field can, because the shard key field
//    is the prefix of the unique index.
step('createIndex { studentId: 1 } unique', udb[COLL].createIndex({ studentId: 1 }, { unique: true, name: 'studentId_unique' }));

// 5. Helper index for the "filter by department, sort by studentId" list query
step('createIndex { department: 1, studentId: 1 }', udb[COLL].createIndex({ department: 1, studentId: 1 }, { name: 'department_studentId' }));

// 6. Insert 1,000 students only if the collection is empty (no duplicates)
if (udb[COLL].countDocuments() === 0) {
  const docs = [];
  for (let i = 1; i <= 1000; i++) {
    docs.push({
      studentId: i,
      name: 'Student ' + i,
      department: i % 2 === 0 ? 'CS' : 'SE',
      semester: (i % 8) + 1,
      email: 'student' + i + '@example.edu',
      cgpa: Double(Number((2 + Math.random() * 2).toFixed(2)))
    });
  }
  const r = udb[COLL].insertMany(docs);
  print(`Inserted ${Object.keys(r.insertedIds).length} students`);
} else {
  print(`Collection already has ${udb[COLL].countDocuments()} documents - nothing inserted`);
}

// 7. Show the result
print('\nIndexes:');
udb[COLL].getIndexes().forEach(ix => print(`  ${ix.name}  ${JSON.stringify(ix.key)}${ix.unique ? '  UNIQUE' : ''}`));

const bad = udb[COLL].countDocuments({ $nor: [{ $jsonSchema: studentSchema }] });
print(`\nDocuments that break the schema: ${bad}`);

print('\nShard distribution:');
print(udb[COLL].getShardDistribution());
