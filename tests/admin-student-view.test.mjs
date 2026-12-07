import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const admin = read('js/admin.js'), html = read('admin.html');

function view(extra = {}) {
  const c = { window: {}, String, Math, Promise, setTimeout, ...extra };
  c.window.ClipboardItem = c.ClipboardItem;
  vm.createContext(c);
  vm.runInContext(read('js/admin-student-view.js'), c);
  return c.window.SICStudentView;
}

test('Only photo copy buttons remain; no copy row at all without a photo', () => {
  const V = view();
  assert.equal(V.copyBar({ id: '270001', name: 'A' }), '');
  const bar = V.copyBar({ id: '270001', name: 'A', photo: true });
  assert.ok(bar.includes('data-copy="photo"') && bar.includes('data-copy="card"'));
  for (const k of ['id', 'name', 'both']) assert.ok(!bar.includes(`data-copy="${k}"`), k);
});
test('Module cards keep every action button and fold the long month history away', () => {
  const V = view();
  const out = V.modules([{ title: 'রেগুলার <b>', start: 'x', fee: '৳১', discount: '—', due: '৳২', months: '১১ মাস', history: '<small>row</small>', actions: '<button data-disc="e1">ছাড় বদলান</button>' }], 'TOTAL');
  assert.ok(out.includes('<details class="sv-hist">') && out.includes('<small>row</small>'));
  assert.ok(out.includes('data-disc="e1"') && out.includes('TOTAL'));
  assert.ok(out.includes('রেগুলার &lt;b&gt;'));
  assert.ok(V.modules([], 'T').includes('কোনো মডিউলে ভর্তি নেই'));
});
test('The student dialog uses the new view and still wires discount, start-date and end actions', () => {
  const v = admin.slice(admin.indexOf('function viewStudent(id) {'), admin.indexOf('const studentBatchFilters'));
  assert.ok(!v.includes('student-detail-fees'), 'old wide table is gone');
  for (const s of ['SICStudentView.copyBar(s)', 'SICStudentView.modules(', 'SICStudentView.bind(', 'class="pin-box sv-pin"', 'class="sv-actions"', 'data-disc="${it.enrollmentId}"', 'data-start="${it.enrollmentId}"', 'data-end="${it.enrollmentId}"']) assert.ok(v.includes(s), s);
});
test('The admin page loads the new script before admin.js, and its stylesheet', () => {
  assert.ok(html.indexOf('/js/admin-student-view.js') > 0 && html.indexOf('/js/admin-student-view.js') < html.indexOf('/js/admin.js?'));
  assert.ok(html.includes('/css/admin-student-view.css'));
});

test('Monthly history is laid out in columns and keeps every rule\'s wording and amount', () => {
  const V = view();
  const h = { monthName: (m) => 'M' + m, money: (n) => 'T' + n, bn: (n) => String(n) };
  const rows = [
    { month: '2026-02', got: 6, total: 12, monthlyRate: 800, late: true, fee: 400 },
    { month: '2026-11', attendanceRule: 'free', got: 0, fee: 0 },
    { month: '2026-12', currentMonth: true, fee: 1000 },
    { month: '2026-10', got: 11, total: 13, shut: 2, reasons: ['<ছুটি>'], fee: 700, manualFee: true, manualReason: 'বিশেষ' },
  ];
  const out = V.history(rows, h);
  for (const s of ['M2026-02', '6/12', 'T800', 'দেরিতে ভর্তি', 'T400', '0 দিন উপস্থিত', 'ফি নেই', 'চলতি মাস', 'T1000', '2টি বন্ধ', 'হাতে ঠিক করা: বিশেষ', 'sv-mh']) assert.ok(out.includes(s), s);
  assert.ok(out.includes('&lt;ছুটি&gt;') && !out.includes('<ছুটি>'));
  assert.equal(V.history([], h), '');
  assert.ok(admin.includes('window.SICStudentView.history(it.adjust, { monthName, money, bn })'));
});

test('The copy button beside SMS copies Name, ID and PIN in that form, using the current PIN', async () => {
  const written = [], toasts = [];
  const V = view({ navigator: { clipboard: { writeText: async (t) => written.push(t) } } });
  const s = { id: '270251', name: 'আরমান', pin: '6132' }, button = {};
  V.bindLoginCopy(button, s, (m) => toasts.push(m));
  await button.onclick();
  s.pin = '9999'; // নতুন PIN করা হলো
  await button.onclick();
  assert.deepEqual(written, ['Name: আরমান\nID: 270251\nPIN: 6132', 'Name: আরমান\nID: 270251\nPIN: 9999']);
  assert.equal(toasts.length, 2);
  assert.ok(admin.indexOf('id="pinCopy"') > admin.indexOf('id="pinSms"'));
  assert.ok(admin.includes('window.SICStudentView.bindLoginCopy($("#pinCopy"), s, toast);'));
});
