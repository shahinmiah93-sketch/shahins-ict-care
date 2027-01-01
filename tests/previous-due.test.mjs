import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
function fixture() {
  const c = { db: { students: [{id:'270003'}], courses:[{id:'full',feeType:'once',name:'Full'}], enrollments:[{id:'full-enr',studentId:'270003',courseId:'full',fee:4200,discount:0}], payments:[{studentId:'270003',enrollmentId:'full-enr',amount:4200}] }, readBody:async r=>r, send:(_,status,data)=>({status,data}), str:v=>String(v??'').trim(), num:v=>Number(v)||0, uid:()=> 'due-enr', today:()=> '2026-12-01', fs:{copyFileSync(){}},path:{join:()=>''},DB_FILE:'db',BACKUPS:'backup',saveDb(){},writeJsonAtomic(){} };
  vm.createContext(c);
  vm.runInContext(source.slice(source.indexOf('function enrollmentDue('),source.indexOf('// ব্যাচ বদলালেও')),c);
  vm.runInContext(source.slice(source.indexOf('async function previousDueAction('),source.indexOf('async function sessionCourseFeeAction(')),c);
  return c;
}
const input={studentId:'270003',amount:1200,note:'পূর্বের বকেয়া',requestId:'one-request'};
test('separate once-only due preserves full course and payments, supports repayment', async()=>{
  const c=fixture(), course=JSON.stringify(c.db.enrollments[0]), payments=JSON.stringify(c.db.payments);
  assert.equal((await c.previousDueAction(input,{})).status,200);
  assert.equal(JSON.stringify(c.db.enrollments[0]),course);
  assert.equal(JSON.stringify(c.db.payments),payments);
  assert.equal(c.feeSummary(c.db.students[0]).balance,1200);
  c.today=()=> '2027-04-01';
  assert.equal(c.feeSummary(c.db.students[0]).balance,1200);
  const item=c.feeSummary(c.db.students[0]).items[1];
  assert.equal(item.monthly,false); assert.equal(item.course,'পূর্বের বকেয়া');
  c.db.payments.push({studentId:'270003',enrollmentId:'due-enr',amount:1200});
  assert.equal(c.feeSummary(c.db.students[0]).balance,0);
});
test('retries do not duplicate and conflicting or invalid requests fail',async()=>{
  const c=fixture(); await c.previousDueAction(input,{}); await c.previousDueAction(input,{});
  assert.equal(c.db.enrollments.length,2);
  assert.equal((await c.previousDueAction({...input,amount:1300},{})).status,409);
  for(const amount of [0,-1,NaN,Infinity,1.5]) assert.equal((await c.previousDueAction({...input,amount},{})).status,400);
  assert.equal((await c.previousDueAction({...input,studentId:'missing'},{})).status,404);
});
test('failed save rolls back the extra charge',async()=>{
  const c=fixture(); c.saveDb=()=>{throw Error('failed');};
  await assert.rejects(c.previousDueAction(input,{}));
  assert.equal(c.db.enrollments.length,1);
});
test('bulk commits only selected batch students atomically and retries are idempotent',async()=>{
  const c=fixture(); c.db.students[0].batchId='batch';
  c.db.students.push({id:'270004',batchId:'batch',status:'inactive'});
  let id=0; c.uid=()=>`new-${++id}`;
  const b={requestId:'bulk',batchId:'batch',note:'Old dues',entries:[{studentId:'270003',amount:1200},{studentId:'270004',amount:300}]};
  assert.equal((await c.previousDueAction(b,{})).data.count,2);
  assert.equal(c.feeSummary(c.db.students[0]).balance,1200);
  assert.equal(c.feeSummary(c.db.students[1]).balance,300);
  await c.previousDueAction({...b,entries:[...b.entries].reverse()},{});
  assert.equal(c.db.enrollments.length,3);
  assert.equal(new Set(c.db.enrollments.map(e=>e.id)).size,3);
});
test('bulk rejects invalid, duplicate, or wrong-batch rows without any partial charge',async()=>{
  const c=fixture(); c.db.students[0].batchId='batch'; c.db.students.push({id:'270004',batchId:'other'});
  const b={requestId:'bulk',batchId:'batch',note:'Old dues',entries:[{studentId:'270003',amount:1200},{studentId:'270004',amount:300}]};
  assert.equal((await c.previousDueAction(b,{})).status,409);
  c.db.students[1].batchId='batch'; b.entries[1].amount=-1;
  assert.equal((await c.previousDueAction(b,{})).status,400);
  b.entries[1]=b.entries[0]; assert.equal((await c.previousDueAction(b,{})).status,400);
  assert.equal(c.db.enrollments.length,1);
});

test('previous due accepts a blank or omitted optional note',async()=>{
  for(const note of ['',undefined]){const c=fixture();const r=await c.previousDueAction({...input,note},{});assert.equal(r.status,200);assert.equal(c.db.enrollments[1].note,'');assert.equal(c.feeSummary(c.db.students[0]).balance,1200);assert.equal((await c.previousDueAction({...input,note},{})).status,200);assert.equal(c.db.enrollments.length,2);}
});
