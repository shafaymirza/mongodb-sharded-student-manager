// A4 - initiate the two single-member shard replica sets.
// Run:  mongosh --host localhost --port 27018 --file cluster-scripts\02-init-shards.js
// The script connects to each shard itself, so one run initiates both.
// Safe to run again.

const shards = [
  { id: 'shard1RS', host: 'localhost:27018' },
  { id: 'shard2RS', host: 'localhost:27022' }
];

for (const s of shards) {
  // A shard that has just started can be slow to accept connections: retry for ~60 s
  let conn = null;
  for (let attempt = 1; !conn; attempt++) {
    try { conn = new Mongo(s.host); } catch (e) {
      if (attempt >= 6) throw e;
      print(`  ${s.host} not ready yet (${e.message}) - retrying...`);
      sleep(2000);
    }
  }
  const admin = conn.getDB('admin');

  // replSetGetStatus returns ok: 0 (NotYetInitialized) before rs.initiate()
  const initiated = admin.runCommand({ replSetGetStatus: 1 }).ok === 1;

  if (initiated) {
    print(`${s.id} is already initiated - skipping`);
  } else {
    printjson(admin.runCommand({ replSetInitiate: { _id: s.id, members: [{ _id: 0, host: s.host }] } }));
  }

  // Wait until the single member becomes PRIMARY (myState 1)
  for (let i = 0; i < 60; i++) {
    const st = admin.runCommand({ replSetGetStatus: 1 });
    if (st.ok === 1 && st.myState === 1) break;
    sleep(1000);
  }
  const st = admin.runCommand({ replSetGetStatus: 1 });
  st.members.forEach(m => print(`  ${s.id}: ${m.name}  ${m.stateStr}`));
}
