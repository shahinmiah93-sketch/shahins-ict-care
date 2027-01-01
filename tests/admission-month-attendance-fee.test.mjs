import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
function setup(startDate, days = [], today = '2027-01-01') {
  const month = startDate.slice(0, 7);
  const student = { id: 's1', batchId: 'b1', status: 'active', pauses: [] };
  const enrollment = { studentId: 's1', courseId: 'c1', fee: 1000, discount: 0, startDate };
  const db = { students: [student], enrollments: [enrollment], payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: 'শনি, সোম, বুধ' }], closures: [], attendance: Object.fromEntries(days.map((d) => [`${month}-${String(d).padStart(2, '0')}|b1`, { s1: 'P' }])) };
  const ctx = { db, Date, num: (v) => Number(v) || 0, today: () => today, saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf('function moduleFee('), source.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')), ctx);
  return { ctx, student, enrollment, due: () => ctx.enrollmentDue(enrollment) };
}
test('admitted by the 6th with three present days pays for three classes, next month stays full', () => {
  const r = setup('2026-12-05', [5, 7, 16]).due();
  assert.equal(r.breakdown[0].fee, 250);
  assert.equal(r.breakdown[0].attendanceRule, 'classes');
  assert.equal(r.firstNet, 250);
  assert.equal(r.breakdown[1].fee, 1000);
  assert.equal(r.due, 1250);
  assert.equal(r.adjust[0].fee, 250);
});
test('zero, four in one half, and regular attendance follow the normal monthly rule', () => {
  assert.equal(setup('2026-12-01', []).due().breakdown[0].fee, 0);
  assert.equal(setup('2026-12-01', [2, 5, 7, 9]).due().breakdown[0].fee, 500);
  assert.equal(setup('2026-12-01', [2, 5, 7, 9, 12]).due().breakdown[0].fee, 1000);
});
test('a late admission never pays more than its date-based partial fee', () => {
  const r = setup('2026-12-19', [19, 21, 26, 28, 30]).due().breakdown[0];
  assert.equal(r.fee, 450);
  assert.equal(r.late, true);
});
test('running admission month and admissions before December 2026 are unchanged', () => {
  assert.equal(setup('2026-12-05', [5, 7, 16], '2026-12-31').due().breakdown[0].fee, 1000);
  assert.equal(setup('2026-11-02', [2]).due().breakdown[0].fee, 1000);
});
test('a manual month fee still wins', () => {
  const f = setup('2026-12-05', [5, 7, 16]);
  f.enrollment.monthFeeOverrides = { '2026-12': { fee: 600, reason: 'x' } };
  assert.equal(f.due().due, 1600);
});
