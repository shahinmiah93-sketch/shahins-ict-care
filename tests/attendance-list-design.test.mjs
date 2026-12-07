import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('css/admin-attendance.css');

test('The admin page loads the attendance list style after app.css', () => {
  const html = read('admin.html');
  assert.ok(html.indexOf('/css/admin-attendance.css') > html.indexOf('/css/app.css'));
});
test('Students alternate between four card colours', () => {
  for (const n of ['4n+2', '4n+3', '4n']) assert.ok(css.includes(`#arows .at-person:nth-of-type(${n})`), n);
});
test('Search can still hide a card, and nothing leaks into single attendance', () => {
  assert.ok(css.includes('#arows .at-person[hidden]{display:none}'));
  assert.ok(!css.includes('.at-one-'));
});
test('Chosen status buttons are filled with their own colour', () => {
  for (const v of ['P', 'A', 'L']) assert.match(css, new RegExp('#arows \\.at-person \\.att-row button\\.on\\[data-v=' + v + '\\]\\{background:#'));
});
