import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const server = read('server.mjs');

function run(pauses, dates = [], status = "active") {
  const student = { id: 's1', batchId: 'b1', status, pauses };
  const enrollment = { studentId: 's1', courseId: 'c1', fee: 800, discount: 0, startDate: '2026-10-01' };
  const db = { students: [student], enrollments: [enrollment], payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: 'শনি, সোম, বুধ' }], closures: [], attendance: Object.fromEntries(dates.map((d) => [d + '|b1', { s1: 'P' }])) };
  const ctx = { db, Date, num: (v) => Number(v) || 0, today: () => '2026-12-10', saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(server.slice(server.indexOf('function moduleFee('), server.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')), ctx);
  return ctx.enrollmentDue(enrollment).breakdown.find((r) => r.month === '2026-11');
}

test('A zero-attendance month with no stop record says study was not stopped', () => {
  const row = run([]);
  assert.equal(row.attendanceRule, 'free'); assert.equal(row.fee, 0);
  assert.equal(row.stopNote, 'বন্ধের রেকর্ড নেই');
});
test('A stop that ended during the month is shown, so 0 days is explained', () => {
  const row = run([{ from: '2026-10-15', to: '2026-11-20' }]);
  assert.match(row.stopNote, /পড়া বন্ধ ছিল, .*আবার চালু/);
});
test('Stopped and resumed inside one month is shown with both dates', () => {
  const row = run([{ from: '2026-11-03', to: '2026-11-18' }]);
  assert.match(row.stopNote, /পড়া বন্ধ, .*আবার চালু/);
});
test('A fully stopped month and the stopping month say so; fees are as before', () => {
  const whole = run([{ from: '2026-10-10', to: '' }], [], 'inactive');
  assert.equal(whole.fee, 0); assert.equal(whole.stopNote, 'পুরো মাস পড়া বন্ধ');
  const stopping = run([{ from: '2026-11-19', to: '' }], [], 'inactive');
  assert.match(stopping.stopNote, /থেকে পড়া বন্ধ/);
});
test('A not-yet-started stop adds nothing to a month with attendance', () => {
  const row = run([{ from: '2026-11-05', to: '', startPending: true }], ['2026-11-02', '2026-11-04', '2026-11-07', '2026-11-09', '2026-11-18']);
  assert.equal(row.stopNote, undefined);
});
test('Every screen that lists months shows the note', () => {
  assert.match(read('public/js/admin-student-view.js'), /a\.stopNote/);
  assert.match(read('public/js/student.js'), /return \[a\.stopNote \|\| "", a\.stopNote && \(a\.paused \|\| \(a\.closedAll && !a\.fee\)\) \? "ফি নেই" : base\]/);
  assert.equal(read('public/js/student.js').match(/\[stop, base\] = monthFeeNote\(/g).length, 2); // ফি-র কার্ড ও প্রিন্টের রিপোর্ট
  assert.match(read('public/js/admin.js'), /row\.stopNote \? `<br>\$\{esc\(row\.stopNote\)\}`/);
});

function runClosed(closure, dates = []) {
  const student = { id: 's1', batchId: 'b1', status: 'active', pauses: [] };
  const enrollment = { studentId: 's1', courseId: 'c1', fee: 800, discount: 0, startDate: '2026-10-01' };
  const db = { students: [student], enrollments: [enrollment], payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: 'শনি, সোম, বুধ' }], closures: [closure], attendance: Object.fromEntries(dates.map((d) => [d + '|b1', { s1: 'P' }])) };
  const ctx = { db, Date, num: (v) => Number(v) || 0, today: () => '2026-12-10', saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(server.slice(server.indexOf('function moduleFee('), server.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')), ctx);
  return ctx.enrollmentDue(enrollment).breakdown.find((r) => r.month === '2026-11');
}
const exam = { batchIds: ['b1'], from: '2026-11-01', to: '2026-11-30', reason: 'পরীক্ষার জন্য বন্ধ', reduceFee: true };

test('A month the batch was closed for says study was off, with the reason', () => {
  const row = runClosed(exam);
  assert.equal(row.stopNote, 'পুরো মাস পড়া বন্ধ ছিল (পরীক্ষার জন্য বন্ধ)');
  assert.equal(row.closedAll, true); assert.equal(row.fee, 0);
});
test('A part-month batch closure shows its dates; another batch\'s closure is ignored', () => {
  assert.match(runClosed({ ...exam, from: '2026-11-05', to: '2026-11-12' }).stopNote, /– .*পড়া বন্ধ ছিল \(পরীক্ষার জন্য বন্ধ\)/);
  assert.equal(runClosed({ ...exam, batchIds: ['other'] }).stopNote, 'বন্ধের রেকর্ড নেই');
});
test('The admin column reads পড়া বন্ধ instead of zero days for a fully closed month', () => {
  const c = { window: {}, String, Math, Promise };
  vm.createContext(c);
  vm.runInContext(read('public/js/admin-student-view.js'), c);
  const r = c.window.SICStudentView.historyRow({ attendanceRule: 'free', got: 0, fee: 0, closedAll: true, stopNote: 'x' }, { bn: String });
  assert.equal(r.classes, 'পড়া বন্ধ');
});

function runCurrent(closure, dates = []) {
  const student = { id: 's1', batchId: 'b1', status: 'active', pauses: [] };
  const enrollment = { studentId: 's1', courseId: 'c1', fee: 800, discount: 0, startDate: '2026-10-01' };
  const db = { students: [student], enrollments: [enrollment], payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: 'শনি, সোম, বুধ' }], closures: closure ? [closure] : [], attendance: Object.fromEntries(dates.map((d) => [d + '|b1', { s1: 'P' }])) };
  const ctx = { db, Date, num: (v) => Number(v) || 0, today: () => '2026-11-15', saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(server.slice(server.indexOf('function moduleFee('), server.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')), ctx);
  const r = ctx.enrollmentDue(enrollment);
  return { row: r.breakdown.find((x) => x.month === '2026-11'), due: r.due };
}
test('Running month fully closed with fee reduction is free already, not only after the month ends', () => {
  const { row, due } = runCurrent(exam);
  assert.equal(row.fee, 0); assert.equal(row.currentMonth, true); assert.equal(row.attendanceRule, 'free');
  assert.equal(due, 800); // শুধু অক্টোবর
});
test('The running month keeps the full fee without such a closure', () => {
  for (const [closure, dates] of [
    [null, []],
    [{ ...exam, reduceFee: false }, []],
    [{ ...exam, to: '2026-11-20' }, []],
    [{ ...exam, batchIds: ['other'] }, []],
    [exam, ['2026-11-07']],
  ]) {
    const { row } = runCurrent(closure, dates);
    assert.equal(row.fee, 800, JSON.stringify([closure, dates])); assert.equal(row.attendanceRule, 'full');
  }
});
test('A free running month is not described as a full-fee month', () => {
  const c = { window: {}, String, Math, Promise };
  vm.createContext(c);
  vm.runInContext(read('public/js/admin-student-view.js'), c);
  const note = (rule) => c.window.SICStudentView.historyRow({ currentMonth: true, attendanceRule: rule, got: 0 }, { bn: String }).note;
  assert.equal(note('free'), 'চলতি মাস — ফি নেই');
  assert.equal(note('full'), 'চলতি মাস — পুরো মাসের ফি');
  assert.match(read('public/js/student.js'), /a\.attendanceRule === "free" \? "চলতি মাস — ফি নেই"/);
});
