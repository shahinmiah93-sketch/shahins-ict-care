import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../public/js/admin.js',import.meta.url),'utf8');
test('indexed directory fees preserve cash and discount totals and refresh on reload',()=>{
 const c={DB:{payments:[{studentId:'s',enrollmentId:'e',amount:200,discount:50},{studentId:'other',amount:999},{studentId:'s',amount:100}]},mode:'offline',modeOf:()=> 'offline',courseById:()=>({})};vm.createContext(c);
 const start=src.indexOf('    let paymentSource, paymentsByStudent');vm.runInContext(src.slice(start,src.indexOf('    const linkedBatch',start))+';globalThis.calculate=scopedFees;',c);
 const student={id:'s',fees:{items:[{courseId:'c',enrollmentId:'e',due:1000}]}};
 assert.equal(c.calculate(student).balance,650);assert.equal(c.calculate(student).paid,300);
 c.DB.payments=[...c.DB.payments,{studentId:'s',enrollmentId:'e',amount:50}];assert.equal(c.calculate(student).balance,600);
});
