import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../public/js/admin.js',import.meta.url),'utf8');
const c={};vm.createContext(c);vm.runInContext(src.slice(src.indexOf('  function loginSmsNote('),src.indexOf('  const loginSmsSending')),c);
test('changed contact shows current SMS destination separately from historical recipient',()=>{
 const note=c.loginSmsNote({phone:'01711111111',loginSms:{ok:true,phone:'01722222222'}});
 assert.ok(note.startsWith('এখন SMS পাঠালে যাবে: 01711111111।'));
 assert.ok(note.includes('আগেরবার আইডি ও PIN-এর SMS 01722222222'));
});
test('destination follows server student then guardian priority and normalizes numbers',()=>{
 assert.ok(c.loginSmsNote({phone:'+8801711111111'}).startsWith('এখন SMS পাঠালে যাবে: 01711111111।'));
 assert.ok(c.loginSmsNote({phone:'invalid',guardianPhone:'০১৭২২২২২২২২'}).startsWith('এখন SMS পাঠালে যাবে: 01722222222।'));
});
test('missing valid contacts does not present historical recipient as current destination',()=>{
 assert.ok(c.loginSmsNote({loginSms:{ok:true,phone:'01722222222'}}).startsWith('এখন SMS পাঠানোর জন্য সঠিক মোবাইল নম্বর নেই।'));
});
