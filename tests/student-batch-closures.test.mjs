import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync('server.mjs','utf8');
test('closures include only scheduled days for each student batch, excluding other batches and hidden notices',()=>{
 const c={db:{batches:[{id:'sun',days:'রবি, মঙ্গল, বৃহস্পতি'},{id:'sat',days:'শনি, সোম, বুধ'}],closures:[{batchIds:['sun','sat'],from:'2026-12-23',to:'2026-12-24',reason:'Exam'},{batchIds:['other'],from:'2026-12-20',to:'2026-12-29'},{batchIds:['sun'],from:'2026-12-25',to:'2026-12-27',noticeFrom:'2026-12-24'}]},today:()=> '2026-12-22'};vm.createContext(c);vm.runInContext(source.slice(source.indexOf('const WEEKDAYS ='),source.indexOf('// ভর্তির মাসে ব্যাচের মোট ক্লাস')),c);
 const sun=c.studentBatchClosures({batchId:'sun'}),sat=c.studentBatchClosures({batchId:'sat'});assert.deepEqual(JSON.parse(JSON.stringify(sun[0].dates)),['2026-12-24']);assert.equal(sun[0].from,'2026-12-24');assert.deepEqual(JSON.parse(JSON.stringify(sat[0].dates)),['2026-12-23']);assert.equal(sun.length,1);assert.equal(c.studentBatchClosures({batchId:'missing'}).length,0);
 c.db.closures=[{batchIds:['sun'],from:'2026-12-23',to:'2026-12-23'}];assert.equal(c.studentBatchClosures({batchId:'sun'}).length,0);
 c.db.closures=[{batchIds:['sun'],from:'2026-12-20',to:'2026-12-29'}];assert.deepEqual(JSON.parse(JSON.stringify(c.studentBatchClosures({batchId:'sun'})[0].dates)),['2026-12-20','2026-12-22','2026-12-24','2026-12-27','2026-12-29']);
});
test('a closure notice waits for its chosen time on the chosen day',()=>{
 let now='2026-12-22T19:59';
 const c={db:{batches:[{id:'sun',days:'রবি, মঙ্গল, বৃহস্পতি'}],closures:[{batchIds:['sun'],from:'2026-12-24',to:'2026-12-27',noticeFrom:'2026-12-22',noticeTime:'20:00'}]},today:()=>now.slice(0,10),nowLocal:()=>now};vm.createContext(c);vm.runInContext(source.slice(source.indexOf('const WEEKDAYS ='),source.indexOf('// ভর্তির মাসে ব্যাচের মোট ক্লাস')),c);
 const count=()=>c.studentBatchClosures({batchId:'sun'}).length;
 assert.equal(count(),0);now='2026-12-22T20:00';assert.equal(count(),1);now='2026-12-23T07:00';assert.equal(count(),1);now='2026-12-21T23:00';assert.equal(count(),0);
 now='2026-12-22T00:00';c.db.closures[0].noticeTime='';assert.equal(count(),1);
});
