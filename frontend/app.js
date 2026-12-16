// Student Manager frontend. Plain JavaScript, no build step.
// Every value from the API is written with textContent (never innerHTML), so a
// student name can never inject HTML into the page.

(function () {
  'use strict';

  const API = window.API_BASE;
  const FIELDS = ['studentId', 'name', 'department', 'semester', 'email', 'cgpa'];
  const state = { page: 1, limit: 10, totalPages: 1, name: '', department: '', editingId: null, busy: 0, lastSaved: null, formStale: false, sharded: false };

  const $ = id => document.getElementById(id);
  const el = {
    status: $('status'), statusText: $('statusText'), message: $('message'), messageBody: $('messageBody'), messageClose: $('messageClose'),
    cluster: $('cluster'), routerName: $('routerName'), shardWires: $('shardWires'), apiPulse: $('apiPulse'), route: $('route'), docTotal: $('docTotal'), docCaption: $('docCaption'),
    rows: $('studentRows'), total: $('totalCount'), pageInfo: $('pageInfo'), prev: $('prevPage'), next: $('nextPage'),
    filterForm: $('filterForm'), searchName: $('searchName'), filterDept: $('filterDept'), clear: $('clearFilters'),
    formDialog: $('formDialog'), formError: $('formError'), openAdd: $('openAdd'),
    form: $('studentForm'), formTitle: $('formTitle'), saveBtn: $('saveBtn'), cancelEdit: $('cancelEdit'), idHint: $('idHint'),
    lookupForm: $('lookupForm'), lookupId: $('lookupId'),
    shardBars: $('shardBars'), refreshShards: $('refreshShards'),
    detailsDialog: $('detailsDialog'), detailsList: $('detailsList'), detailsEdit: $('detailsEdit'), detailsClose: $('detailsClose'),
    confirmDialog: $('confirmDialog'), confirmText: $('confirmText'), confirmYes: $('confirmYes'), confirmNo: $('confirmNo')
  };

  // ---------- API helper ----------
  class ApiError extends Error {
    constructor(status, message, details) { super(message); this.status = status; this.details = details || []; }
  }

  async function request(method, path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal
      });
    } catch (e) {
      throw new ApiError(0, e.name === 'AbortError' ? 'The request timed out.' : 'Cannot reach the API server. Is the backend running?');
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty or non-JSON body */ }
    if (!res.ok) {
      throw new ApiError(res.status, (data && data.error) || `Request failed (HTTP ${res.status})`, data && data.details);
    }
    return data;
  }

  // Runs an action while showing the loading indicator and disabling every button,
  // so the same form cannot be submitted twice.
  async function busy(task) {
    state.busy++;
    syncBusy();
    try { return await task(); } finally { state.busy--; syncBusy(); }
  }

  let focusBefore = null;
  function syncBusy() {
    const on = state.busy > 0;
    if (on && !focusBefore) focusBefore = document.activeElement;
    document.body.classList.toggle('busy', on);
    document.querySelectorAll('button').forEach(b => {
      if (!('keep' in b.dataset)) b.disabled = on;
    });
    if (on) return;
    updatePager();
    // Disabling a button drops keyboard focus; give it back.
    if (focusBefore && document.activeElement === document.body && focusBefore.isConnected && !focusBefore.disabled) {
      focusBefore.focus({ preventScroll: true });
    }
    focusBefore = null;
  }

  // ---------- Motion helpers ----------
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => calm.matches || document.hidden;
  const wait = ms => new Promise(r => setTimeout(r, still() ? 0 : ms));

  let countRun = 0;
  function countTo(node, to) {
    const run = ++countRun;
    const from = Number(node.textContent.replace(/\D/g, '')) || 0;
    if (still() || from === to) { node.textContent = to.toLocaleString(); return; }
    const start = performance.now();
    (function step(now) {
      if (run !== countRun) return;
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      node.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 4)).toLocaleString();
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }

  function pulse(path, delay) {
    if (still() || !path.animate) return;
    path.animate([{ strokeDashoffset: 23, opacity: 1 }, { strokeDashoffset: -100, opacity: 1 }],
      { duration: 480, delay, easing: 'ease-in-out' });
  }

  // Shows how mongos routed the last query. A filter on studentId (the shard key)
  // goes to one shard; every other query is sent to all shards and merged.
  // demo-routing.js proves the same thing with explain().
  function showRoute(request, oneShard) {
    pulse(el.apiPulse, 0);
    if (!state.sharded) return;
    if (!oneShard) el.shardWires.querySelectorAll('.pulse').forEach(p => pulse(p, 380));
    el.route.textContent = oneShard
      ? `${request}: studentId is the shard key, so mongos sent this to one shard.`
      : `${request}: no shard key in the filter, so mongos asked every shard and merged the results.`;
    el.route.classList.remove('new');
    void el.route.offsetWidth; // restart the CSS animation
    el.route.classList.add('new');
  }

  // ---------- Messages ----------
  let messageTimer = null;
  function showMessage(type, text, details) {
    clearTimeout(messageTimer);
    el.message.className = `toast show ${type}`;
    const strong = document.createElement('strong');
    strong.textContent = text;
    el.messageBody.replaceChildren(strong);
    if (details && details.length) {
      const ul = document.createElement('ul');
      details.forEach(d => { const li = document.createElement('li'); li.textContent = d; ul.append(li); });
      el.messageBody.append(ul);
    }
    if (type === 'success') messageTimer = setTimeout(hideMessage, 5000);
  }
  function hideMessage() { el.message.classList.remove('show'); }

  function showError(err) {
    showMessage('error', err.message, err.details);
  }

  // ---------- Health ----------
  let dbWasDown = false;
  async function checkHealth() {
    try {
      const res = await fetch(API + '/health');
      const data = await res.json();
      if (data.mongodb === 'reachable') {
        state.sharded = data.connectedTo === 'mongos';
        el.route.hidden = !state.sharded;
        el.routerName.textContent = state.sharded ? 'mongos' : 'MongoDB';
        // The online version uses MongoDB Atlas, whose free clusters are not sharded.
        $('routerRole').textContent = state.sharded ? 'router' : 'database';
        $('shardTitle').textContent = state.sharded ? 'Shard distribution' : 'Database connection';
        el.idHint.textContent = state.sharded ? 'Student ID is the shard key and cannot be changed.' : 'Student ID cannot be changed.';
        setStatus('ok', `API online · MongoDB reachable${data.connectedTo ? ' (' + data.connectedTo + ')' : ''}`);
        if (dbWasDown) {
          // The database came back: drop the old "unavailable" error and reload the list.
          dbWasDown = false;
          if (el.message.classList.contains('error')) hideMessage();
          loadStudents();
          loadShards();
        }
      } else {
        dbWasDown = true;
        setStatus('down', 'API online · MongoDB unreachable');
      }
    } catch (e) {
      dbWasDown = true;
      setStatus('down', 'API offline');
    }
  }
  function setStatus(cls, text) {
    el.status.className = `status ${cls}`;
    if (el.statusText.textContent !== text) el.statusText.textContent = text;
    el.cluster.classList.toggle('down', cls === 'down');
    if (cls === 'down') el.route.textContent = 'The database cannot be reached, so no query can be routed. This page reconnects by itself.';
  }

  // ---------- List ----------
  // dir: 1 = next page, -1 = previous page, 0 = no sideways movement
  async function loadStudents(dir = 0, afterWrite = false) {
    const q = new URLSearchParams({ page: state.page, limit: state.limit });
    if (state.name) q.set('name', state.name);
    if (state.department) q.set('department', state.department);
    try {
      const res = await busy(() => request('GET', `/students?${q}`));
      if (state.page > res.totalPages) { // e.g. the last row of the last page was deleted
        state.page = res.totalPages;
        return loadStudents(-1);
      }
      state.totalPages = res.totalPages;
      el.rows.style.setProperty('--from', `${dir * 28}px`);
      el.rows.style.setProperty('--up', dir ? '0px' : '8px');
      renderRows(res.data);
      if (!afterWrite) showRoute('GET /students', false); // keep the routing note of the write itself
      el.total.textContent = `(${res.total.toLocaleString()} found)`;
      el.pageInfo.textContent = `Page ${res.page} of ${res.totalPages}`;
      updatePager();
    } catch (err) {
      renderEmpty('Could not load students.');
      el.total.textContent = '';
      showError(err);
    }
  }

  function updatePager() {
    el.prev.disabled = state.busy > 0 || state.page <= 1;
    el.next.disabled = state.busy > 0 || state.page >= state.totalPages;
  }

  function renderEmpty(text) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7; td.className = 'empty'; td.textContent = text;
    tr.className = 'blank';
    tr.append(td);
    el.rows.replaceChildren(tr);
  }

  function renderSkeleton() {
    for (let r = 0; r < state.limit; r++) {
      const tr = document.createElement('tr');
      tr.className = 'blank skeleton';
      for (let c = 0; c < 7; c++) tr.append(document.createElement('td'));
      el.rows.append(tr);
    }
  }

  function cell(text, cls, label) {
    const td = document.createElement('td');
    if (cls) td.className = cls;
    if (label) td.dataset.label = label; // shown on phones, where each row is a card
    td.textContent = text;
    return td;
  }

  function renderRows(students) {
    if (!students.length) return renderEmpty('No students match your search.');
    const frag = document.createDocumentFragment();
    for (const [i, s] of students.entries()) {
      const tr = document.createElement('tr');
      tr.style.setProperty('--i', i);
      tr.dataset.id = s.studentId;
      if (s.studentId === state.lastSaved) tr.className = 'flash';
      const dept = cell('', '', 'Department');
      const tag = document.createElement('span');
      tag.className = 'tag'; tag.textContent = s.department; dept.append(tag);

      const gpa = cell('', '', 'CGPA');
      const meter = document.createElement('span'); meter.className = 'gpa';
      const bar = document.createElement('i'); bar.setAttribute('aria-hidden', 'true');
      bar.style.setProperty('--w', `${Math.min(100, Number(s.cgpa) / 4 * 100)}%`);
      meter.append(Number(s.cgpa).toFixed(2), bar); gpa.append(meter);

      const name = cell(s.name, 'name', 'Name'); name.title = s.name;
      const email = cell(s.email, '', 'Email'); email.title = s.email;
      const actions = cell('', 'acts');
      actions.append(
        actionButton('View', `View student ${s.studentId}`, () => viewStudent(s.studentId)),
        actionButton('Edit', `Edit student ${s.studentId}`, () => startEdit(s.studentId)),
        actionButton('Delete', `Delete student ${s.studentId}`, () => confirmDelete(s), 'del')
      );
      tr.append(cell(s.studentId, 'id', 'ID'), name, dept, cell(s.semester, '', 'Semester'), email, gpa, actions);
      frag.append(tr);
    }
    state.lastSaved = null;
    el.rows.replaceChildren(frag);
  }

  function actionButton(text, label, onClick, extra) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn link' + (extra ? ' ' + extra : '');
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.disabled = state.busy > 0;
    b.addEventListener('click', onClick);
    return b;
  }

  // ---------- Read one ----------
  async function viewStudent(id) {
    try {
      const { data } = await busy(() => request('GET', `/students/${encodeURIComponent(id)}`));
      const labels = { studentId: 'Student ID', name: 'Name', department: 'Department', semester: 'Semester', email: 'Email', cgpa: 'CGPA' };
      el.detailsList.replaceChildren();
      for (const f of FIELDS) {
        const dt = document.createElement('dt'); dt.textContent = labels[f];
        const dd = document.createElement('dd'); dd.textContent = f === 'cgpa' ? Number(data[f]).toFixed(2) : data[f];
        el.detailsList.append(dt, dd);
      }
      el.detailsEdit.onclick = () => { el.detailsDialog.close(); startEdit(data.studentId); };
      el.detailsDialog.showModal();
      showRoute(`GET /students/${data.studentId}`, true);
    } catch (err) {
      if (err.status === 404) showRoute(`GET /students/${id}`, true);
      showError(err);
    }
  }

  // ---------- Create / Update ----------
  function readForm() {
    const body = {};
    for (const f of FIELDS) {
      if (f === 'studentId' && state.editingId !== null) continue; // shard key is not editable
      const raw = el.form.elements[f].value.trim();
      if (raw === '') continue; // the backend reports missing required fields
      if (['studentId', 'semester', 'cgpa'].includes(f)) {
        const n = Number(raw);
        body[f] = Number.isNaN(n) ? raw : n; // let the backend reject non-numbers
      } else {
        body[f] = raw;
      }
    }
    return body;
  }

  // Shows each backend message under the field it belongs to; anything else goes on top.
  function markInvalid(details) {
    const rest = [];
    FIELDS.forEach(f => {
      el.form.elements[f].classList.remove('invalid');
      el.form.elements[f].removeAttribute('aria-invalid');
      $('err-' + f).textContent = '';
    });
    (details || []).forEach(msg => {
      const f = FIELDS.find(name => msg.startsWith(name));
      if (!f) { rest.push(msg); return; }
      void el.form.elements[f].offsetWidth; // replay the shake when the same field fails twice
      el.form.elements[f].classList.add('invalid');
      el.form.elements[f].setAttribute('aria-invalid', 'true');
      $('err-' + f).textContent = msg;
    });
    return rest;
  }

  function formMessage(text) {
    el.formError.textContent = text || '';
    el.formError.hidden = !text;
  }

  function openAdd() {
    if (state.formStale || state.editingId !== null) resetForm();
    hideMessage();
    el.formDialog.showModal();
    el.form.elements.studentId.focus();
  }

  // The form is reset the next time it opens, so its text does not change while it slides out.
  function closeForm() {
    state.formStale = true;
    el.formDialog.close();
  }

  async function saveStudent(e) {
    e.preventDefault();
    if (state.busy) return;
    const body = readForm();
    const editing = state.editingId !== null;
    try {
      const res = await busy(() => editing
        ? request('PUT', `/students/${state.editingId}`, body)
        : request('POST', '/students', body));
      const id = res.data.studentId;
      state.lastSaved = id;
      closeForm();
      showRoute(editing ? `PUT /students/${id}` : 'POST /students', true);
      showMessage('success', editing ? `Student ${res.data.studentId} updated.` : `Student ${res.data.studentId} added.`);
      await wait(450); // let the drawer leave before the table changes
      await loadStudents(0, true);
      loadShards();
    } catch (err) {
      if (!el.formDialog.open) { showError(err); return; } // closed with Esc while saving
      const rest = markInvalid(err.status === 409 ? ['studentId already exists'] : err.details);
      formMessage([err.message, ...rest].join('. '));
      const first = el.form.querySelector('.invalid');
      if (first) first.focus();
    }
  }

  async function startEdit(id) {
    try {
      const { data } = await busy(() => request('GET', `/students/${encodeURIComponent(id)}`));
      state.editingId = data.studentId;
      state.formStale = false;
      formMessage('');
      FIELDS.forEach(f => { el.form.elements[f].value = f === 'cgpa' ? Number(data[f]).toFixed(2) : data[f]; });
      el.form.elements.studentId.readOnly = true;
      el.idHint.hidden = false;
      el.formTitle.textContent = `Edit student ${data.studentId}`;
      el.saveBtn.textContent = 'Save changes';
      markInvalid([]);
      hideMessage();
      el.formDialog.showModal();
      showRoute(`GET /students/${data.studentId}`, true);
      el.form.elements.name.focus();
    } catch (err) {
      showError(err);
    }
  }

  function resetForm() {
    state.editingId = null;
    state.formStale = false;
    formMessage('');
    el.form.reset();
    el.form.elements.studentId.readOnly = false;
    el.idHint.hidden = true;
    el.formTitle.textContent = 'Add student';
    el.saveBtn.textContent = 'Add student';
    markInvalid([]);
  }

  // ---------- Delete ----------
  let pendingDelete = null;
  function confirmDelete(s) {
    pendingDelete = s.studentId;
    el.confirmText.textContent = `This will permanently delete student ${s.studentId} (${s.name}).`;
    el.confirmDialog.showModal();
  }

  async function doDelete() {
    const id = pendingDelete;
    el.confirmDialog.close();
    pendingDelete = null;
    if (id === null) return;
    try {
      const res = await busy(() => request('DELETE', `/students/${id}`));
      showMessage('success', res.message + '.');
      showRoute(`DELETE /students/${id}`, true);
      const row = el.rows.querySelector(`tr[data-id="${id}"]`);
      if (row) { row.classList.add('leaving'); await wait(280); }
      await loadStudents(0, true); // the row disappears only after the API confirmed the delete
      loadShards();
    } catch (err) {
      showError(err);
    }
  }

  // ---------- Shard distribution ----------
  const PLURAL = new Intl.PluralRules('en');
  async function loadShards() {
    try {
      const res = await request('GET', '/students/stats/distribution');
      renderShards(res);
      countTo(el.docTotal, res.total);
      const n = res.shards.length;
      const noun = PLURAL.select(res.total) === 'one' ? 'student' : 'students';
      el.docCaption.textContent = state.sharded || n > 1 ? `${noun} in UniversityDB, stored on ${n} ${n === 1 ? 'shard' : 'shards'}` : `${noun} in UniversityDB`;
    } catch (err) {
      if (el.shardBars.querySelector('.shard')) return; // keep the last known numbers, greyed out
      const p = document.createElement('p'); p.className = 'shard-note'; p.textContent = 'Shard information is not available.';
      el.shardBars.replaceChildren(p);
    }
  }

  // Existing blocks are updated in place so their size changes smoothly.
  function renderShards({ total, shards }) {
    const COLORS = ['var(--shard1)', 'var(--shard2)', 'var(--shard3)'];
    const old = new Map([...el.shardBars.querySelectorAll('.shard')].map(n => [n.dataset.shard, n]));
    const same = old.size === shards.length && shards.every(s => old.has(s.shard));
    if (!same) { old.clear(); el.shardBars.replaceChildren(); el.shardWires.replaceChildren(); }
    shards.forEach((s, i) => {
      const pct = total ? (s.count / total) * 100 : 100 / shards.length;
      let box = old.get(s.shard);
      if (!box) {
        box = document.createElement('div'); box.className = 'shard'; box.dataset.shard = s.shard;
        box.style.setProperty('--c', COLORS[i % COLORS.length]);
        const text = document.createElement('div');
        const name = document.createElement('b'); name.textContent = s.shard === 'not sharded' ? 'replica set' : s.shard;
        text.append(name, document.createElement('span'));
        box.append(text, document.createElement('strong'));
        el.shardBars.append(box);
        for (const cls of ['base', 'pulse']) {
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('class', cls); path.setAttribute('pathLength', '100');
          el.shardWires.append(path);
        }
      }
      box.querySelector('span').textContent = `${s.count.toLocaleString()} documents`;
      box.querySelector('strong').textContent = `${(total ? pct : 0).toFixed(1)}%`;
      box.style.flexGrow = Math.max(pct, 25); // a nearly empty shard stays readable
      const y = (i + .5) / shards.length * 100;
      el.shardWires.querySelectorAll('path').forEach((path, k) => {
        if (k >> 1 === i) path.setAttribute('d', `M0 50C50 50 50 ${y} 100 ${y}`);
      });
    });
  }

  // ---------- Events ----------
  el.filterForm.addEventListener('submit', e => {
    e.preventDefault();
    state.name = el.searchName.value.trim();
    state.department = el.filterDept.value;
    state.page = 1;
    loadStudents();
  });
  el.filterDept.addEventListener('change', () => el.filterForm.requestSubmit());
  el.clear.addEventListener('click', () => {
    el.searchName.value = ''; el.filterDept.value = '';
    state.name = ''; state.department = ''; state.page = 1;
    loadStudents();
  });
  el.prev.addEventListener('click', () => { if (state.page > 1) { state.page--; loadStudents(-1); } });
  el.next.addEventListener('click', () => { if (state.page < state.totalPages) { state.page++; loadStudents(1); } });

  el.form.addEventListener('submit', saveStudent);
  el.openAdd.addEventListener('click', openAdd);
  el.cancelEdit.addEventListener('click', closeForm);
  el.messageClose.addEventListener('click', hideMessage);
  // A click on the dark area closes the two small dialogs (not the form: typed data would be lost).
  [el.detailsDialog, el.confirmDialog].forEach(d => d.addEventListener('click', e => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  }));

  el.lookupForm.addEventListener('submit', e => {
    e.preventDefault();
    const id = el.lookupId.value.trim();
    if (!id) return showMessage('error', 'Enter a Student ID to look up.');
    viewStudent(id);
  });

  el.detailsClose.addEventListener('click', () => el.detailsDialog.close());
  el.confirmNo.addEventListener('click', () => { pendingDelete = null; el.confirmDialog.close(); });
  el.confirmYes.addEventListener('click', doDelete);
  el.refreshShards.addEventListener('click', loadShards);

  // ---------- Start ----------
  renderSkeleton();
  checkHealth();
  setInterval(checkHealth, 5000);
  loadStudents();
  loadShards();
})();
