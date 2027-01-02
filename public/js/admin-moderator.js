// অ্যাডমিন → সেটআপ → সেটিংস → মডারেটর: কারা মডারেটর প্যানেলে (/moderator) ঢুকতে পারবে
window.SICModeratorAdmin = function (X) {
  "use strict";
  const { $, esc, bn, api, toast } = U;
  let host = null, list = [];
  // আন্দাজ করা কঠিন এমন ৬ সংখ্যার PIN বানিয়ে দেওয়া
  const newPin = () => { const a = new Uint32Array(1); let p; do { crypto.getRandomValues(a); p = String(a[0] % 1e6).padStart(6, "0"); } while (/^(\d)\1+$/.test(p) || "01234567890 09876543210".includes(p)); return p; };
  const when = (iso) => (iso ? new Date(iso).toLocaleString("bn-BD", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "এখনো ঢোকেননি");
  const load = async () => { list = (await api("/api/admin/moderators")).list; draw(); };
  const draw = () => {
    const box = $("#modList", host); if (!box) return;
    box.innerHTML = list.length ? list.map((x) => `<article class="md-row${x.active ? "" : " off"}"><div><b>${esc(x.name)}</b><small>${esc(x.phone)} · শেষ লগইন: ${esc(when(x.lastLogin))}</small></div><span class="chip ${x.active ? "ok" : "bad"}">${x.active ? "চালু" : "বন্ধ"}</span>
      <div class="md-pin" data-md-pinbox="${esc(x.id)}" aria-live="polite" hidden></div><div class="md-acts"><button type="button" class="btn sm line" data-md-pin="${esc(x.id)}">PIN দেখুন</button><button type="button" class="btn sm line" data-md-edit="${esc(x.id)}">নাম / PIN বদলান</button><button type="button" class="btn sm ${x.active ? "line" : "gold"}" data-md-toggle="${esc(x.id)}">${x.active ? "বন্ধ করুন" : "চালু করুন"}</button><button type="button" class="btn sm line danger" data-md-del="${esc(x.id)}">মুছুন</button></div></article>`).join("") : '<p class="empty">এখনো কোনো মডারেটর নেই।</p>';
  };
  // PIN শুধু চাপলে আনা হয়, আধা মিনিট পর নিজে থেকে ঢেকে যায়
  const hidePin = (box) => { clearTimeout(box._t); box.hidden = true; box.textContent = ""; const b = $(`[data-md-pin="${box.dataset.mdPinbox}"]`, host); if (b) b.textContent = "PIN দেখুন"; };
  async function showPin(x, button) {
    const box = $(`[data-md-pinbox="${x.id}"]`, host); if (!box.hidden) return hidePin(box);
    const { pin } = await api(`/api/admin/moderators/${x.id}/pin`);
    box.innerHTML = pin ? `<span>PIN</span><b>${esc(pin)}</b><button type="button" class="btn sm line" data-md-copy="${esc(pin)}">কপি</button>` : `<span>এই PIN আগে দেওয়া, তখন দেখার মতো করে রাখা হতো না। নতুন PIN দিন, অথবা তিনি একবার লগইন করলে এখানে দেখা যাবে।</span><button type="button" class="btn sm gold" data-md-edit="${esc(x.id)}">নতুন PIN দিন</button>`;
    box.hidden = false; button.textContent = "PIN লুকান"; clearTimeout(box._t); box._t = setTimeout(() => hidePin(box), 30000);
  }
  const form = (x) => X.openForm({
    title: x ? `মডারেটর — ${x.name}` : "নতুন মডারেটর", saveText: x ? "সেভ করুন" : "মডারেটর যোগ করুন",
    fields: [{ name: "name", label: "নাম", required: true }, { name: "phone", label: "মোবাইল (এটাই লগইন)", type: "tel", required: true, placeholder: "01XXXXXXXXX" },
      { name: "pin", label: x ? "নতুন PIN (৬ সংখ্যা) — না বদলালে ফাঁকা" : "PIN (৬ সংখ্যা)", required: !x, wide: true },
      { type: "html", html: `<p class="muted" style="margin:0">${x ? "PIN বদলালে তিনি সব ফোন থেকে বের হয়ে যাবেন।" : "PIN নিজে থেকে বানানো হয়েছে, চাইলে বদলান। পরে “PIN দেখুন” চাপলে আবার দেখা যাবে।"}</p>` }],
    values: x ? { name: x.name, phone: x.phone } : { pin: newPin() },
    onSave: async (d) => { await api("/api/admin/moderators" + (x ? "/" + x.id : ""), { body: d }); await load(); toast(x ? "সেভ হয়েছে" : "মডারেটর যোগ হয়েছে"); },
  });
  return {
    mount(el) {
      host = document.createElement("div"); host.className = "card md-card"; el.append(host);
      host.innerHTML = `<div class="card-head"><h2>মডারেটর</h2><button type="button" class="btn gold" data-md-new>＋ নতুন মডারেটর</button></div>
        <p class="muted">মডারেটর ঢুকবেন <b>${esc(location.host)}/moderator</b> ঠিকানায়, মোবাইল ও PIN দিয়ে।</p>
        <ul class="md-rules"><li><b>পারবেন:</b> বকেয়া কল, অনুপস্থিতি কল, বই বিক্রি, বিক্রির বাকি জমা, প্রি-বুকিং, অনলাইন অর্ডারের বই দেওয়া</li><li><b>শুধু দেখতে পারবেন:</b> স্টক, বিক্রির খাতা, শিক্ষার্থীর সব তথ্য ও PIN, হাজিরা, ফি-র হিসাব, ব্লাড ব্যাংক</li><li><b>পারবেন না:</b> কোনো সম্পাদনা, দাম বা ছাড় বদল, স্টক যোগ, বাতিল, টাকা ফেরত, শিক্ষার্থীর পেমেন্ট নেওয়া, SMS পাঠানো</li></ul><div id="modList" aria-live="polite"><p class="muted">দেখা হচ্ছে…</p></div>`;
      host.onclick = async (e) => {
        const t = (s) => e.target.closest(s), by = (el, k) => list.find((x) => x.id === el.dataset[k]); let b;
        if (t("[data-md-new]")) return form(null);
        if ((b = t("[data-md-edit]"))) return form(by(b, "mdEdit"));
        try {
          if ((b = t("[data-md-pin]"))) await showPin(by(b, "mdPin"), b);
          else if ((b = t("[data-md-copy]"))) { await navigator.clipboard.writeText(b.dataset.mdCopy); toast("PIN কপি হয়েছে"); }
          else if ((b = t("[data-md-toggle]"))) { const x = by(b, "mdToggle"); if (x.active && !confirm(`${x.name}-এর প্রবেশ বন্ধ করবেন? তিনি এখনই বের হয়ে যাবেন।`)) return; await api("/api/admin/moderators/" + x.id, { body: { active: !x.active } }); await load(); toast(x.active ? "বন্ধ করা হয়েছে" : "চালু করা হয়েছে"); }
          else if ((b = t("[data-md-del]"))) { const x = by(b, "mdDel"); if (!confirm(`${x.name}-কে মডারেটর থেকে মুছবেন? তাঁর করা কল ও বিক্রির হিসাব থাকবে।`)) return; await api("/api/admin/moderators/" + x.id, { method: "DELETE" }); await load(); toast("মুছে ফেলা হয়েছে"); }
        } catch (er) { toast(er.message, true); }
      };
      load().catch((e) => { const b = $("#modList", host); if (b) b.innerHTML = `<p class="err">${esc(e.message)}</p>`; });
    },
  };
};
