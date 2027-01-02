// অ্যাডমিন → সেটআপ → সেটিংস → "SMS খরচের হিসাব": কোন তারিখ থেকে কোন তারিখ (বা আজ / এই মাস / গত মাস / বছর) পর্যন্ত কয়টা SMS গেল, কত টাকা খরচ।
// তথ্য আসে SMS খাতা (smsLog) থেকে — গেটওয়ে হয়ে যাওয়া প্রতিটা SMS-এর একটা করে লেখা। খরচ = SMS-এর অংশ × প্রতি SMS-এর দাম (দাম নিজে বসাতে হয়)।
// বাংলা SMS-এ ৭০ অক্ষরে ১ অংশ (বড় হলে ৬৭-তে ১), ইংরেজিতে ১৬০ (বড় হলে ১৫৩-এ ১); এখন থেকে প্রতিটা লেখায় আসল অংশ জমা থাকে, আগের লেখায় ধরনভেদে আনুমানিক অংশ ধরা হয়।
window.SICSmsCost = function (X) {
  "use strict";
  const { $, esc, bn, api, toast } = U;
  const DB = () => X.DB;
  const KINDS = { OTP: "OTP (যাচাই কোড)", "ID/PIN": "ভর্তির আইডি / PIN", Book: "বইয়ের অর্ডার", Fee: "মাসের ১ তারিখের বকেয়া", DueManual: "বকেয়া SMS তালিকা", CallDue: "বকেয়া কল তালিকা", Absent: "অনুপস্থিতি (সন্ধ্যার অটো)", CallAbsent: "অনুপস্থিতি কল তালিকা", Monthly: "মাসের অগ্রগতি", Birthday: "জন্মদিনের শুভেচ্ছা", Panel: "SMS প্যানেল — নিজের বার্তা", Result: "পরীক্ষার ফলাফল" };
  // পুরোনো লেখায় অংশ জমা নেই — ধরন দেখে আনুমানিক (বাংলা ছোট বার্তা ≈২)
  const EST = { Fee: 2, DueManual: 2, CallDue: 2, Absent: 2, CallAbsent: 2, Monthly: 3, Birthday: 2, Panel: 2, Result: 2 };
  const parts = (t) => { const n = [...String(t || "")].length, uni = /[^\x00-\x7f]/.test(t || ""); return !n ? 1 : uni ? (n <= 70 ? 1 : Math.ceil(n / 67)) : n <= 160 ? 1 : Math.ceil(n / 153); };
  // তিনটা মেনু, প্রতিটার নিজের আলাদা সময়; পাতা আবার আঁকা হলেও বাছাই থাকে
  const TABS = { cost: "খরচ", retry: "ব্যর্থ SMS", recharge: "রিচার্জ" };
  const ICONS = { // মেনুর আইকন
    cost: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    retry: '<path d="M20 11a8 8 0 1 0-2.3 6.2"/><path d="M20 4v7h-7"/>',
    recharge: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M12 13v4M10 15h4"/>' };
  const S = window.SICSmsCost.state || (window.SICSmsCost.state = { tab: "cost", view: "day", rate: null, span: {} });
  const within = (key, date) => { const { from, to } = S.span[key]; return (!from || date >= from) && (!to || date <= to); };
  let box = null, retryRows=null, retrySending=false;
  const pane = (key) => box.querySelector(`[data-sc-pane="${key}"]`);
  async function loadRetries(){try{retryRows=(await api('/api/admin/sms/retry')).rows||[];}catch(e){retryRows=retryRows||[];toast(e.message,true);}drawRetries();drawMenu();}
  function drawRetries(){
    const el=box?.querySelector('#scRetry');if(!el)return;
    const all=retryRows||[],rows=all.filter(r=>within('retry',r.date)).sort((x,y)=>String(y.date).localeCompare(String(x.date))),can=rows.filter(r=>r.available).length;
    if(!retryRows){el.innerHTML='<p class="empty">ব্যর্থ SMS আনা হচ্ছে…</p>';return;}
    el.innerHTML=`<div class="sc-recharge-summary"><div><small>এই সময়ে ব্যর্থ</small><b>${num(rows.length)}</b><span>টি SMS</span></div><div><small>আবার পাঠানো যায়</small><b>${num(can)}</b><span>${rows.length>can?num(rows.length-can)+'টির মূল বার্তা সংরক্ষিত নেই':'টি SMS'}</span></div></div>${rows.length?`<div class="sc-retry-actions"><label><input type="checkbox" data-sc-retry-all ${can?'':'disabled'}> পাঠানো যায় এমন সব বাছুন</label><span id="scRetryStatus" role="status"></span><button type="button" class="btn gold" data-sc-retry-send ${retrySending||!can?'disabled':''}>বাছাই করা SMS আবার পাঠান</button></div><div class="tbl-wrap"><table class="sc-retry-table"><thead><tr><th>বাছাই</th><th>তারিখ / নম্বর</th><th>বার্তা ও কারণ</th></tr></thead><tbody>${rows.map(r=>`<tr><td><input type="checkbox" aria-label="এই SMS বাছুন" data-sc-retry-id="${esc(r.id)}" ${r.available?'':'disabled'}></td><td>${esc(U.date(r.date))}<br>${esc(r.phone)}<br>${esc(KINDS[r.kind]||r.kind)}</td><td><b>${esc(r.reason)}</b><p>${esc(r.message||r.text)}</p><small>${r.rebuilt?'পুরোনো রেকর্ড: সংশ্লিষ্ট সময়ের হিসাব ও বর্তমান ফরম্যাট দিয়ে তৈরি। পাঠানোর আগে পড়ে নিন।':r.available?'সংরক্ষিত মূল বার্তা':'মূল বার্তা সংরক্ষিত নেই; এই তালিকা থেকে পাঠানো যাবে না।'}</small></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">এই সময়ে আবার পাঠানোর মতো ব্যর্থ SMS নেই।</p>'}`;
  }
  async function retrySelected(){if(retrySending)return;const ids=[...box.querySelectorAll('[data-sc-retry-id]:checked')].map(el=>el.dataset.scRetryId);if(!ids.length)return toast('আগে SMS বাছুন',true);if(!confirm(num(ids.length)+'টি SMS আবার পাঠাবেন? SMS চার্জ প্রযোজ্য হবে।'))return;retrySending=true;box.querySelector('[data-sc-retry-send]').disabled=true;let sent=0,failed=0;try{for(const id of ids){const status=box.querySelector('#scRetryStatus');if(status)status.textContent=num(sent+failed+1)+' / '+num(ids.length)+' পাঠানো হচ্ছে…';try{const result=await api('/api/admin/sms/retry',{body:{id}});if(result.ok)sent++;else {failed++;toast(result.error,true);break;}}catch(e){failed++;toast(e.message,true);break;}}await X.load();toast(num(sent)+'টি গেটওয়ে গ্রহণ করেছে'+(failed?' · '+num(failed)+'টি যায়নি':''));}finally{retrySending=false;await loadRetries();draw();}}


  const pad = (n) => String(n).padStart(2, "0"), ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const reportingStart = () => '2026-01-01';
  // চলতি মাস / বছরের শেষ তারিখ আজ পর্যন্ত
  const upToToday = d => d > U.today() ? U.today() : d;
  const monthRange = month => {const d=parse(month+'-01');return [month+'-01',ymd(new Date(d.getFullYear(),d.getMonth()+1,0))];};
  const monthSoFar = month => {const [from,to]=monthRange(month);return [from,upToToday(to)];};
  const yearRange = year => [year+'-01-01',upToToday(year+'-12-31')];
  const availableMonths = () => {const first=reportingStart().slice(0,7),last=U.today().slice(0,7),list=[];let [year,month]=first.split('-').map(Number);for(let i=0;i<1200;i++){const key=year+'-'+pad(month);if(key>last)break;list.push(key);if(++month>12){month=1;year++;}}return list.reverse();};
  const PRESETS = [
    ["today", "আজ", (t) => [t, t]],
    ["yesterday", "গতকাল", (t) => { const d = parse(t); d.setDate(d.getDate() - 1); return [ymd(d), ymd(d)]; }],
    ["week", "গত ৭ দিন", (t) => { const d = parse(t); d.setDate(d.getDate() - 6); return [ymd(d), t]; }],
    ["month", "এই মাস", (t) => { const d = parse(t); return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), t]; }],
    ["lastmonth", "গত মাস", (t) => { const d = parse(t); return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))]; }],
    ["year", "এই বছর", (t) => [`${t.slice(0, 4)}-01-01`, t]],
    ["all", "সব সময়", () => [reportingStart(), U.today()]],
  ];
  const monthName = (k) => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1).toLocaleDateString("bn-BD", { month: "long", year: "numeric" });
  const num = (n) => bn(Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }));
  const taka = (n) => "৳" + bn(Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  // গেটওয়ে থেকে যাওয়া লেখা (ম্যানুয়াল "SMS খাতা"-র লেখায় phone / status থাকে না, তাই বাদ)
  function entries() {
    return (DB().smsLog || []).filter((l) => l.date && (l.phone || l.status)).map((l) => {
      const exact = Number.isFinite(l.segments) && l.segments > 0;
      const seg = exact ? l.segments : (l.filter === "Panel" || l.filter === "Result") && l.text ? Math.max(parts(l.text), EST[l.filter] || 1) : EST[l.filter] || 1;
      return { date: l.date, kind: l.filter || "OTP", seg, exact, st: l.ok ? "ok" : l.status === "unknown" ? "unk" : "bad" };
    });
  }
  function compute() {
    const rows = entries().filter((e) => within("cost", e.date));
    const sum = { msgs: 0, seg: 0, bad: 0, unk: 0, est: 0 };
    const group = new Map();
    const key = (e) => S.view === "month" ? e.date.slice(0, 7) : S.view === "type" ? e.kind : e.date;
    for (const e of rows) {
      if (e.st === "bad") { sum.bad++; } else if (e.st === "unk") { sum.unk++; }
      const k = key(e), g = group.get(k) || { k, msgs: 0, seg: 0, bad: 0, unk: 0 };
      if (e.st === "ok") { sum.msgs++; sum.seg += e.seg; if (!e.exact) sum.est++; g.msgs++; g.seg += e.seg; } else if (e.st === "bad") g.bad++; else g.unk++;
      group.set(k, g);
    }
    const list = [...group.values()].sort((a, b) => S.view === "type" ? b.seg - a.seg : String(b.k).localeCompare(String(a.k)));
    return { sum, list, total: rows.length };
  }

  function draw() {
    if (!box) return;
    Object.keys(TABS).forEach(drawPeriod);
    drawRetries(); drawRecharges(); drawMenu();
    const { sum, list } = compute(), rate = Number(S.rate) || 0, cost = sum.seg * rate, max = Math.max(1, ...list.map((g) => g.seg));
    const label = (g) => S.view === "month" ? monthName(g.k) : S.view === "type" ? KINDS[g.k] || g.k : U.date(g.k);
    $("#scTiles", box).innerHTML = `<div class="sc-t gold"><small>মোট খরচ</small><b>${rate ? taka(cost) : "—"}</b><span>${rate ? `${num(sum.seg)} অংশ × ${taka(rate)}` : "নিচে প্রতি SMS-এর দাম বসান"}</span></div>
      <div class="sc-t"><small>SMS গেছে</small><b>${num(sum.msgs)}</b><span>টি নম্বরে</span></div>
      <div class="sc-t"><small>বিলে কাটে (অংশ)</small><b>${num(sum.seg)}</b><span>বাংলা ৭০ অক্ষরে ১</span></div>
      <div class="sc-t${sum.bad ? " bad" : ""}"><small>যায়নি</small><b>${num(sum.bad)}</b><span>খরচ ধরা হয়নি</span></div>
      ${sum.unk ? `<div class="sc-t warn"><small>ফল অনিশ্চিত</small><b>${num(sum.unk)}</b><span>গেটওয়ের উত্তর পাওয়া যায়নি; খরচ ধরা হয়নি</span></div>` : ""}`;
    $("#scNote", box).innerHTML = sum.est ? `ℹ ${num(sum.est)}টি পুরোনো SMS-এর অংশ ধরন দেখে আনুমানিক ধরা হয়েছে (তখন অংশ জমা রাখা হতো না) — এখন থেকে প্রতিটার আসল অংশ জমা হচ্ছে। চূড়ান্ত হিসাব BulkSMSBD-র রিপোর্টের সাথে মিলিয়ে নিন।` : "";
    $("#scTable", box).innerHTML = list.length ? `<div class="tbl-wrap"><table class="sc-tbl"><thead><tr><th>${S.view === "month" ? "মাস" : S.view === "type" ? "ধরন" : "তারিখ"}</th><th class="num">SMS</th><th class="num">অংশ</th><th class="num">যায়নি</th><th class="num">খরচ</th><th></th></tr></thead><tbody>
      ${list.map((g) => `<tr><td>${esc(label(g))}</td><td class="num">${num(g.msgs)}</td><td class="num">${num(g.seg)}</td><td class="num">${g.bad ? `<span class="chip bad">${num(g.bad)}</span>` : "—"}</td><td class="num"><b>${rate ? taka(g.seg * rate) : "—"}</b></td><td class="sc-barc"><i style="width:${Math.max(2, Math.round((g.seg / max) * 100))}%"></i></td></tr>`).join("")}</tbody>
      <tfoot><tr><td>মোট</td><td class="num">${num(sum.msgs)}</td><td class="num">${num(sum.seg)}</td><td class="num">${num(sum.bad)}</td><td class="num"><b>${rate ? taka(cost) : "—"}</b></td><td></td></tr></tfoot></table></div>` : '<p class="empty">এই সময়ে কোনো SMS যায়নি।</p>';
    $$all(".sc-view", box).forEach((b) => b.classList.toggle("on", b.dataset.view === S.view));
  }
  function drawRecharges() {
    const recharges=[...(DB().smsRecharges||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt)));
    const selected=recharges.filter(r=>within('recharge',r.date));
    $("#scRechargeSummary",box).innerHTML=`<div><small>সব সময়ের মোট রিচার্জ</small><b>${taka(recharges.reduce((n,r)=>n+Number(r.amount),0))}</b><span>${num(recharges.length)} বার রিচার্জ</span></div><div><small>বাছাই করা সময়ের রিচার্জ</small><b>${taka(selected.reduce((n,r)=>n+Number(r.amount),0))}</b><span>${num(selected.length)} বার রিচার্জ</span></div>`;
    $("#scRechargeTable",box).innerHTML=selected.length?`<div class="tbl-wrap"><table class="sc-recharge-table"><thead><tr><th>তারিখ</th><th>রিচার্জ</th><th>মাধ্যম</th><th>নোট</th><th></th></tr></thead><tbody>${selected.map(r=>`<tr><td>${esc(U.date(r.date))}</td><td><b>${taka(r.amount)}</b></td><td>${esc(r.method||'—')}</td><td>${esc(r.note||'—')}</td><td><button type="button" class="btn line" data-sc-recharge-edit="${esc(r.id)}">সম্পাদনা</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">এই সময়ের রিচার্জের তথ্য এখনো যোগ করা হয়নি।</p>';

  }
  // বছর → মাস: দুই তারিখ একই বছরে / মাসে পড়লে সেটাই বাছাই দেখায়
  const same = ({ from, to }, n) => from && to && from.slice(0, n) === to.slice(0, n) ? from.slice(0, n) : "";
  function drawPeriod(key) {
    const el = pane(key), span = S.span[key], t = U.today(), year = same(span, 4), months = availableMonths(), opt = (v, l) => `<option value="${v}">${esc(l)}</option>`;
    const ys = el.querySelector("[data-sc-year]"), ms = el.querySelector("[data-sc-month]");
    ys.innerHTML = opt("", "সব বছর") + [...new Set(months.map((m) => m.slice(0, 4)))].map((y) => opt(y, bn(y))).join("");
    ms.innerHTML = opt("", "সব মাস") + months.filter((m) => m.startsWith(year + "-")).reverse().map((m) => opt(m.slice(5), parse(m + "-01").toLocaleDateString("bn-BD", { month: "long" }))).join("");
    ys.value = year; ms.value = same(span, 7).slice(5); ms.disabled = !year;
    if (ys.selectedIndex < 0) ys.value = ""; if (ms.selectedIndex < 0) ms.value = "";
    el.querySelector("[data-sc-from]").value = span.from; el.querySelector("[data-sc-to]").value = span.to;
    $$all(".sc-pre", el).forEach((b) => { const [f, to] = PRESETS.find(([k]) => k === b.dataset.pre)[2](t); b.classList.toggle("on", f === span.from && to === span.to); });
  }
  const timeline = (extra = "") => `<div class="sc-pres">${PRESETS.map(([k, l]) => `<button type="button" class="sc-pre" data-pre="${k}">${l}</button>`).join("")}</div>
      <div class="sc-range${extra ? " has-rate" : ""}"><label>বছর<select data-sc-year></select></label><label>মাস<select data-sc-month></select></label><label>শুরুর তারিখ<input type="date" data-sc-from></label><label>শেষ তারিখ<input type="date" data-sc-to></label>${extra}</div>`;
  // মেনুর নিচের ছোট লেখায় এখনকার আসল হিসাব
  function drawMenu() {
    const month = U.today().slice(0, 7), rate = Number(S.rate) || 0, ok = entries().filter((e) => e.st === "ok" && e.date.startsWith(month)), failed = (retryRows || []).length;
    const sub = (k, t) => { box.querySelector(`[data-sc-sub="${k}"]`).textContent = t; }, whole = (n) => "৳" + num(Math.round(n));
    sub("cost", rate ? `এই মাসে ${whole(ok.reduce((n, e) => n + e.seg, 0) * rate)}` : `এই মাসে ${num(ok.length)}টি`);
    sub("retry", !retryRows ? "…" : failed ? `${num(failed)}টি যায়নি` : "একটাও নেই");
    sub("recharge", `মোট ${whole((DB().smsRecharges || []).reduce((n, x) => n + Number(x.amount), 0))}`);
    box.querySelector('[data-sc-tab="retry"]').classList.toggle("has-bad", failed > 0);
  }
  function showTab(key) {
    S.tab = key;
    $$all("[data-sc-tab]", box).forEach((b) => { const on = b.dataset.scTab === key; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    $$all("[data-sc-pane]", box).forEach((p) => { p.hidden = p.dataset.scPane !== key; });
  }
  const $$all = (s, r) => [...r.querySelectorAll(s)];

  function rechargeForm(item){
    X.openForm({title:item?'রিচার্জের তথ্য বদলান':'SMS রিচার্জ যোগ করুন',fields:[{name:'date',label:'রিচার্জের তারিখ',type:'date',required:true,wide:true,value:U.today()},{name:'amount',label:'রিচার্জের টাকা (৳)',type:'number',required:true,min:0.01,step:0.01},{name:'method',label:'মাধ্যম',type:'select',options:[['','বেছে নিন'],['বিকাশ','বিকাশ'],['নগদ','নগদ'],['রকেট','রকেট'],['উপায়','উপায়'],['ব্যাংক','ব্যাংক'],['অন্যান্য','অন্যান্য']]},{name:'note',label:'নোট / লেনদেন নম্বর (ঐচ্ছিক)',wide:true}],values:item||{date:U.today()},saveText:'সংরক্ষণ করুন',onSave:async data=>{await api('/api/admin/c/smsRecharges'+(item?'/'+encodeURIComponent(item.id):''),{body:data});await X.load();if(!within('recharge',data.date))S.span.recharge={from:reportingStart(),to:U.today()};draw();toast('রিচার্জের হিসাব সংরক্ষণ হয়েছে');}});
  }
  async function mount(el) {
    box = el;
    for (const key of Object.keys(TABS)) S.span[key] ||= { from: reportingStart(), to: U.today() }; // শুরুতে জানুয়ারি ২০২৬ থেকে সম্পূর্ণ হিসাব
    box.innerHTML = `<div class="card-head"><h2>SMS-এর হিসাব</h2></div>
      <div class="sc-menu" role="tablist">${Object.entries(TABS).map(([k, t]) => `<button type="button" role="tab" data-sc-tab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><span><b>${t}</b><small data-sc-sub="${k}">…</small></span></button>`).join("")}</div>
      <section data-sc-pane="cost" role="tabpanel">${timeline(`<label>প্রতি SMS-এর দাম (৳)<span class="sc-rate"><input type="number" id="scRate" min="0" step="0.01" inputmode="decimal" placeholder="যেমন: 0.35"><button type="button" class="btn sm gold" id="scRateSave">সেভ</button></span></label>`)}
        <div class="sc-tiles" id="scTiles"></div><p class="sc-note" id="scNote"></p>
        <div class="sc-views">${[["day", "দিন অনুযায়ী"], ["month", "মাস অনুযায়ী"], ["type", "ধরন অনুযায়ী"]].map(([k, l]) => `<button type="button" class="sc-view" data-view="${k}">${l}</button>`).join("")}</div>
        <div id="scTable"></div></section>
      <section data-sc-pane="retry" role="tabpanel"><p class="sc-hint">নিশ্চিতভাবে প্রত্যাখ্যাত বার্তা বেছে আবার পাঠান। অনিশ্চিত ফল ও OTP এখানে নেই।</p>${timeline()}<div id="scRetry"></div></section>
      <section data-sc-pane="recharge" role="tabpanel"><div class="sc-recharge-head"><p>রিচার্জ করার পর এখানে লিখে রাখুন। এটি আপনার সংরক্ষিত হিসাব; গেটওয়ের ব্যালেন্স নয়।</p><button type="button" class="btn gold" data-sc-recharge-add>＋ রিচার্জ যোগ করুন</button></div>${timeline()}<div id="scRechargeSummary" class="sc-recharge-summary"></div><div id="scRechargeTable"></div></section>`;
    if (S.rate) box.querySelector("#scRate").value = S.rate;
    showTab(S.tab);
    const spanOf = (el) => el.closest("[data-sc-pane]")?.dataset.scPane;
    const setSpan = (key, [from, to]) => { S.span[key] = { from, to }; draw(); };
    box.onclick = (e) => {
      const tab = e.target.closest("[data-sc-tab]"); if (tab) return showTab(tab.dataset.scTab);
      if(e.target.closest('[data-sc-retry-send]')){retrySelected();return;}
      if(e.target.closest('[data-sc-recharge-add]'))return rechargeForm();
      const edit=e.target.closest('[data-sc-recharge-edit]');if(edit)return rechargeForm((DB().smsRecharges||[]).find(r=>r.id===edit.dataset.scRechargeEdit));
      const p = e.target.closest(".sc-pre"), v = e.target.closest(".sc-view");
      if (p) setSpan(spanOf(p), PRESETS.find(([k]) => k === p.dataset.pre)[2](U.today()));
      else if (v) { S.view = v.dataset.view; draw(); }
      else if (e.target.closest("#scRateSave")) saveRate();
    };
    box.onchange = (e) => {
      const el = e.target, key = spanOf(el); if (!key) return;
      if(el.matches('[data-sc-retry-all]'))box.querySelectorAll('[data-sc-retry-id]:not(:disabled)').forEach(c=>c.checked=el.checked);
      const year = pane(key).querySelector("[data-sc-year]").value, month = pane(key).querySelector("[data-sc-month]").value, { from, to } = S.span[key], v = el.value;
      // বছর বদলালে আগের মাসটা ঐ বছরে থাকলে সেটাই রাখে
      if (el.matches("[data-sc-year]")) setSpan(key, !year ? [reportingStart(), U.today()] : month && availableMonths().includes(year + "-" + month) ? monthSoFar(year + "-" + month) : yearRange(year));
      else if (el.matches("[data-sc-month]")) setSpan(key, month ? monthSoFar(year + "-" + month) : yearRange(year));
      else if (el.matches("[data-sc-from]")) setSpan(key, [v, to && v > to ? v : to]);
      else if (el.matches("[data-sc-to]")) setSpan(key, [v && from && v < from ? v : from, v]);
    };
    box.querySelector("#scRate").oninput = (e) => { S.rate = e.target.value; draw(); };
    draw();
    loadRetries();
    try { const g = await api("/api/admin/sms-config"); if (g.rate) { S.rate = g.rate; const r = box.querySelector("#scRate"); if (r) r.value = g.rate; draw(); } } catch {}
  }
  async function saveRate() {
    const v = Number($("#scRate", box).value);
    if (!(v >= 0)) return toast("দাম ঠিকভাবে লিখুন", true);
    try { await api("/api/admin/sms-config", { body: { rate: v } }); S.rate = v; toast("প্রতি SMS-এর দাম সেভ হয়েছে"); draw(); } catch (e) { toast(e.message, true); }
  }
  return { mount };
};
