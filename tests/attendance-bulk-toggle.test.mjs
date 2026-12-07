import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const admin = fs.readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// আসল হ্যান্ডলারটা তুলে নকল সারিতে চালানো
function setup(initial) {
  const start = admin.indexOf('    $$("[data-all]", c).forEach((b) => (b.onclick'), end = admin.indexOf('    }));', start) + 8;
  assert.ok(start > 0 && end > start);
  const buttons = ['P', 'A', 'L'].map((v) => ({ dataset: { all: v } }));
  const ctx = { marks: { ...initial }, ticks: {}, bulkUndo: null, c: {}, hidden: new Set() };
  ctx.rows = () => Object.keys({ s1: 1, s2: 1, s3: 1 }).map((id) => ({ hidden: ctx.hidden.has(id), dataset: { sid: id } }));
  ctx.paintRow = () => {}; ctx.summary = () => {}; ctx.$$ = () => buttons;
  vm.createContext(ctx);
  vm.runInContext(admin.slice(start, end), ctx);
  const press = (v) => buttons.find((b) => b.dataset.all === v).onclick();
  const state = () => ['s1', 's2', 's3'].map((id) => ctx.marks[id] || '-').join('');
  return { ctx, press, state };
}

test('Second press removes the marks again when there was nothing before', () => {
  const t = setup({});
  t.press('P'); assert.equal(t.state(), 'PPP');
  t.press('P'); assert.equal(t.state(), '---');
});
test('Second press brings back what each student had before', () => {
  const t = setup({ s1: 'A', s2: 'L' });
  t.press('P'); assert.equal(t.state(), 'PPP');
  t.press('P'); assert.equal(t.state(), 'AL-');
});
test('A page already saved as all present can be cleared with one press', () => {
  const t = setup({ s1: 'P', s2: 'P', s3: 'P' });
  t.press('P'); assert.equal(t.state(), '---');
});
test('Another bulk button switches everyone; only the shown (searched) students change', () => {
  const t = setup({});
  t.press('P'); t.press('A'); assert.equal(t.state(), 'AAA');
  t.press('A'); assert.equal(t.state(), 'PPP');
  t.ctx.hidden.add('s2'); t.ctx.hidden.add('s3');
  t.press('L'); assert.equal(t.state(), 'LPP');
});
