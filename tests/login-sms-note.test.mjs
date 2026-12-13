import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../public/js/admin.js',import.meta.url),'utf8');
const c={};vm.createContext(c);vm.runInContext(src.slice(src.indexOf('  function loginSmsNote('),src.indexOf('  const loginSmsSending')),c);
test('changed contact shows current SMS destination separately from historical recipient',()=>{
 const note=c.loginSmsNote({phone:'01711111111',loginSms:{ok:true,phone:'01722222222'}});
 assert.equal(note,'আইডি ও PIN-এর SMS 01711111111 নম্বরে পাঠানো হবে।');
 assert.ok(!note.includes('01722222222'));
});
test('destination follows server student then guardian priority and normalizes numbers',()=>{
 assert.ok(c.loginSmsNote({phone:'+8801711111111'}).includes('SMS 01711111111 নম্বরে'));
 assert.ok(c.loginSmsNote({phone:'invalid',guardianPhone:'০১৭২২২২২২২২'}).includes('SMS 01722222222 নম্বরে'));
});
test('missing valid contacts does not present historical recipient as current destination',()=>{
 assert.ok(c.loginSmsNote({loginSms:{ok:true,phone:'01722222222'}}).startsWith('SMS পাঠানোর জন্য সঠিক মোবাইল নম্বর দিন।'));
});
