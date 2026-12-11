import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const helper=source.slice(source.indexOf('const AUTO_SMS_KEYS ='),source.indexOf('const SMS_BASE ='));
function setup(automation){const c={smsCfg:{automation}};vm.createContext(c);vm.runInContext(helper+'; globalThis.control={on:autoSmsOn,config:autoSmsConfig,keys:AUTO_SMS_KEYS,absence:autoAbsenceAllowed,allowed:autoSmsAllowed,rule:autoSmsRule,text:autoSmsText,phones:autoSmsPhones,window:autoSmsWindow};',c);return c;}
test('existing auto SMS defaults stay enabled, master pause overrides every type',()=>{const c=setup();for(const key of c.control.keys)assert.equal(c.control.on(key),true);c.smsCfg.automation={enabled:false};for(const key of c.control.keys)assert.equal(c.control.on(key),false);});
test('individual controls do not disable other automatic message types',()=>{const c=setup({enabled:true,absence:false,payment:false});assert.equal(c.control.on('absence'),false);assert.equal(c.control.on('payment'),false);assert.equal(c.control.on('admission'),true);assert.equal(c.control.config().absence,false);});
test('paused receipt automation returns without creating deliveries or sending SMS',async()=>{const c=setup({payment:false});c.smsOn=()=>true;c.autoSmsOn=c.control.on;let calls=0;c.sendSms=()=>{calls++;throw Error('must not send');};vm.runInContext(source.slice(source.indexOf('async function notifyPaymentReceipts('),source.indexOf('const receiptStudent ='))+';globalThis.notify=notifyPaymentReceipts;',c);await c.notify([{receiptToken:'test'}]);assert.equal(calls,0);});

test('absence session and batch exclusions combine with master control',()=>{
 const c=setup({enabled:true,absence:true,absenceScope:{sessions:{'HSC-27':false},batches:{'28-A':false}}});
 assert.equal(c.control.absence({session:'HSC-27',batchId:'27-A'}),false);
 assert.equal(c.control.absence({session:'HSC-28',batchId:'28-A'}),false);
 assert.equal(c.control.absence({session:'HSC-28',batchId:'28-B'}),true);
 c.smsCfg.automation.enabled=false;
 assert.equal(c.control.absence({session:'HSC-28',batchId:'28-B'}),false);
 assert.equal(c.control.absence(null),false);
});
test('legacy absence settings allow all sessions and batches',()=>{
 const c=setup();assert.equal(c.control.absence({session:'HSC-28',batchId:'28-A'}),true);
});

test('each SMS type has independent session and batch scope with legacy defaults',()=>{
 const c=setup({rules:{payment:{scope:{sessions:{'HSC-27':false},batches:{'28-A':false}}},admission:{scope:{sessions:{},batches:{}}}}});
 assert.equal(c.control.allowed('payment',{session:'HSC-27',batchId:'27-A'}),false);
 assert.equal(c.control.allowed('payment',{session:'HSC-28',batchId:'28-A'}),false);
 assert.equal(c.control.allowed('payment',{session:'HSC-28',batchId:'28-B'}),true);
 assert.equal(c.control.allowed('admission',{session:'HSC-27',batchId:'27-A'}),true);
});
test('custom templates substitute literal values and custom time windows are exclusive at end',()=>{
 const c=setup({rules:{absence:{template:'{নাম} ({আইডি}) - {তারিখ}',from:15,until:17}}});c.smsBrand=()=>"School";
 assert.equal(c.control.text('absence',{name:'A $& B',id:'27'}, {'তারিখ':'Friday'}),'A $& B (27) - Friday');
 assert.equal(c.control.window('absence',14),false);assert.equal(c.control.window('absence',15),true);assert.equal(c.control.window('absence',17),false);
});
test('recipient selection deduplicates and original login chooses first valid fallback',()=>{
 const c=setup({rules:{payment:{to:'both'},admission:{to:'original'}}});c.phoneOf=x=>String(x||'');
 assert.deepEqual(Array.from(c.control.phones('payment',{phone:'01700000000',guardianPhone:'01700000000'})),['01700000000']);
 assert.deepEqual(Array.from(c.control.phones('admission',{},['bad','01800000000'])),['01800000000']);
});

function ruleApi(){const c=setup({enabled:true,payment:false});c.readBody=async()=>c.payload;c.send=(_,code,body)=>({code,body});c.writeJsonAtomic=()=>{};c.SMS_FILE='mock';c.req={};c.res={};const a=source.indexOf('  if (p === "/api/admin/auto-sms-rule"'),b=source.indexOf('  if (p === "/api/admin/auto-sms"',a);vm.runInContext('globalThis.handle=async function(){const p="/api/admin/auto-sms-rule",m="POST",req={},res={};'+source.slice(a,b)+'};',c);return c;}
test('rule API rejects removing required login and receipt placeholders',async()=>{
 const c=ruleApi();c.payload={key:'admission',enabled:true,rule:{template:'Hello',to:'student',scope:{sessions:{},batches:{}}}};assert.equal((await c.handle()).code,400);
 c.payload={key:'payment',enabled:true,rule:{template:'Paid',to:'both',scope:{sessions:{},batches:{}}}};assert.equal((await c.handle()).code,400);
});
test('rule API validates schedule and saves one type without changing others',async()=>{
 const c=ruleApi();c.payload={key:'absence',enabled:false,rule:{template:'{নাম} {তারিখ}',to:'guardian',from:22,until:19,scope:{sessions:{},batches:{}}}};assert.equal((await c.handle()).code,400);
 c.payload.rule.from=18;c.payload.rule.until=21;assert.equal((await c.handle()).code,200);assert.equal(c.smsCfg.automation.payment,false);assert.equal(c.smsCfg.automation.absence,false);assert.equal(c.smsCfg.automation.rules.absence.from,18);
});
