import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../public/js/admin.js',import.meta.url),'utf8');
const form=src.slice(src.indexOf('  function paymentForm('),src.indexOf('  // ---------- ব্লাড ব্যাংক'));
function fixture(value,touched){
 const handlers={};
 const c={amt:{value},touched,monthInput:{addEventListener:(event,fn)=>handlers[event]=fn},info:()=>{if(!c.amt.value&&!c.touched)c.amt.value='800';}};
 vm.createContext(c);
 vm.runInContext(form.match(/monthInput.addEventListener\("change", [^\n]+/)[0],c);
 return {c,change:handlers.change};
}
test('changing fee month preserves manually entered amount, zero and cleared input',()=>{
 for(const value of ['4200','0','']){const {c,change}=fixture(value,true);change();assert.equal(c.amt.value,value);}
});
test('changing fee month refreshes automatic amount until user edits it',()=>{
 const {c,change}=fixture('1000',false);change();assert.equal(c.amt.value,'800');
});
test('automatic defaults do not refill an amount deliberately cleared by user',()=>{
 assert.match(form,/if \(s && !amt.value && !touched\)/);
});
