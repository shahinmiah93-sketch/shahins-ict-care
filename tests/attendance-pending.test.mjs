import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/js/admin.js',import.meta.url),'utf8');
test('pending attendance filter combines search, excludes inactive students and updates after marking',()=>{
 const make=(id,off=false)=>({dataset:{sid:id},hidden:false,classList:{contains:()=>off}});
 const list=[make('a'),make('b'),make('c'),make('off',true)],nodes={'#attQ':{value:''},'#attPendingEmpty':{}};
 const c={pendingOnly:true,marks:{a:'P',c:'L'},$:s=>nodes[s],$$:()=>list,rows:()=>list.filter(r=>r.dataset.sid!=='off'),studentById:id=>({id}),window:{SICStudentSearch:{match:(s,q)=>!q||s.id===q}}};
 vm.createContext(c);const start=source.indexOf('    const filterAttendanceRows =');const end=source.indexOf('    const summary =',start);vm.runInContext(source.slice(start,end)+';this.filter=filterAttendanceRows;',c);
 c.filter();assert.deepEqual(list.filter(r=>!r.hidden).map(r=>r.dataset.sid),['b']);
 nodes['#attQ'].value='a';c.filter();assert.equal(nodes['#attPendingEmpty'].hidden,false);
 nodes['#attQ'].value='';c.marks.b='A';c.filter();assert.equal(list.filter(r=>!r.hidden).length,0);assert.match(nodes['#attPendingEmpty'].textContent,/সবার হাজিরা/);
 c.pendingOnly=false;c.filter();assert.equal(list.filter(r=>!r.hidden).length,4);
});
test('saving incomplete attendance opens pending review without assigning present or saving',async()=>{
 const nodes={'#abSel':{value:'batch'},'#attQ':{value:'old search'},'#attProgress':{scrollIntoView(){}},'#attPendingOnly':{focus(){}}};let saves=0,draws=0;
 const c={marks:{a:'P'},pendingOnly:false,pendingSaveAttempt:false,rows:()=>['a','b'].map(id=>({dataset:{sid:id}})),$:s=>nodes[s],summary:()=>draws++,offDayInfo:()=>'',toast(){},confirm:()=>true,api:()=>saves++};vm.createContext(c);
 const a=source.indexOf('    $("#saveAtt").onclick = async () => {'),z=source.indexOf('      const tks =',a);const fn=source.slice(a,z).replace('    $("#saveAtt").onclick = async () => {','this.save=async()=>{')+'};';vm.runInContext(fn,c);await c.save();assert.equal(c.pendingOnly,true);assert.equal(c.pendingSaveAttempt,true);assert.equal(c.marks.b,undefined);assert.equal(saves,0);assert.equal(draws,1);assert.equal(nodes['#attQ'].value,'');
});
