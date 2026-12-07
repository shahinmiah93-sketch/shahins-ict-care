import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('css/admin-attendance.css');

test('Absence and dues call lists alternate four card colours', () => {
  for (const list of ['#abList', '#dcList']) {
    for (const n of ['4n+2', '4n+3', '4n']) assert.ok(css.includes(`${list} .ab-row:nth-of-type(${n})`), list + ' ' + n);
  }
  assert.match(read('js/admin-absence.js'), /\$\("#abList"\)\.innerHTML/);
  assert.match(read('js/admin-dues.js'), /\$\("#dcList"\)\.innerHTML/);
});
test('On phones the fact chips wrap and four numbers sit two by two', () => {
  assert.match(css, /#dcList \.ab-row \.ab-dues-summary,#abList \.ab-row \.ab-fact-chips\{display:flex;flex-wrap:wrap;overflow:visible/);
  assert.match(css, /:first-child:nth-last-child\(4\)~\*\{flex:1 1 45%\}/);
});
