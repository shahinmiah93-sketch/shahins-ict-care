import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const CL = { batchIds: ['b1'], from: '2027-01-06', to: '2027-01-22', reason: 'টেস্ট', reduceFee: true };
function run(today, { closure = CL, days = [], days2 = 'শনি, সোম, বুধ', month = '2027-01', start = '2026-10-01', student = {} } = {}) {
  const s = { id: 's1', batchId: 'b1', status: 'active', pauses: [], ...student };
  const e = { studentId: 's1', courseId: 'c1', fee: 1000, discount: 0, startDate: start };
  const db = { students: [s], enrollments: [e], payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: days2 }], closures: closure ? [closure] : [], attendance: Object.fromEntries(days.map((d) => [`${month}-${String(d).padStart(2, '0')}|b1`, { s1: 'P' }])) };
  const ctx = { db, Date, num: (v) => Number(v) || 0, today: () => today, saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf('function moduleFee('), source.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')), ctx);
  return ctx.enrollmentDue(e).breakdown.find((r) => r.month === month);
}
test('a running month with a fee-reducing closure charges only the open classes', () => {
  for (const days2 of ['শনি, সোম, বুধ', 'রবি, মঙ্গল, বৃহস্পতি']) {
    const r = run('2027-01-02', { days2 });
    assert.equal(r.fee, 450); assert.equal(r.openClasses, 6); assert.equal(r.classTotal, 13); assert.equal(r.attendanceRule, 'closure');
  }
});
test('the reduced fee does not jump back to full when the month is settled', () => {
  assert.equal(run('2027-02-01', { days: [2, 4, 23, 25, 27, 30] }).fee, 450);
  assert.equal(run('2027-02-01', { days: [2, 4] }).fee, 150);
  assert.equal(run('2027-02-01', { days: [] }).fee, 0);
});
test('full-fee closures, short closures and earlier months are unchanged', () => {
  assert.equal(run('2027-01-02', { closure: { ...CL, reduceFee: false } }).fee, 1000);
  assert.equal(run('2027-01-02', { closure: { ...CL, to: '2027-01-11' } }).fee, 1000);
  assert.equal(run('2027-01-02', { closure: null }).fee, 1000);
  assert.equal(run('2027-01-02', { closure: { ...CL, from: '2026-12-06', to: '2026-12-22' }, month: '2026-12', days: [2, 5, 23, 26, 28] }).fee, 1000);
});
test('a student who stops in that month never pays more than the open classes', () => {
  const r = run('2027-01-30', { days: [2, 4, 23, 25, 27], student: { status: 'inactive', pauses: [{ from: '2027-01-28' }] } });
  assert.equal(r.fee, 450); assert.equal(r.pauseRule, 'closure');
});
test('a closure is future until its last day has passed', () => {
  for (const d of ['2027-01-02', '2027-01-10', '2027-01-22']) assert.match(run(d).stopNote, /পড়া বন্ধ থাকবে/);
  assert.match(run('2027-01-23').stopNote, /পড়া বন্ধ ছিল/);
});
