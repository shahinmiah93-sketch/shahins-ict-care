import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../public/js/admin-books.js',import.meta.url),'utf8');
const search=fs.readFileSync(new URL('../public/js/student-search.js',import.meta.url),'utf8');
function setup(){
 const nodes={'#bkStudentMatches':{innerHTML:'',insertAdjacentHTML(_,v){this.innerHTML+=v;}},'#bkWho':{innerHTML:''},'[data-student-pick]':{value:''}};
 const data={students:[{id:'280001',name:'রহিম',nameEn:'Rahim',session:'HSC-28',batchId:'28-A',phone:'01711111111',guardianPhone:'01811111111'},{id:'280002',name:'রহিম আলী',session:'HSC-28',batchId:'28-B',phone:'01722222222'},{id:'270001',name:'রহিম',session:'HSC-27',batchId:'27-A'},{id:'280003',name:'রহিম',status:'inactive',session:'HSC-28'}],books:[],bookSales:[]};
 const ctx={window:{},U:{$:s=>nodes[s],esc:v=>String(v??''),bn:String,money:String,api:()=>{throw Error('must not save');},toast:()=>{},today:()=> '2026-12-11'}};vm.createContext(ctx);vm.runInContext(search,ctx);
 vm.runInContext(src.replace('  return function booksPage(c)', '  window.hooks={S,onInput,onClick,low,itemsHtml}; S.sale=blankSale(); return function booksPage(c)'),ctx);
 ctx.window.SICBooks({DB:data,batchName:id=>id,opt:()=>''});return {h:ctx.window.hooks,data,nodes};
}
const type=(h,q)=>h.onInput({target:{dataset:{studentQuery:''},value:q}});
test('book sale searches name and contacts, and does not silently pick ambiguous names',()=>{
 const {h,nodes}=setup();h.S.studentSession='HSC-28';type(h,'রহিম');assert.equal(h.S.sale.studentId,'');assert.match(nodes['#bkStudentMatches'].innerHTML,/280001/);assert.match(nodes['#bkStudentMatches'].innerHTML,/280002/);assert.doesNotMatch(nodes['#bkStudentMatches'].innerHTML,/270001|280003/);
 type(h,'০১৮১১১১১১১১');assert.match(nodes['#bkStudentMatches'].innerHTML,/280001/);assert.doesNotMatch(nodes['#bkStudentMatches'].innerHTML,/280002/);
});
test('exact ID selects student; editing search clears prior selection; explicit suggestion picks ID',()=>{
 const {h,nodes}=setup();type(h,'২৮০০০১');assert.equal(h.S.sale.studentId,'280001');type(h,'unmatched');assert.equal(h.S.sale.studentId,'');assert.equal(nodes['[data-student-pick]'].value,'');
 type(h,'রহিম');h.onClick({target:{closest:selector=>selector==='[data-book-student]'?{dataset:{bookStudent:'280002'}}:null}});assert.equal(h.S.sale.studentId,'280002');
});
test('stock zero is out of stock; low warning applies only to positive quantities',()=>{
 const {h,data}=setup();data.books=[{id:'book1',title:'ICT',kind:'book',price:400,stock:0,lowStock:5}];assert.equal(h.low(data.books[0]),false);assert.match(h.itemsHtml(),/স্টক শেষ/);assert.doesNotMatch(h.itemsHtml(),/কম আছে/);
 data.books[0].stock=2;assert.equal(h.low(data.books[0]),true);assert.match(h.itemsHtml(),/কম আছে/);
 data.books[0].stock=10;assert.equal(h.low(data.books[0]),false);assert.match(h.itemsHtml(),/স্টক আছে/);
});
