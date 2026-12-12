import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../public/js/admin-dues.js', import.meta.url), 'utf8');
test('due SMS badge calculates today once per student and excludes other messages', () => {
  const start = source.indexOf('  const smsChip =');
  const end = source.indexOf('\n', start);
  let dateReads = 0;
  const logs = Array.from({length:3200}, () => ({ok:true,date:'2026-12-11',filter:'Panel',text:'— 280001'}));
  logs.push({ok:true,date:'2026-12-12',filter:'CallDue',text:'ফি — 280001'});
  const context = {DB:()=>({smsLog:logs}),today:()=>{dateReads++;return '2026-12-12';}};
  vm.createContext(context);
  vm.runInContext(source.slice(start,end) + ';globalThis.badge=smsChip;',context);
  assert.match(context.badge({id:'280001'}),/আজ SMS গেছে/);
  assert.equal(dateReads,1);
  assert.equal(context.badge({id:'280002'}),'');
  assert.equal(dateReads,2);
});
