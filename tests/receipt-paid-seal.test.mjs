import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for (const file of ['public/js/admin.js','server.mjs']) test(file+' seals only known fully settled balances',()=>{
 const src=fs.readFileSync(file,'utf8'), start=src.indexOf('function receiptHtml(p)'), end=src.indexOf(file.includes('admin.js')?'function printReceipts':'const receiptEscape',start);
 let student;
 const ctx={studentById:()=>student,receiptStudent:()=>student,DB:{enrollments:[],settings:{}},db:{enrollments:[],settings:{},batches:[]},location:{origin:'https://example.com'},feeCoverage:()=>null,receiptCoverage:()=>'',receiptCode:()=> 'R1',paymentCode:()=> 'R1',esc:String,receiptEscape:String,money:String,receiptMoney:String,batchName:()=>'',batchLabel:()=>'',U:{date:String},receiptDate:String};vm.createContext(ctx);vm.runInContext(src.slice(start,end),ctx);
 for(const [fees,expected] of [[{balance:0},true],[{balance:-50},true],[{balance:1},false],[undefined,false],[{balance:'invalid'},false]]) {student={name:'Test',fees};assert.equal(ctx.receiptHtml({studentId:'s',amount:100,date:'2026-12-12'}).includes('class="full-paid-seal"'),expected);}
});
