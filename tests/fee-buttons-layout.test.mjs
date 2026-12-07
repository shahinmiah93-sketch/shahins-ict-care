import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const admin = read('js/admin.js'), css = read('css/admin-attendance.css');

test('The two fee button rows have their own grids, and the call list button is marked out', () => {
  assert.ok(admin.includes('class="toolbar fee-top fee-add"') && admin.includes('class="toolbar fee-top fee-views"'));
  assert.match(admin, /class="btn fee-call \$\{tab === "calls" \? "on" : ""\}" href="#fees\/calls"/);
  assert.match(css, /\.toolbar\.fee-views>\.btn\.fee-call\{background:linear-gradient/);
});
test('On phones the buttons sit two to a row and the call list takes a full row first', () => {
  assert.match(css, /\.toolbar\.fee-add,\.toolbar\.fee-views\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(css, /\.toolbar\.fee-views>\.fee-call\{grid-column:1\/-1;order:-1/);
});
