// Shows that MongoDB itself rejects bad data, even when the API is bypassed.
// Run:  mongosh --host localhost --port 27017 --file cluster-scripts\constraint-tests.js
// Nothing is left behind: the one valid test document is deleted at the end.

const students = db.getSiblingDB('UniversityDB').students;

function attempt(label, fn) {
  try {
    fn();
    print(`ACCEPTED  ${label}`);
  } catch (e) {
    const reason = e.code === 11000 ? 'duplicate key (unique index)'
      : e.code === 121 ? 'Document failed validation ($jsonSchema)'
      : e.message;
    print(`REJECTED  ${label}\n          -> code ${e.code}: ${reason}`);
  }
}

const good = { studentId: 900001, name: 'Constraint Test', department: 'CS', semester: 3, email: 'ct@example.edu', cgpa: 3.5 };

print('--- Valid document ---');
attempt('valid student 900001', () => students.insertOne({ ...good }));

print('\n--- Invalid documents (each should be REJECTED) ---');
attempt('duplicate studentId 900001',      () => students.insertOne({ ...good }));
attempt('semester = 10',                  () => students.insertOne({ ...good, studentId: 900002, semester: 10 }));
attempt('cgpa = 5.2',                     () => students.insertOne({ ...good, studentId: 900003, cgpa: 5.2 }));
attempt('negative studentId',             () => students.insertOne({ ...good, studentId: -5 }));
attempt('email without @',                () => students.insertOne({ ...good, studentId: 900004, email: 'not-an-email' }));
attempt('empty name',                     () => students.insertOne({ ...good, studentId: 900005, name: '   ' }));
attempt('missing department',             () => { const d = { ...good, studentId: 900006 }; delete d.department; students.insertOne(d); });
attempt('semester as text "5"',           () => students.insertOne({ ...good, studentId: 900007, semester: '5' }));
attempt('extra field "password"',         () => students.insertOne({ ...good, studentId: 900008, password: 'x' }));
attempt('update cgpa of 900001 to 9',     () => students.updateOne({ studentId: 900001 }, { $set: { cgpa: 9 } }));

print('\n--- Clean up ---');
printjson(students.deleteOne({ studentId: 900001 }));
