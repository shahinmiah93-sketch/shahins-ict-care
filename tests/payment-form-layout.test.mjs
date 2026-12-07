import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const admin = read('js/admin.js'), i = admin.indexOf('function paymentForm('), form = admin.slice(i, admin.indexOf('const bb = {', i));

test('Payment form fields pair up: module with date, amount with discount, month with method', () => {
  const at = (n) => { const k = form.indexOf('{ name: "' + n + '", label:'); assert.ok(k > 0, n); return k; };
  const order = ['enrollmentId', 'date', 'amount', 'discount', 'month', 'method', 'note'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.doesNotMatch(form.split('\n').find((l) => l.includes('{ name: "enrollmentId"')), /wide: true/);
});
test('All payment form controls share one height', () => {
  assert.ok(form.includes('classList.add("pay-form")'));
  assert.match(read('css/admin-student-view.css'), /\.pay-form input:not\(\[type=checkbox\]\),\.pay-form select,\.pay-form \.sdp-trigger\{[^}]*height:46px/);
});
