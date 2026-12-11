import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const helper=source.slice(source.indexOf('const AUTO_SMS_KEYS ='),source.indexOf('const SMS_BASE ='));
function setup(automation){const c={smsCfg:{automation}};vm.createContext(c);vm.runInContext(helper+'; globalThis.control={on:autoSmsOn,config:autoSmsConfig,keys:AUTO_SMS_KEYS,absence:autoAbsenceAllowed};',c);return c;}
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
