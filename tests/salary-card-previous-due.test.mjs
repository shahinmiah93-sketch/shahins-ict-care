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
  const boxes = [...r.paymentSummary.matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(boxes, ['5000', '4200', '800']);
});
test('previous due already paid, or none at all, leaves the card as before', () => {
  for (const r of [run([course, old], [['e1', 4200], ['o1', 800]]), run([course], [['e1', 4200]]), run([course, other], [['e1', 4200]])]) {
    assert.equal(r.oldDue, 0); assert.equal(r.isPaid, true); assert.match(r.paymentSummary, /<b>4200<\/b>.*<b>4200<\/b>.*<b>0<\/b>/);
  }
});
test('the detail table puts the previous due first and its remaining amounts add up to the total', () => {
  const end = admin.indexOf('        return `<section class="cd', from), block = admin.slice(from, end);
  const pays = [['e1', 3000, '2026-11'], ['e1', 700, '2026-12'], ['o1', 300, '2027-01']];
  const grid = vm.runInNewContext(block + ';grid', { monthly: false, T: {}, P: {}, prev: [], dues: {}, mo: '2027-01', months: ['2026-11', '2026-12', '2027-01'], short: String, cardNote: '', money: String,
    it: { ...course, startDate: '2026-11-30' }, s: { id: 's', fees: { items: [course, old], balance: 0 } },
    DB: { payments: pays.map(([enrollmentId, amount, month]) => ({ studentId: 's', enrollmentId, amount, month })) } });
  const rows = grid.split('</tr>').map((r) => [...r.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]).slice(1));
  assert.deepEqual(rows[1], ['800', '4200', '0', '0', '1000']);
  assert.deepEqual(rows[2], ['300', '3000', '700', '0']);
  assert.deepEqual(rows[3].map((v) => Number(v.replace(/\D/g, ''))), [500, 500, 0, 0]);
});
