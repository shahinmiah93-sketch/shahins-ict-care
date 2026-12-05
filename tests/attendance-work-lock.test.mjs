import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('server.mjs','utf8');
const start=source.indexOf('  if (p === "/api/admin/attendance" && m === "POST")'), end=source.indexOf('  // একজন শিক্ষার্থীর আজকের হাজিরা',start);
async function run(workEnabled,homework=[],ticks={}){
 const c={p:'/api/admin/attendance',m:'POST',req:{},res:{},readBody:async()=>({date:'2026-12-05',batchId:'b',marks:{a:'P',b:'P',c:'A'},ticks,workEnabled}),str:String,send:(_,status,data)=>({status,data}),saveDb(){},uid:()=> 'new',db:{batches:[{id:'b',session:'HSC-27'}],students:['a','b','c'].map(id=>({id,batchId:'b'})),attendance:{},homework}};
 vm.createContext(c); await vm.runInContext('(async()=>{'+source.slice(start,end)+'})()',c);return c.db;
}
test('unassigned locked work creates no failed assessments',async()=>{assert.equal((await run({hw:false,lesson:false})).homework.length,0)});
test('manual unlock persists assessment even without any successful student',async()=>{const d=await run({hw:true,lesson:false});assert.equal(d.homework.length,1);assert.equal(d.homework[0].kind,'homework');assert.equal(d.homework[0].checks.a,'not');assert.equal(d.homework[0].checks.b,'not');assert.equal(d.homework[0].checks.c,'absent')});
test('unlock marks one done and other present students not',async()=>{const d=await run({hw:false,lesson:true},[],{a:{lesson:true}});assert.equal(d.homework[0].checks.a,'done');assert.equal(d.homework[0].checks.b,'not')});
test('assigned work remains assessable and separate kinds stay independent',async()=>{const d=await run({hw:true,lesson:false},[{id:'given',kind:'homework',session:'HSC-27',batchIds:['b'],dueDate:'2026-12-05',checks:{}}],{a:{hw:true}});assert.equal(d.homework.length,1);assert.equal(d.homework[0].checks.a,'done');assert.equal(d.homework[0].checks.b,'not')});
test('turning off removes assessment checks and can be enabled again',async()=>{
 const rec={id:'given',kind:'homework',session:'HSC-27',batchIds:['b','other'],dueDate:'2026-12-05',checks:{a:'done',b:'not',other:'done'}};
 const off=await run({hw:false,lesson:false},[rec]);assert.equal(off.homework[0].disabledBatches.includes('b'),true);assert.equal(off.homework[0].checks.a,undefined);assert.equal(off.homework[0].checks.other,'done');
 const on=await run({hw:true,lesson:false},off.homework,{a:{hw:true}});assert.equal(on.homework[0].disabledBatches.includes('b'),false);assert.equal(on.homework[0].checks.a,'done');assert.equal(on.homework[0].checks.b,'not');
});
