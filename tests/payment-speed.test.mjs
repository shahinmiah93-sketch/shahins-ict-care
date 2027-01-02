import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('server.mjs');
test('saving a payment or handing over a book never waits for the SMS gateway', () => {
  assert.doesNotMatch(src, /await notifyPaymentReceipts/);
  assert.equal(src.match(/inBackground\(notifyPaymentReceipts\(/g).length, 2);
  assert.doesNotMatch(src, /await smsBookBooking\([^)]*"book(?:Booking|Delivery)"/);
  const worker = read('cloudflare/src/worker.mjs'), build = read('cloudflare/scripts/build.mjs');
  assert.doesNotMatch(worker, /await this\.app\.settle\(\)/); assert.match(worker, /this\.ctx\.waitUntil\(rest\)/);
  assert.equal(worker.match(/this\.app\?\.retire\(\); this\.app = null;/g).length, 2); assert.match(build, /if \(retired\) return;/);
});
test('the shared attendance index gives exactly the same fees', () => {
  const student = { id: 's1', batchId: 'b1', status: 'active', pauses: [] }, other = { ...student, id: 's2', status: 'inactive', pauses: [{ from: '2026-12-24' }] };
  const attendance = {}; for (const d of ['2026-11-02', '2026-11-04', '2026-12-05', '2026-12-07', '2026-12-16', '2026-12-21', '2027-01-02']) for (const b of ['b1', 'b2']) attendance[`${d}|${b}`] = { s1: b === 'b1' || d < '2026-12' ? 'P' : 'A', s2: d > '2026-12-10' ? 'A' : 'P' };
  const ctx = { db: { students: [student, other], enrollments: ['s1', 's2'].map((studentId) => ({ id: 'e' + studentId, studentId, courseId: 'c1', fee: 1000, discount: 0, startDate: '2026-10-05', status: 'active' })), payments: [], courses: [{ id: 'c1', feeType: 'monthly' }], batches: [{ id: 'b1', days: 'শনি, সোম, বুধ' }], closures: [{ batchIds: ['b1'], from: '2026-12-23', to: '2026-12-24', reason: 'x' }], attendance }, Date, num: (v) => Number(v) || 0, today: () => '2027-01-02', saveDb() {} };
  vm.createContext(ctx);
  vm.runInContext(src.slice(src.indexOf('function moduleFee('), src.indexOf('// ব্যাচ বদলালেও আগের হাজিরা')) + ';this.sum=feeSummary;this.index=presentIndex;', ctx);
  const present = ctx.index();
  for (const s of [student, other]) { const a = JSON.stringify(ctx.sum(s)); assert.equal(a, JSON.stringify(ctx.sum(s, { present }))); assert.match(a, /ডিসেম্বর/); }
});
test('page-only styles are off until their page opens', () => {
  const html = read('public/admin.html');
  for (const f of ['page-exams', 'page-lists', 'page-setup']) { assert.match(html, new RegExp(`/css/${f}\\.css[^>]+data-pages="[^"]+" media="not all"`)); assert.match(read(`public/css/${f}.css`), /:has\(/); }
  assert.match(read('public/js/admin.js'), /link\[data-pages\]/);
  assert.match(read('public/css/mobile-align.css'), /\.tbl-wrap:has\(#bbRows\)/); // ব্লাড ব্যাংক
});
