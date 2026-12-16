// A3 - initiate the config server replica set.
// Run:  mongosh --host localhost --port 27019 --file cluster-scripts\01-init-config.js
// Safe to run again: rs.initiate() is only called when the set is not initiated yet.

function alreadyInitiated() {
  try { rs.status(); return true; } catch (e) { return false; }
}

if (alreadyInitiated()) {
  print('cfgRS is already initiated - skipping rs.initiate()');
} else {
  printjson(rs.initiate({
    _id: 'cfgRS',
    configsvr: true,
    members: [
      { _id: 0, host: 'localhost:27019' },
      { _id: 1, host: 'localhost:27020' },
      { _id: 2, host: 'localhost:27021' }
    ]
  }));
}

// Wait until a PRIMARY has been elected
for (let i = 0; i < 60; i++) {
  if (rs.status().members.some(m => m.stateStr === 'PRIMARY')) break;
  sleep(1000);
}

print('\ncfgRS members:');
rs.status().members.forEach(m => print(`  ${m.name}  health=${m.health}  ${m.stateStr}`));
