import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const win = {}; vm.runInNewContext(read('public/js/student-search.js'), { window: win, String, RegExp });
const S = win.SICStudentSearch;
test('student picker row shows roll and name only, escaped', () => {
  const html = S.row({ id: '270251', name: 'আরমান <b>', phone: '01407924541' }, 'data-pick');
  assert.match(html, /data-pick="270251"/); assert.match(html, /sp-roll">270251</); assert.match(html, /আরমান &lt;b&gt;/);
  assert.doesNotMatch(html, /01407924541/);
  assert.match(S.row({ id: '1', name: 'ক', status: 'inactive' }, 'x'), /নিষ্ক্রিয়/);
});
test('every student picker uses the shared row', () => {
  const books = read('public/js/admin-books.js'), admin = read('public/js/admin.js'), exams = read('public/js/admin-exams.js');
  assert.match(books, /row\(st,"data-book-student"\)/); assert.match(books, /row\(student,"data-booking-student"\)/);
  assert.match(admin, /row\(student, "data-one-pick"\)/); assert.match(admin, /row\(x, "data-pick"\)/); assert.match(exams, /row\(student, "data-id-match"\)/);
});
test('selects whose option text starts with the student roll open the student sheet', () => {
  const src = read('public/js/batch-sheet.js');
  const student = vm.runInNewContext(src.slice(src.indexOf('  const student ='), src.indexOf('  const listsStudents =')) + ';student');
  const o = (value, textContent) => ({ value, textContent });
  assert.equal(student(o('270251', '270251 · আরমান')).name, 'আরমান');
  assert.equal(student(o('270251', '270251 — আরমান · নিষ্ক্রিয়')).off, true);
  assert.equal(student(o('crs_1', 'রেগুলার ব্যাচ — ৳১,০০০')), null);
  assert.equal(student(o('', 'বেছে নিন')), null);
});
