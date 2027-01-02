import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const start = src.indexOf('const dropZeroParts'), code = src.slice(start, src.indexOf('\n', src.indexOf('const autoSmsText =')));
const tags = JSON.parse(/progress:\{.*?tags:(\[[^\]]+\])/.exec(src)[1]);
const T = 'অভিভাবক, {নাম} {মোটক্লাস}টির মধ্যে {উপস্থিত}টিতে ছিল, {মোটপড়া} দিনের মধ্যে {পেরেছে} দিন পেরেছে এবং {মোটকাজ}টির মধ্যে {কাজকরেছে}টি করেছে। ধন্যবাদ। — Sir';
function sms(lessons, lessonsDone, work, workDone, template = T, key = 'progress') {
  const c = { smsBrand: () => 'x', autoSmsRule: () => ({ template }) };
  vm.createContext(c); vm.runInContext(code + ';this.f=autoSmsText', c);
  const bn = (x) => x.toLocaleString('bn-BD');
  return c.f(key, { name: 'Rahim' }, Object.fromEntries([12, 10, 2, lessons, lessonsDone, work, workDone].map((v, i) => [tags[i + 3], bn(v)])));
}
test('parts with a zero total are left out and the sentence still reads well', () => {
  assert.equal(sms(11, 10, 5, 4), 'অভিভাবক, Rahim ১২টির মধ্যে ১০টিতে ছিল, ১১ দিনের মধ্যে ১০ দিন পেরেছে এবং ৫টির মধ্যে ৪টি করেছে। ধন্যবাদ। — Sir');
  assert.equal(sms(0, 0, 5, 4), 'অভিভাবক, Rahim ১২টির মধ্যে ১০টিতে ছিল এবং ৫টির মধ্যে ৪টি করেছে। ধন্যবাদ। — Sir');
  assert.equal(sms(11, 10, 0, 0), 'অভিভাবক, Rahim ১২টির মধ্যে ১০টিতে ছিল এবং ১১ দিনের মধ্যে ১০ দিন পেরেছে। ধন্যবাদ। — Sir');
  assert.equal(sms(0, 0, 0, 0), 'অভিভাবক, Rahim ১২টির মধ্যে ১০টিতে ছিল। ধন্যবাদ। — Sir');
});
test('lessons given but none done still reach the guardian', () => assert.match(sms(5, 0, 5, 0), /৫ দিনের মধ্যে ০ দিন পেরেছে এবং ৫টির মধ্যে ০টি করেছে/));
test('a whole sentence about a zero total goes away; other messages are untouched', () => {
  assert.equal(sms(0, 0, 5, 4, '{নাম} ভালো আছে। পড়া {মোটপড়া} দিন। কাজ {মোটকাজ}টি।'), 'Rahim ভালো আছে। কাজ ৫টি।');
  assert.match(sms(0, 0, 0, 0, T, 'payment'), /০ দিনের মধ্যে ০ দিন/);
});
