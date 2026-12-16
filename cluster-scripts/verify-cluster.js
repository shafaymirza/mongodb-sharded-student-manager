// D2 - one script that prints all the evidence the teacher asks for.
// Run:  mongosh --host localhost --port 27017 --file cluster-scripts\verify-cluster.js

function header(t) { print('\n' + '='.repeat(70) + '\n ' + t + '\n' + '='.repeat(70)); }

header('Connected to: ' + (db.hello().msg === 'isdbgrid' ? 'mongos (query router)' : 'NOT mongos'));

header('Config server replica set (cfgRS)');
new Mongo('localhost:27019').getDB('admin').runCommand({ replSetGetStatus: 1 })
  .members.forEach(m => print(`  ${m.name}  ${m.stateStr}`));

header('Shard replica sets');
for (const [rs, host] of [['shard1RS', 'localhost:27018'], ['shard2RS', 'localhost:27022']]) {
  new Mongo(host).getDB('admin').runCommand({ replSetGetStatus: 1 })
    .members.forEach(m => print(`  ${rs}: ${m.name}  ${m.stateStr}`));
}

header('sh.status()');
print(sh.status());

const udb = db.getSiblingDB('UniversityDB');

header('db.students.getShardDistribution()');
print(udb.students.getShardDistribution());

header('Constraints on UniversityDB.students');
const info = udb.getCollectionInfos({ name: 'students' })[0];
print('validationLevel : ' + info.options.validationLevel);
print('validationAction: ' + info.options.validationAction);
print('required fields : ' + info.options.validator.$jsonSchema.required.join(', '));
print('indexes:');
udb.students.getIndexes().forEach(ix => print(`  ${ix.name}  ${JSON.stringify(ix.key)}${ix.unique ? '  UNIQUE' : ''}`));
print('total documents : ' + udb.students.countDocuments());
