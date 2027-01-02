import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const src=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const part=src.slice(src.indexOf('const OWNER_EMAIL ='),src.indexOf('const normEmail ='));
function fixture({mail=true,sms=true,failedSms=false}={}){
 let disk, emailCode, smsCode;const env=mail?{RESEND_API_KEY:'test',SECURITY_EMAIL_FROM:'security@example.test'}:{};
 const c={process:{env},path:{join:(...p)=>p.join('/')},DATA:'test',readJson:()=>({enabled:false,challenges:{},sent:[]}),writeJsonAtomic:(_p,v)=>{disk=JSON.parse(JSON.stringify(v));},crypto,Date,AbortSignal,tokenKey:s=>crypto.createHash('sha256').update(s).digest('hex'),sameHash:(a,b)=>a===b,str:(s,n)=>String(s||'').slice(0,n),enDigits:s=>s.replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)),clientIp:r=>r.ip,getLogin:r=>r.session?{key:r.session}:null,smsOn:()=>sms,saveDb:()=>{},sendSms:async(phone,text)=>{assert.equal(phone,'01749105902');smsCode=text.match(/OTP: (\d{6})/)[1];if(failedSms)throw Error('failed');},fetch:async(_url,o)=>{const b=JSON.parse(o.body);assert.equal(b.to[0],'shahin.miah93@gmail.com');emailCode=b.text.match(/code: (\d{6})/)[1];return {ok:true};}};
 vm.createContext(c);vm.runInContext(part+';this.start=ownerStart;this.verify=ownerVerify;this.consume=consumeDeleteVerification;',c);
 return {c,req:{session:'a',ip:'1',headers:{cookie:'sic_verify='+'a'.repeat(48)}},email:()=>emailCode,sms:()=>smsCode,disk:()=>disk};
}
test('delete requires email then SMS, bound to session, single use',async()=>{
 const f=fixture(),{c,req}=f;const r=await c.start(req,'delete');assert.equal(r.stage,'email');assert.throws(()=>c.consume(req,r.challenge));
 await assert.rejects(c.verify({session:'b'}, {challenge:r.challenge,code:f.email()}));
 assert.equal((await c.verify(req,{challenge:r.challenge,code:f.email()})).stage,'sms');assert.throws(()=>c.consume(req,r.challenge));
 assert.equal((await c.verify(req,{challenge:r.challenge,code:f.sms()})).stage,'done');c.consume(req,r.challenge);assert.throws(()=>c.consume(req,r.challenge));
 assert.ok(!JSON.stringify(f.disk()).includes(f.email()));
});
test('login OTP never grants deletion and is consumed',async()=>{
 const f=fixture();let r=await f.c.start(f.req,'login');await f.c.verify(f.req,{challenge:r.challenge,code:f.email()});
 assert.equal((await f.c.verify(f.req,{challenge:r.challenge,code:f.sms()})).login,true);assert.throws(()=>f.c.consume(f.req,r.challenge));await assert.rejects(f.c.verify(f.req,{challenge:r.challenge,code:f.sms()}));
});
test('activation enabled only after both channels',async()=>{
 const f=fixture();const r=await f.c.start(f.req,'activate');await f.c.verify(f.req,{challenge:r.challenge,code:f.email()});assert.equal(f.disk().enabled,false);await f.c.verify(f.req,{challenge:r.challenge,code:f.sms()});assert.equal(f.disk().enabled,true);
});
test('five incorrect codes invalidate challenge',async()=>{const f=fixture();const r=await f.c.start(f.req,'delete');for(let i=0;i<5;i++)await assert.rejects(f.c.verify(f.req,{challenge:r.challenge,code:'000000'}));await assert.rejects(f.c.verify(f.req,{challenge:r.challenge,code:f.email()}));});
test('missing providers and SMS failure fail closed',async()=>{
 for(const config of [{mail:false},{sms:false}]){const f=fixture(config);await assert.rejects(f.c.start(f.req,'delete'));}
 const f=fixture({failedSms:true});const r=await f.c.start(f.req,'delete');await assert.rejects(f.c.verify(f.req,{challenge:r.challenge,code:f.email()}));assert.throws(()=>f.c.consume(f.req,r.challenge));
});
test('resend is rate limited and expiry rejects codes',async()=>{
 const f=fixture();const r=await f.c.start(f.req,'delete');await assert.rejects(f.c.start(f.req,'delete'));
 vm.runInContext('for(const c of Object.values(ownerSecurity.challenges))c.exp=0;',f.c);
 await assert.rejects(f.c.verify(f.req,{challenge:r.challenge,code:f.email()}));
});
test('delete authorization occurs before any backup or removal; MFA verify route before admin guard',()=>{
 const start=src.indexOf('if (p === "/api/admin/clear-sample"');const block=src.slice(start,start+500);assert.ok(block.indexOf('consumeDeleteVerification')<block.indexOf('fs.copyFileSync'));
 assert.ok(src.indexOf('p === "/api/admin/security/verify"')<src.indexOf('if (ADMIN_LOCK && !getLogin(req, "admin", res))'));
 assert.ok(src.indexOf('p === "/api/admin/security/start"')>src.indexOf('if (ADMIN_LOCK && !getLogin(req, "admin", res))'));
});

test('login code survives an IP change but only works in the browser that started it',async()=>{
 const c={crypto,clientIp:()=>{throw Error('IP must not be used');},getLogin:()=>null};vm.createContext(c);
 const from=src.indexOf('const ownerBound ='),to=src.indexOf('async function ownerStart');vm.runInContext(src.slice(from,to)+';this.bound=ownerBound;this.browser=ownerBrowser;',c);
 let cookie;const start={headers:{}};c.browser(start,{secureCookie:true,setHeader:(_k,v)=>{cookie=v;}});
 assert.match(cookie,/^sic_verify=[a-f0-9]{48}; HttpOnly; SameSite=Strict/);assert.match(cookie,/; Secure$/);
 const mine=c.bound(start,'login');assert.equal(c.bound({headers:{cookie:'a=1; '+cookie.split(';')[0]}},'login'),mine);
 assert.notEqual(c.bound({headers:{}},'login'),mine);assert.notEqual(c.bound({headers:{cookie:'sic_verify='+'0'.repeat(48)}},'login'),mine);
 const route=src.indexOf('ownerStart(req,"login")');assert.ok(src.slice(route-120,route).includes('ownerBrowser(req,res)'));
});
test('a lost reply or a failed SMS does not burn the correct email code',async()=>{
 const f=fixture();let r=await f.c.start(f.req,'delete');const code=f.email();
 assert.equal((await f.c.verify(f.req,{challenge:r.challenge,code})).stage,'sms');const first=f.sms();
 for(let i=0;i<7;i++)assert.equal((await f.c.verify(f.req,{challenge:r.challenge,code})).stage,'sms');assert.equal(f.sms(),first);
 assert.equal((await f.c.verify(f.req,{challenge:r.challenge,code:first})).stage,'done');
 const g=fixture({failedSms:true});r=await g.c.start(g.req,'delete');
 for(let i=0;i<4;i++)await assert.rejects(g.c.verify(g.req,{challenge:r.challenge,code:g.email()}),e=>e.status===502);
 await assert.rejects(g.c.verify(g.req,{challenge:r.challenge,code:g.email()}));await assert.rejects(g.c.verify(g.req,{challenge:r.challenge,code:g.email()}),e=>e.status===401);
});
