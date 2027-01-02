import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../public/js/student.js', import.meta.url), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const ctx = { bn: String, esc: (v) => String(v).replace(/</g, '&lt;'), money: (v) => '৳' + v, U: { month: (m) => m, closureFeeNote: (a) => `${a.classTotal}/${a.openClasses}` } };
vm.createContext(ctx);
vm.runInContext(cut('  function monthFeeNote(', '  function moduleFeeCard(') + cut('  function monthFeeTable(', '  // 🖨 ফি ও পেমেন্টের রিপোর্ট —'), ctx);
const item = { enrollmentId: 'e1', course: 'ক', monthly: true, breakdown: [
  { month: '2026-11', fee: 0, got: 0, closedAll: true, attendanceRule: 'free', monthlyRate: 800, stopNote: 'পুরো মাস <b>' },
  { month: '2026-12', fee: 1000, got: 7, attendanceRule: 'full', monthlyRate: 1000 },
  { month: '2027-01', fee: 450, currentMonth: true, attendanceRule: 'closure', openClasses: 6, classTotal: 13, monthlyRate: 1000 },
] };
const rows = (html) => html.split('<tr').slice(2);
test('each month is its own row, paid from the oldest month on', () => {
  const r = rows(ctx.monthFeeTable(item, true, [{ amount: 900, discount: 200, enrollmentId: 'e1' }], false));
  assert.equal(r.length, 4);
  assert.match(r[0], /ফি নেই/); assert.match(r[0], /&lt;b>/);
  assert.match(r[1], /✓ পরিশোধিত/);
  assert.match(r[2], /13\/6/); assert.match(r[2], /৳450/); assert.match(r[2], /৳350 বাকি/);
  assert.match(r[3], /৳1450/); assert.match(r[3], /৳1100/); assert.match(r[3], /৳350 বাকি/);
});
test('payments of another module are not counted, loose ones only for a single module', () => {
  assert.match(rows(ctx.monthFeeTable(item, false, [{ amount: 1450, enrollmentId: 'e2' }, { amount: 1450 }], true))[3], /৳1450 বাকি/);
  assert.match(rows(ctx.monthFeeTable(item, true, [{ amount: 1450 }], false))[3], /বাকি নেই/);
});
