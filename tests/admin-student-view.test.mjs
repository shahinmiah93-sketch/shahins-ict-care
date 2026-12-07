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

test('Copy bar offers ID, name and both; photo buttons only when there is a photo', () => {
  const V = view();
  const without = V.copyBar({ id: '270001', name: 'A' }), withPhoto = V.copyBar({ id: '270001', name: 'A', photo: true });
  for (const k of ['id', 'name', 'both']) assert.ok(without.includes(`data-copy="${k}"`), k);
  assert.ok(!without.includes('data-copy="photo"') && !without.includes('data-copy="card"'));
  assert.ok(withPhoto.includes('data-copy="photo"') && withPhoto.includes('data-copy="card"'));
});
test('Clicking a text copy button writes exactly that text', async () => {
  const written = [], toasts = [];
  const V = view({ navigator: { clipboard: { writeText: async (t) => written.push(t) } } });
  const buttons = ['id', 'name', 'both'].map((copy) => ({ dataset: { copy } }));
  V.bind({ querySelectorAll: () => buttons }, { id: '270001', name: 'রিফা' }, '', (m) => toasts.push(m));
  for (const b of buttons) await b.onclick();
  assert.deepEqual(written, ['270001', 'রিফা', 'রিফা\nআইডি: 270001']);
  assert.equal(toasts.length, 3);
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
