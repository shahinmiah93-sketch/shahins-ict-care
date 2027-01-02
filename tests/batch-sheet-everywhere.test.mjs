import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const src = read('public/js/batch-sheet.js');
test('any single select that lists batches gets the sheet; other selects do not', () => {
  const code = src.slice(src.indexOf('  const parse ='), src.indexOf('  const titleOf ='));
  const wanted = vm.runInNewContext(code + ';wanted');
  const sel = (texts, attr = false, multiple = false) => ({ multiple, hasAttribute: () => attr, options: texts.map((textContent) => ({ textContent })) });
  assert.equal(wanted(sel(['সব ব্যাচ', '27-A (শনি, সোম, বুধ · সকাল ৭:০০)'])), true);
  assert.equal(wanted(sel(['27-G (শুক্রবার · সকাল ১০:০০)'])), true);
  assert.equal(wanted(sel(['HSC-27', 'HSC-28'])), false);
  assert.equal(wanted(sel(['নগদ (Cash)', 'bKash'])), false);
  assert.equal(wanted(sel(['27-A (শনি, সোম · সকাল ৭:০০)'], false, true)), false);
  assert.equal(wanted(sel(['যা খুশি'], true)), true);
});
test('the sheet opens above an open dialog', () => assert.match(src, /closest\("dialog\[open\]"\)[\s\S]*showPopover/));
test('salary card ZIP: every batch, both kinds, from the same card builder', () => {
  const admin = read('public/js/admin.js'), pack = read('public/js/salary-pack.js');
  assert.match(admin, /id="bpZip"/);
  assert.match(admin, /const list = batches\.map/);
  assert.match(admin, /html: printSalaryCards\(false, b\)/);
  assert.match(pack, /for \(const mode of \["color", "mono"\]\)/);
  for (const m of pack.matchAll(/"(\/(?:fonts|images|vendor)\/[^"]+)"/g)) assert.ok(fs.existsSync(new URL('../public' + m[1], import.meta.url)), m[1]);
  assert.ok(fs.existsSync(new URL('../public/vendor/harfbuzz-1.6.4/harfbuzz.wasm', import.meta.url)));
});
test('unpaid salary card ZIP: only students with dues, plus one print file for every batch', () => {
  const admin = read('public/js/admin.js'), pack = read('public/js/salary-pack.js');
  assert.match(admin, /id="bpZipDue"/);
  assert.match(admin, /if \(total <= 0\) return "";/);
  assert.match(admin, /pack\?\.unpaid \? trs\.map\(unpaidCard\)\.filter\(Boolean\) : trs\.map\(card\)/);
  assert.match(admin, /tag: "Unpaid", all: "Unpaid All Batches Print"/);
  assert.match(pack, /if \(all && mode === "mono"\)/);
});
