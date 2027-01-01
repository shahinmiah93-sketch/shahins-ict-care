import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const admin = fs.readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8');
const at = admin.indexOf('    const printSalaryCards ='), from = admin.indexOf('        const payments', at);
const logic = admin.slice(from, admin.indexOf('        const stat', from));
const course = { enrollmentId: 'e1', due: 4200 }, old = { enrollmentId: 'o1', kind: 'previous_due', due: 800 }, other = { enrollmentId: 'e2', due: 500 };
const run = (items, pays) => vm.runInNewContext(logic + ';({isPaid,message,oldDue,allDue,paymentSummary})', {
  monthly: false, T: {}, it: course, s: { id: 's', fees: { items, balance: 0 } }, cardNote: 'reminder', money: String,
  DB: { payments: pays.map(([enrollmentId, amount]) => ({ studentId: 's', enrollmentId, amount })) }
});
test('a separate previous due is shown, added to the total and stops the paid notice', () => {
  const r = run([course, old], [['e1', 4200]]);
  assert.equal(r.oldDue, 800); assert.equal(r.allDue, 800); assert.equal(r.isPaid, false); assert.equal(r.message, 'reminder');
  assert.match(r.paymentSummary, /পূর্বের .*<b>800<\/b>/);
});
test('previous due already paid, or none at all, leaves the card as before', () => {
  for (const r of [run([course, old], [['e1', 4200], ['o1', 800]]), run([course], [['e1', 4200]]), run([course, other], [['e1', 4200]])]) {
    assert.equal(r.oldDue, 0); assert.equal(r.isPaid, true); assert.doesNotMatch(r.paymentSummary, /পূর্বের/);
  }
});
