import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const css = fs.readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('Single attendance keeps one column: the batch-card rule for .at-stu cannot add a second one', () => {
  assert.match(css, /\.at-one-match \.at-stu \{ grid-column: 1 \/ -1; \}/);
});
test('On phones the status, task and save buttons sit in their own grid rows instead of overlapping', () => {
  const i = css.indexOf('.at-one-match .at-stu { grid-column: 1 / -1; }'), block = css.slice(i, i + 900);
  assert.match(block, /@media \(max-width: 600px\)/);
  assert.match(block, /\.at-one-match \.att-row \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(block, /\.at-one-footer \{ display: grid;/);
});
