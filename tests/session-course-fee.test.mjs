import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const source=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
function fixture(){const c={crypto,db:{students:[{id:'a',session:'HSC-27',status:'inactive'},{id:'b',session:'HSC-28'}],courses:[{id:'full',name:'Full',feeType:'once'},{id:'monthly',feeType:'monthly'}],enrollments:[{id:'a-full',studentId:'a',courseId:'full',fee:5000,discount:0},{id:'b-full',studentId:'b',courseId:'full',fee:5000},{id:'a-monthly',studentId:'a',courseId:'monthly',fee:800}],payments:[{studentId:'a',amount:2000}]},readBody:async r=>r,send:(_,status,data)=>({status,data}),str:v=>String(v??''),num:v=>Number(v)||0,enrollmentDue:e=>({due:e.fee-(e.discount||0)}),fs:{copyFileSync(){}},path:{join:()=>''},DB_FILE:'db',BACKUPS:'backup',saveDb(){},writeJsonAtomic(){}};vm.createContext(c);vm.runInContext(source.slice(source.indexOf('async function sessionCourseFeeAction'),source.indexOf('async function enrollmentDiscountAction')),c);return c;}
test('preview does not mutate; commit includes inactive, isolates session/course and preserves payments',async()=>{const c=fixture(),input={session:'HSC-27',courseId:'full',fee:4200};const before=JSON.stringify(c.db.payments);const p=await c.sessionCourseFeeAction(input,{});assert.equal(p.data.students,1);assert.equal(c.db.enrollments[0].fee,5000);assert.equal((await c.sessionCourseFeeAction({...input,commit:true,token:p.data.token},{})).status,200);assert.equal(c.db.enrollments[0].fee,4200);assert.equal(c.db.enrollments[1].fee,5000);assert.equal(c.db.enrollments[2].fee,800);assert.equal(JSON.stringify(c.db.payments),before);});
test('stale previews rejected; monthly course supported',async()=>{const c=fixture(),input={session:'HSC-27',courseId:'full',fee:4200};assert.equal((await c.sessionCourseFeeAction({...input,courseId:'monthly'},{})).status,200);const p=await c.sessionCourseFeeAction(input,{});c.db.enrollments[0].fee=4500;assert.equal((await c.sessionCourseFeeAction({...input,commit:true,token:p.data.token},{})).status,409);});
test('session rule is persisted for future admissions without changing base fee',async()=>{const c=fixture(),input={session:'HSC-27',courseId:'full',fee:4200};const p=await c.sessionCourseFeeAction(input,{});await c.sessionCourseFeeAction({...input,commit:true,token:p.data.token},{});assert.equal(c.db.courses[0].sessionFees['HSC-27'],4200);const start=source.indexOf('function moduleFee('),end=source.indexOf('const monthsBetween',start);vm.runInContext(source.slice(start,end),c);assert.equal(c.moduleFee({feeType:'once',fee:5000,sessionFees:{'HSC-27':4200}},[],'HSC-27'),4200);assert.equal(c.moduleFee({feeType:'once',fee:5000,sessionFees:{'HSC-27':4200}},[],'HSC-28'),5000);});
test('monthly session fee updates rate, computes accumulated charges and keeps receipts',async()=>{
 const c=fixture();c.enrollmentDue=e=>({due:(e.fee-(e.discount||0))*3});
 const input={session:'HSC-27',courseId:'monthly',fee:900}, p=await c.sessionCourseFeeAction(input,{});
 assert.equal(p.data.monthly,true);assert.equal(p.data.after,2700);
 await c.sessionCourseFeeAction({...input,commit:true,token:p.data.token},{});
 assert.equal(c.db.enrollments[2].fee,900);assert.equal(c.db.courses[1].sessionFees['HSC-27'],900);
 const i=source.indexOf('function monthlyFeeFor('),j=source.indexOf('// The stopping',i);vm.runInContext(source.slice(i,j),c);
 assert.equal(c.monthlyFeeFor({monthlyFees:[{from:'2026-01',fee:800}],sessionFees:{'HSC-27':900}},{studentId:'a',fee:1000},'2026-12'),900);
 assert.equal(c.moduleFee?.({}) ?? 0,0);
});
