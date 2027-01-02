// SMS ব্যালেন্সের কার্ড (সেটিংস ও SMS প্যানেল): কত টাকা আছে, তাতে প্রায় কয়টা SMS যাবে, কখন দেখা হয়েছে
window.SICSmsBalance = (() => {
  "use strict";
  const { esc, bn, api } = U;
  const taka = (v) => "৳" + Number(v).toLocaleString("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const when = (iso) => { const d = new Date(iso), time = d.toLocaleTimeString("bn-BD", { hour: "numeric", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? `আজ ${time}` : `${d.toLocaleDateString("bn-BD", { day: "numeric", month: "long" })}, ${time}`; };
  const level = (v) => (v <= 0 ? ["empty", "ব্যালেন্স শেষ", "এখন কোনো SMS যাবে না, অ্যাডমিন লগইনের কোডও না। রিচার্জ করুন।"] : v < 50 ? ["low", "ব্যালেন্স কম", "শিগগির রিচার্জ করুন, নইলে SMS বন্ধ হয়ে যাবে।"] : ["good", "ব্যালেন্স ঠিক আছে", ""]);
  function draw(el, { value, at, rate }, fresh) {
    if (!el) return;
    const v = Number(value), [cls, label, warn] = level(v), n = rate > 0 ? Math.max(0, Math.floor(v / rate)) : 0;
    el.innerHTML = `<section class="sms-bal ${cls}" role="status"><div class="sms-bal-main"><small>BulkSMSBD ব্যালেন্স</small><strong>${taka(v)}</strong><span class="sms-bal-tag">${label}</span></div>
      <div class="sms-bal-side"><small>এই টাকায় যাবে</small><b>${rate > 0 ? `প্রায় ${Number(n).toLocaleString("bn-BD")}টি SMS` : "জানতে নিচে প্রতি SMS-এর দাম দিন"}</b>${rate > 0 ? `<span>প্রতি অংশ ${taka(rate)} ধরে; বড় বাংলা SMS কয়েক অংশে কাটে</span>` : ""}</div>
      <p class="sms-bal-foot">${warn ? `<b>${warn}</b>` : ""}<span>${fresh ? "এইমাত্র দেখা হয়েছে" : "শেষ দেখা"} · ${esc(when(at))}</span></p></section>`;
  }
  // বোতামে চাপলে গেটওয়ে থেকে নতুন ব্যালেন্স
  async function check(el, button) {
    if (!el || button?.disabled) return;
    const text = button?.textContent; if (button) { button.disabled = true; button.textContent = "দেখা হচ্ছে…"; }
    try { const r = await api("/api/admin/sms-balance"); draw(el, { value: r.balance, at: r.at, rate: r.rate }, true); if (button) button.dataset.done = "1"; el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    catch (e) { el.innerHTML = `<section class="sms-bal empty" role="alert"><div class="sms-bal-main"><small>BulkSMSBD ব্যালেন্স</small><b>দেখা যায়নি</b></div><p class="sms-bal-foot"><b>${esc(e.message)}</b></p></section>`; }
    finally { if (button) { button.disabled = false; button.textContent = button.dataset.done ? "↻ ব্যালেন্স দেখুন" : text; } }
  }
  // পাতা খুললে আগেরবার দেখা ব্যালেন্স
  const last = (el, g) => { if (el && !el.firstChild && g.balance) draw(el, { value: g.balance.value, at: g.balance.at, rate: g.rate }, false); };
  return { check, last };
})();
