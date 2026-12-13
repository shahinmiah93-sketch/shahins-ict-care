import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
function fixture(allowed=true){
 const sent=[];const c={phoneOf:v=>String(v || "").replace(/^\+?88/, ""),autoSmsPhones:(_key,s)=>[s.phone,s.guardianPhone].filter(Boolean),autoSmsAllowed:()=>allowed,autoSmsText:()=> 'ID/PIN',smsLogin:async(_s,text,log,phones)=>{sent.push(...phones);return {ok:true,phone:phones[0]};},saveDb:()=>{}};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('async function smsChangedStudentContact('),source.indexOf('const smsLearnerLogin =')),c);return {c,sent};
}
test('only new configured recipient receives login SMS after contact changes',async()=>{
 const {c,sent}=fixture();const s={id:'s',phone:'01711111111',guardianPhone:'01733333333'};
 await c.smsChangedStudentContact(s,{phone:'01722222222',guardianPhone:'01733333333'});
 assert.deepEqual(sent,['01711111111']);assert.equal(s.loginSms.phone,'01711111111');
});
test('unchanged contacts and disabled auto SMS do not send',async()=>{
 for(const allowed of [true,false]){const {c,sent}=fixture(allowed);await c.smsChangedStudentContact({phone:'01711111111'},{phone:allowed?'01711111111':'01722222222'});assert.equal(sent.length,0);}
});

test('guardian replacement sends only to new guardian, regardless of unchanged student recipient',async()=>{
 const {c,sent}=fixture();await c.smsChangedStudentContact({phone:'01711111111',guardianPhone:'01744444444'},{phone:'01711111111',guardianPhone:'01733333333'});
 assert.deepEqual(sent,['01744444444']);
});
