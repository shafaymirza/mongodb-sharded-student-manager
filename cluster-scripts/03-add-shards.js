// A5 - register both shards with the cluster (run through mongos).
// Run:  mongosh --host localhost --port 27017 --file cluster-scripts\03-add-shards.js
// Safe to run again: shards that are already registered are skipped.

if (db.hello().msg !== 'isdbgrid') {
  print('ERROR: this is not mongos. Is the MongoDB Windows service still using port 27017?');
  quit(1);
}

const existing = db.getSiblingDB('config').shards.find().toArray().map(s => s._id);

for (const s of ['shard1RS/localhost:27018', 'shard2RS/localhost:27022']) {
  const name = s.split('/')[0];
  if (existing.includes(name)) {
    print(`${name} is already registered - skipping`);
  } else {
    printjson(sh.addShard(s));
  }
}

print('\nRegistered shards:');
db.getSiblingDB('config').shards.find().forEach(s => print(`  ${s._id}  ${s.host}`));
