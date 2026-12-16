// Automated API test run for Part D1. Needs the backend running on port 5000.
//   node api-samples/run-api-tests.js
// Uses studentId 1001 and removes it again at the end.

const BASE = process.env.API_URL || 'http://localhost:5000/api';
let pass = 0, fail = 0;

async function call(method, path, body, raw) {
  const res = await fetch(BASE + path, {
    method,
    headers: body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch (e) { /* no body */ }
  return { status: res.status, json };
}

function check(name, cond, res) {
  if (cond) { pass++; console.log(`PASS  ${name}  -> ${res.status}`); }
  else { fail++; console.log(`FAIL  ${name}  -> ${res.status} ${JSON.stringify(res.json)}`); }
}

(async () => {
  const ali = { studentId: 1001, name: 'Ali Khan', department: 'CS', semester: 5, email: 'ali@example.edu', cgpa: 3.45 };
  await call('DELETE', '/students/1001'); // start clean

  let r = await call('GET', '/health');
  check('GET /health reports MongoDB reachable through mongos', r.status === 200 && r.json.mongodb === 'reachable' && r.json.connectedTo === 'mongos', r);

  r = await call('GET', '/students?page=1&limit=3');
  check('GET list with page and limit', r.status === 200 && r.json.data.length === 3 && r.json.total >= 1000, r);

  r = await call('POST', '/students', ali);
  check('1. create a valid student (201)', r.status === 201 && r.json.data.studentId === 1001, r);

  r = await call('POST', '/students', ali);
  check('2. duplicate studentId rejected (409)', r.status === 409, r);

  r = await call('GET', '/students?name=student%2012&department=CS');
  check('3. search by name + department filter', r.status === 200 && r.json.data.length > 0 && r.json.data.every(s => s.department === 'CS' && /student 12/i.test(s.name)), r);

  r = await call('GET', '/students/1001');
  check('4. get by studentId (200)', r.status === 200 && r.json.data.name === 'Ali Khan', r);

  r = await call('PUT', '/students/1001', { department: 'AI', cgpa: 3.8 });
  const r2 = await call('GET', '/students/1001');
  check('5. update department and cgpa, persisted', r.status === 200 && r2.json.data.department === 'AI' && r2.json.data.cgpa === 3.8, r);

  r = await call('POST', '/students', { ...ali, studentId: 1002, semester: 10, cgpa: 5.2 });
  check('6. invalid semester and cgpa rejected (400, 2 messages)', r.status === 400 && r.json.details.length === 2, r);

  r = await call('POST', '/students', { studentId: 1003 });
  check('   missing required fields (400)', r.status === 400 && r.json.details.length === 5, r);

  r = await call('POST', '/students', undefined, '{"studentId": 1004, "name": ');
  check('   malformed JSON (400)', r.status === 400 && /Malformed/.test(r.json.error), r);

  r = await call('POST', '/students', { ...ali, studentId: '1005' });
  check('   studentId sent as text (400)', r.status === 400, r);

  r = await call('POST', '/students', { ...ali, studentId: 1006, role: 'admin' });
  check('   unknown field rejected (400)', r.status === 400, r);

  r = await call('PUT', '/students/1001', { studentId: 2000 });
  check('   changing studentId is refused (400)', r.status === 400, r);

  r = await call('PUT', '/students/99999', { cgpa: 3 });
  check('   PUT on missing student (404)', r.status === 404, r);

  r = await call('GET', '/students/abc');
  check('   non-numeric id (400)', r.status === 400, r);

  r = await call('DELETE', '/students/1001');
  check('7. delete student (200)', r.status === 200, r);

  r = await call('GET', '/students/1001');
  check('   deleted student is gone (404)', r.status === 404, r);

  r = await call('GET', '/students/99999');
  check('8. non-existent student (404)', r.status === 404, r);

  r = await call('GET', '/students/stats/distribution');
  check('   shard distribution from $collStats', r.status === 200 && r.json.shards.length === 2, r);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})().catch(err => { console.error('Could not reach the API:', err.message); process.exitCode = 1; });
