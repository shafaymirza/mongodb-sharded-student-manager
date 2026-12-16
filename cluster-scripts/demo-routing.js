// Shows how mongos routes queries, using explain().
// Run:  mongosh --host localhost --port 27017 --file cluster-scripts\demo-routing.js

const s = db.getSiblingDB('UniversityDB').students;

function show(label, cursor) {
  const plan = cursor.explain().queryPlanner.winningPlan;
  print(`${label.padEnd(38)} ${plan.stage.padEnd(13)} -> ${plan.shards.map(x => x.shardName).join(', ')}`);
}

print('Query                                  mongos stage     shards used');
print('-'.repeat(78));
show('find({ studentId: 5 })', s.find({ studentId: 5 }));
show('find({ studentId: 6 })', s.find({ studentId: 6 }));
show("find({ department: 'CS' })", s.find({ department: 'CS' }));
show("find({ name: /Student 12/ })", s.find({ name: /Student 12/ }));

print('\nSINGLE_SHARD = the filter has the shard key, so mongos sends it to ONE shard (targeted).');
print('SHARD_MERGE  = no shard key in the filter, so mongos asks ALL shards and merges (broadcast).');

print('\nWhere do students 1-10 live?');
const chunks = db.getSiblingDB('config').chunks.find({ uuid: db.getSiblingDB('config').collections.findOne({ _id: 'UniversityDB.students' }).uuid }).toArray();
for (let id = 1; id <= 10; id++) {
  const shard = s.find({ studentId: id }).explain().queryPlanner.winningPlan.shards[0].shardName;
  print(`  studentId ${String(id).padStart(2)} -> ${shard}`);
}
print(`\nChunks: ${chunks.length}  (${chunks.map(c => c.shard).join(', ')})`);
