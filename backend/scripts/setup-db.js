// Creates the students collection with the same constraints on ANY MongoDB
// deployment given in MONGODB_URI (used for the online MongoDB Atlas database
// behind the Netlify site). The local sharded cluster is set up with
// cluster-scripts/04-setup-database.js instead.
//
//   set MONGODB_URI in backend/.env, then:  npm run setup-db

require('dotenv').config();
const { isDeepStrictEqual } = require('util');
const { Double } = require('mongodb');
const { client, connect, dbName, collectionName } = require('../src/db/connection');
const studentSchema = require('../src/db/studentSchema');

async function main() {
  await connect();
  const db = client.db(dbName);
  const hello = await db.admin().command({ hello: 1 });
  console.log(`Connected to ${hello.msg === 'isdbgrid' ? 'mongos' : 'a replica set / standalone server'}`);

  const [existing] = await db.listCollections({ name: collectionName }).toArray();
  const options = { validator: { $jsonSchema: studentSchema }, validationLevel: 'strict', validationAction: 'error' };
  const current = existing && existing.options;
  const upToDate = current &&
    isDeepStrictEqual(current.validator, options.validator) &&
    current.validationLevel === 'strict' && current.validationAction === 'error';
  // collMod needs admin rights that the online database user does not have,
  // so it only runs when the rules really have to change.
  if (!existing) await db.createCollection(collectionName, options);
  else if (!upToDate) await db.command({ collMod: collectionName, ...options });
  console.log(upToDate ? 'Schema validator already in place' : 'Schema validator applied');

  const students = db.collection(collectionName);

  if (hello.msg === 'isdbgrid') {
    try {
      await students.createIndex({ studentId: 'hashed' });
      await db.admin().command({ shardCollection: `${dbName}.${collectionName}`, key: { studentId: 'hashed' } });
      console.log('Collection sharded on { studentId: "hashed" }');
    } catch (err) {
      console.log(`Sharding skipped: ${err.message}`);
    }
  }

  await students.createIndex({ studentId: 1 }, { unique: true, name: 'studentId_unique' });
  await students.createIndex({ department: 1, studentId: 1 }, { name: 'department_studentId' });
  console.log('Indexes created');

  if ((await students.countDocuments()) === 0) {
    const docs = [];
    for (let i = 1; i <= 1000; i++) {
      docs.push({
        studentId: i,
        name: 'Student ' + i,
        department: i % 2 === 0 ? 'CS' : 'SE',
        semester: (i % 8) + 1,
        email: 'student' + i + '@example.edu',
        cgpa: new Double(Number((2 + Math.random() * 2).toFixed(2)))
      });
    }
    await students.insertMany(docs);
    console.log('Inserted 1000 students');
  } else {
    console.log(`Collection already has ${await students.countDocuments()} documents - nothing inserted`);
  }
}

main()
  .catch(err => { console.error(`Setup failed: ${err.message}`); process.exitCode = 1; })
  .finally(() => client.close());
