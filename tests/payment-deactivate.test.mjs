import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const server = read('server.mjs'), admin = read('public/js/admin.js');

function preview(student, feeSummary) {
  const db = { students: [student] };
  const c = { db, feeSummary, today: () => '2026-12-07' };
  vm.createContext(c);
  const i = server.indexOf('function pausePreview('), j = server.indexOf('\n}\n', i) + 3;
  vm.runInContext(server.slice(i, j), c);
  return { db, run: () => c.pausePreview(0) };
}

test('The preview reports the balance before and after deactivating, and leaves the real record untouched', () => {
  const real = { id: 's1', status: 'active', pauses: [] };
  const p = preview(real, (s) => ({ balance: s.status === 'inactive' ? 400 : 1400 }));
  const r = p.run();
  assert.equal(r.before, 1400); assert.equal(r.after, 400);
  assert.equal(p.db.students[0], real); assert.equal(real.status, 'active'); assert.equal(real.pauses.length, 0);
});
test('The real record is put back even if the calculation fails', () => {
  const real = { id: 's1', status: 'active', pauses: [] };
  const p = preview(real, (s) => { if (s.status === 'inactive') throw new Error('boom'); return { balance: 1 }; });
  assert.throws(p.run, /boom/);
  assert.equal(p.db.students[0], real);
});
test('An already inactive student shows no change', () => {
  const r = preview({ id: 's1', status: 'inactive' }, () => ({ balance: 50 })).run();
  assert.equal(r.before, 50); assert.equal(r.after, 50);
});
test('Payment form: switch is off by default, not sent as part of the payment, and a failed pause cannot cause a second payment', () => {
  const i = admin.indexOf('function paymentForm('), form = admin.slice(i, admin.indexOf('const bb = {', i));
  assert.match(form, /name: "deactivate", label: "পেমেন্টের পর শিক্ষার্থীকে নিষ্ক্রিয় করুন", type: "check"/);
  assert.match(form, /const deactivate = !!d\.deactivate; delete d\.deactivate;/);
  assert.ok(form.indexOf('await save("payments", d)') < form.indexOf('}/pause`'));
  assert.match(form, /catch \(error\) \{ offError = error\.message; \}/);
  assert.match(form, /off\.checked = false; offFor = /);
});
