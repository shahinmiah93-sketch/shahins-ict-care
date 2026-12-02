import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const admin = fs.readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8');
const i = admin.indexOf('$("#bpCard").onclick'), card = admin.slice(i, admin.indexOf('w.document.close();', i));
assert.ok(i > 0 && card.length > 1000, 'salary card block must be present');

test('Salary card says পাওনা, not দেনা', () => {
  assert.match(card, /পূর্বের পাওনা/); assert.match(card, /মোট পাওনা/);
  assert.doesNotMatch(card, /দেনা/);
});
test('Logo is lifted so its "শাহিন\'স" wordmark sits on the same line as the institute name', () => {
  assert.match(card, /\.hd\{[^}]*display:flex;align-items:flex-start/);
  assert.match(card, /\.hd img\{[^}]*height:10\.5mm[^}]*margin-top:-2\.7mm/);
});
test('Institute name is Hind Siliguri; address, fee-rule box are black; info labels are bold', () => {
  assert.match(card, /\.org b\{[^}]*'Hind Siliguri'/);
  assert.doesNotMatch(card, /Noto Serif/);
  assert.match(card, /\.org small\{[^}]*color:#000/);
  assert.match(card, /\.nt-p,\.nt-p \*\{color:#000!important\}/);
  assert.match(card, /\.info i\{[^}]*color:#000;font-weight:700/);
});
import vm from 'node:vm';
test('Paid cards show paid notice and signature; outstanding cards retain reminder', () => {
  const logic = card.slice(card.indexOf('        const payments'), card.indexOf('        const stat'));
  const run = (monthly, due, amount, discount = 0) => vm.runInNewContext(logic + ';({isPaid,message,paidAmount,paymentDiscount,cardBalance,paymentSummary})', {
    monthly, T: {due}, it: {enrollmentId:'e1',due:4200}, s: {id:'test',fees:{items:[{}],balance:0}},
    DB: {payments:[{studentId:'test',enrollmentId:'e1',amount,discount}]}, cardNote:'reminder', money: v => String(v)
  });
  assert.equal(run(false,0,4200).isPaid,true);
  assert.match(run(false,0,4200).message,/Paid/);
  assert.equal(run(false,0,4000).message,'reminder');
  assert.equal(run(false,0,4000).paidAmount,4000);
  assert.equal(run(false,0,4000).cardBalance,200);
  assert.match(run(false,0,4000).paymentSummary,/মোট জমা/);
  assert.match(run(false,0,4000).paymentSummary,/বকেয়া/);
  assert.equal(run(false,0,4000,200).isPaid,true);
  assert.equal(run(true,0,0).isPaid,true);
  assert.equal(run(true,50,0).isPaid,false);
  assert.match(card, /\$\{isPaid \? `<img class="card-signature"/);
});
