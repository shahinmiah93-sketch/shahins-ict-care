// অ্যাডমিন → সেটআপ → সেটিংস → লগইন ও নিরাপত্তা → "যেসব ডিভাইসে লগইন আছে": কোন ফোন / কম্পিউটারে অ্যাডমিন খোলা আছে, আর দূর থেকে লগআউট
window.SICDevices = (() => {
  "use strict";
  const { $, esc, bn, api, toast } = U;
  let started = false, last = 0, list = [], host = null;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  // এই ডিভাইসের মডেল জানানো; অন্য জায়গা থেকে লগআউট করা হলে সঙ্গে সঙ্গে লগইন পাতায় ফেরা
  async function here() {
    if (document.hidden || Date.now() - last < 20e3) return;
    last = Date.now();
    let d = {}; try { d = (await navigator.userAgentData?.getHighEntropyValues(["model", "platform", "platformVersion"])) || {}; } catch {}
    try { await api("/api/admin/devices/here", { body: { app: standalone(), model: d.model || "", platform: [d.platform, d.platform === "Android" ? String(d.platformVersion || "").split(".")[0] : ""].filter(Boolean).join(" ") } }); }
    catch (e) { if (e.status === 401) location.reload(); }
  }
  function start() {
    if (started) return; started = true;
    here(); setInterval(here, 2 * 60e3); document.addEventListener("visibilitychange", here);
  }
  const system = (x) => x.platform || (/iPhone/.test(x.ua) ? "iPhone" : /iPad/.test(x.ua) ? "iPad" : /Android/.test(x.ua) ? "Android" : /Windows/.test(x.ua) ? "Windows" : /Mac OS/.test(x.ua) ? "Mac" : /Linux/.test(x.ua) ? "Linux" : "");
  const browser = (x) => (/Edg/.test(x.ua) ? "Edge" : /OPR/.test(x.ua) ? "Opera" : /SamsungBrowser/.test(x.ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(x.ua) ? "Firefox" : /Chrome|CriOS/.test(x.ua) ? "Chrome" : /Safari/.test(x.ua) ? "Safari" : "");
  const phone = (x) => /Android|iPhone|iPad|Mobile/.test(x.ua + x.platform);
  const nameOf = (x) => x.model || (x.ua ? `${system(x) || "অজানা"} ${phone(x) ? (/iPhone|iPad/.test(system(x)) ? "" : "ফোন") : "কম্পিউটার"}`.trim() : "আগের লগইন (তথ্য এখনো আসেনি)");
  const ago = (t) => { if (!t) return "জানা নেই"; const m = Math.floor((Date.now() - t) / 60e3); return m < 4 ? "এখন চালু" : m < 60 ? `${bn(m)} মিনিট আগে` : m < 1440 ? `${bn(Math.floor(m / 60))} ঘণ্টা আগে` : `${bn(Math.floor(m / 1440))} দিন আগে`; };
  const when = (t) => (t ? new Date(t).toLocaleString("bn-BD", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "জানা নেই");
  const load = async () => { list = (await api("/api/admin/devices")).list; draw(); };
  function draw() {
    const box = $("#devList", host); if (!box) return;
    const others = list.filter((x) => !x.current).length;
    $("#devCount", host).textContent = `মোট ${bn(list.length)}টি ডিভাইসে লগইন আছে`;
    $("[data-dev-others]", host).hidden = !others;
    box.innerHTML = list.map((x) => `<article class="md-row"><div><b>${phone(x) ? "📱" : x.ua ? "💻" : "❔"} ${esc(nameOf(x))}</b>
        <small>${esc([system(x), browser(x)].filter(Boolean).join(" · "))}${x.ip ? ` · IP ${esc(x.ip)}` : ""}</small><small>শেষ ব্যবহার: ${esc(ago(x.seen))} · লগইন: ${esc(when(x.at))}</small></div>
      <div class="dev-tags">${x.current ? '<span class="chip ok">এই ডিভাইস</span>' : ""}<span class="chip${x.app ? " gold" : ""}">${x.app ? "অ্যাপ ইনস্টল করা" : "ব্রাউজারে"}</span></div>
      <div class="md-acts"><button type="button" class="btn sm line danger" data-dev-out="${esc(x.id)}">${x.current ? "এই ডিভাইস থেকে লগআউট" : "লগআউট করুন"}</button></div></article>`).join("");
  }
  function mount(el) {
    host = document.createElement("div"); host.className = "card md-card"; el.append(host);
    host.innerHTML = `<div class="card-head"><h2>যেসব ডিভাইসে লগইন আছে</h2><button type="button" class="btn line" data-dev-refresh>↻ রিফ্রেশ</button></div>
      <p class="muted" id="devCount" aria-live="polite">দেখা হচ্ছে…</p><div id="devList"></div>
      <div class="toolbar" style="margin:14px 0 0"><button type="button" class="btn line danger" data-dev-others hidden>এই ডিভাইস ছাড়া সব লগআউট করুন</button></div>
      <p class="muted">লগআউট করলে ঐ ডিভাইসে অ্যাপ থেকে যাবে, কিন্তু PIN, ইমেইল ও পাসওয়ার্ড ছাড়া আর খুলবে না। অচেনা ডিভাইস দেখলে লগআউট করে PIN ও পাসওয়ার্ড বদলান।</p>`;
    host.onclick = async (e) => {
      const out = e.target.closest("[data-dev-out]"), all = e.target.closest("[data-dev-others]");
      try {
        if (e.target.closest("[data-dev-refresh]")) { await load(); return toast("তালিকা হালনাগাদ হয়েছে"); }
        if (out) {
          const x = list.find((v) => v.id === out.dataset.devOut); if (!x || !confirm(`${nameOf(x)} থেকে অ্যাডমিন লগআউট করবেন?`)) return;
          await api("/api/admin/devices/logout", { body: { id: x.id } });
          if (x.current) return location.reload();
          await load(); toast("ঐ ডিভাইস থেকে লগআউট হয়েছে");
        } else if (all) {
          if (!confirm("এই ডিভাইস ছাড়া বাকি সব ডিভাইস থেকে অ্যাডমিন লগআউট করবেন?")) return;
          const r = await api("/api/admin/devices/logout", { body: { others: true } }); await load(); toast(`${bn(r.removed)}টি ডিভাইস থেকে লগআউট হয়েছে`);
        }
      } catch (er) { toast(er.message, true); if (er.status === 404) load().catch(() => {}); }
    };
    load().catch((e) => { $("#devCount", host).textContent = e.message; });
  }
  return { start, mount };
})();
