import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const src = read('public/js/mobile-align.js');
const plan = vm.runInNewContext(src.slice(src.indexOf('  const TITLE ='), src.indexOf('  const headText =')) + src.slice(src.indexOf('  const plan ='), src.indexOf('  const cards =')) + ';plan');
const c = (length, o = {}) => ({ length, ...o });
test('payment rows: name on top, facts in pairs, buttons last', () => {
  const k = [...plan(['রসিদ', 'তারিখ', 'শিক্ষার্থী', 'মডিউল', 'মাস', 'মাধ্যম', 'টাকা', ''], [c(5), c(12), c(10), c(8), c(6), c(3), c(6, { num: true }), c(9, { num: true, button: true })])];
  assert.deepEqual(k, ['', '', 'ma-title', '', '', '', '', 'ma-acts']);
});
test('a fact without a partner takes the whole line; empty cells disappear', () => {
  const k = [...plan(['আইডি', 'নাম', 'সেশন / ব্যাচ', 'ফি', ''], [c(6), c(9), c(40), c(8, { button: true }), c(0, { empty: true })])];
  assert.deepEqual(k, ['ma-line', 'ma-title', 'ma-full', 'ma-mixed', 'ma-empty']);
});
test('alignment styles are loaded on every page', () => {
  assert.match(read('public/admin.html'), /css\/mobile-align\.css[\s\S]*js\/mobile-align\.js/);
  assert.match(read('public/student.html'), /css\/student-align\.css/);
  for (const f of ['index', 'daily', 'quiz', 'online-apply', 'apply', 'books', 'learn', 'module', 'admission', 'talent']) assert.match(read(`public/${f}.html`), /css\/site-align\.css/, f);
});
