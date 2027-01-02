// SMS মেনুর সব পাতার উপরের সারি: ব্যালেন্স, প্রায় কয়টা SMS যাবে, গত ৭ দিনে ব্যর্থ, সার্ভিস চালু কি না
window.SICSmsBalance = (() => {
  "use strict";
  const { esc, bn, api, toast } = U;
  const taka = (v) => "৳" + Number(v).toLocaleString("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const when = (iso) => { const d = new Date(iso), time = d.toLocaleTimeString("bn-BD", { hour: "numeric", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? `আজ ${time}` : `${d.toLocaleDateString("bn-BD", { day: "numeric", month: "long" })}, ${time}`; };
  const level = (v) => (v <= 0 ? ["empty", "ব্যালেন্স শেষ। এখন কোনো SMS যাবে না, অ্যাডমিন লগইনের কোডও না। রিচার্জ করুন।"] : v < 50 ? ["low", "ব্যালেন্স কম। শিগগির রিচার্জ করুন, নইলে SMS বন্ধ হয়ে যাবে।"] : ["good", ""]);
  const STALE = 30 * 60e3; // এর চেয়ে পুরোনো হলে নিজে থেকে নতুন ব্যালেন্স আনে
  let cfg = null, busy = false;
  // বাঁ পাশের মেনু আর ট্যাবের সংখ্যা
  function badge() {
    const b = document.getElementById("smsFailBadge"); if (!b) return;
    b.hidden = !cfg.failed; b.textContent = bn(cfg.failed);
    const tab = document.querySelector('.sec-tabs a[href="#smsFailed"]'); if (!tab) return;
    tab.querySelector(".sec-n")?.remove(); if (cfg.failed) tab.insertAdjacentHTML("beforeend", ` <b class="sec-n">${bn(cfg.failed)}</b>`);
  }
  function draw(el) {
    if (!el?.isConnected) return;
    const b = cfg.balance, v = b ? Number(b.value) : null, [cls, warn] = b ? level(v) : ["", ""], n = b && cfg.rate > 0 ? Math.max(0, Math.floor(v / cfg.rate)) : null;
    el.innerHTML = `<div class="ss-t ss-bal ${cls}"><small>ব্যালেন্স</small><b>${b ? taka(v) : "—"}</b><span>${busy ? "দেখা হচ্ছে…" : b ? "দেখা: " + esc(when(b.at)) : "এখনো দেখা হয়নি"}</span>${cfg.hasKey ? `<button type="button" data-ss-refresh aria-label="নতুন ব্যালেন্স দেখুন" title="নতুন ব্যালেন্স দেখুন"${busy ? " disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.2"/><path d="M20 4v7h-7"/></svg></button>` : ""}</div>
      <div class="ss-t"><small>এই টাকায় যাবে</small><b>${n === null ? "—" : "প্রায় " + n.toLocaleString("bn-BD") + "টি"}</b><span>${cfg.rate > 0 ? `প্রতি অংশ ${taka(cfg.rate)}` : '<a href="#smsExpense">প্রতি SMS-এর দাম দিন</a>'}</span></div>
      <a class="ss-t${cfg.failed ? " bad" : ""}" href="#smsFailed"><small>গত ৭ দিনে ব্যর্থ</small><b>${bn(cfg.failed)}টি</b><span>${cfg.failed ? "দেখে আবার পাঠান →" : "সব ঠিক আছে"}</span></a>
      <a class="ss-t ${cfg.live ? "on" : "off"}" href="#settings/sms"><small>SMS সার্ভিস</small><b>${cfg.live ? "চালু" : "বন্ধ"}</b><span>${cfg.live ? esc(cfg.senderId) : "সেটিংসে গিয়ে চালু করুন →"}</span></a>
      ${warn ? `<p class="ss-warn ${cls}" role="status">${warn}</p>` : ""}`;
    const btn = el.querySelector("[data-ss-refresh]"); if (btn) btn.onclick = () => check(el, true);
  }
  async function check(el, loud) {
    if (busy) return; busy = true; draw(el);
    try { const r = await api("/api/admin/sms-balance"); cfg.balance = { value: Number(r.balance), at: r.at }; if (loud) toast("নতুন ব্যালেন্স দেখা হয়েছে"); }
    catch (e) { if (loud) toast(e.message, true); }
    finally { busy = false; draw(document.getElementById("smsStrip")); }
  }
  async function load() { cfg = await api("/api/admin/sms-config"); cfg.failed = Number(cfg.failed) || 0; badge(); }
  async function strip(el, fresh) {
    if (!el) return;
    if (cfg) draw(el); else el.innerHTML = '<p class="ss-wait">SMS-এর অবস্থা দেখা হচ্ছে…</p>';
    try { await load(); } catch (e) { if (!cfg) el.innerHTML = `<p class="ss-wait">${esc(e.message)}</p>`; return; }
    draw(el);
    if (cfg.hasKey && (fresh || !cfg.balance || Date.now() - Date.parse(cfg.balance.at) > STALE)) check(el, false);
  }
  return { strip, count: () => load().catch(() => {}) };
})();
