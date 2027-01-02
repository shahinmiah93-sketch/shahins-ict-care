// শিক্ষার্থীর পাতা (অ্যাডমিন): আইডি / নাম / ছবি কপি, আর মডিউল-ফি-র কার্ড (পাশে টানাটানি ছাড়া)।
(() => {
  const SICStudentView = {};
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ছবির নিচে কপি-বোতাম — শুধু ছবি থাকলে (ছবি, অথবা ছবি + নাম + আইডি একসাথে)
  SICStudentView.copyBar = (s) => (s.photo ? `<div class="sv-copy" role="group" aria-label="কপি করুন">
    <span class="sv-copy-t">কপি:</span>
    <button type="button" data-copy="photo">ছবি</button><button type="button" data-copy="card">ছবিসহ কার্ড</button>
  </div>` : "");

  // মাসভিত্তিক হিসাব কলামে: মাস · উপস্থিতি/ক্লাস · মাসিক হার · বিবরণ · ধার্য ফি। rows = সার্ভারের it.adjust
  const PAUSE = { free: "৩ দিন বা কম উপস্থিত — ফি নেই", half: "২০ তারিখ বা পরে বন্ধ, ১৩ তারিখ বা পরে উপস্থিত — অর্ধেক ফি", full: "২৫ তারিখের পরে বন্ধ, ২২ তারিখের পরে উপস্থিত — পুরো ফি" };
  const ATTEND = { free: "ফি নেই", classes: "ক্লাস অনুযায়ী ফি", half: "অর্ধেক মাসের ফি" };
  const CLOSED = (a, bn) => `${bn(a.classTotal)}টি ক্লাসের মধ্যে ${bn(a.openClasses)}টির ফি`; // ব্যাচ বন্ধের জন্য কম
  SICStudentView.historyRow = (a, { bn }) => {
    let classes = "—", notes = [];
    if (a.currentMonth) notes.push(a.attendanceRule === "free" ? "চলতি মাস — ফি নেই" : a.attendanceRule === "closure" ? `চলতি মাস — ${CLOSED(a, bn)}` : "চলতি মাস — পুরো মাসের ফি");
    else if (a.attendanceRule) { classes = `${bn(a.got)} দিন উপস্থিত`; notes.push(a.attendanceRule === "closure" ? CLOSED(a, bn) : ATTEND[a.attendanceRule] || "পুরো মাসের ফি"); }
    else if (a.pauseRule) { classes = a.total ? `${bn(a.got)}/${bn(a.total)}` : "—"; notes.push("পড়া বন্ধ", a.pauseRule === "closure" ? CLOSED(a, bn) : PAUSE[a.pauseRule] || "ক্লাসে উপস্থিতির অনুপাতে"); }
    else if (a.paused) notes.push("পড়া বন্ধ");
    else {
      if (a.total != null) classes = `${bn(a.got)}/${bn(a.total)}`;
      if (a.late) notes.push("দেরিতে ভর্তি");
      if (a.shut) notes.push(`${bn(a.shut)}টি বন্ধ${a.reasons && a.reasons.length ? ` (${a.reasons.join(", ")})` : ""}`);
    }
    // পড়া বন্ধের তথ্য সবার আগে; "পড়া বন্ধ" সাধারণ লেখার জায়গায় বসে
    if (a.stopNote) { if (a.paused || a.pauseRule) notes[0] = a.stopNote; else notes.unshift(a.stopNote); }
    if (a.manualFee) notes.push("হাতে ঠিক করা" + (a.manualReason ? `: ${a.manualReason}` : ""));
    if (a.closedAll && !a.got) classes = "পড়া বন্ধ"; // পুরো মাস ব্যাচ বন্ধ: "০ দিন উপস্থিত" নয়
    return { classes, rate: a.monthlyRate ?? null, note: notes.join(" · ") };
  };
  SICStudentView.history = (rows, h) => (rows && rows.length ? `<div class="sv-months" role="table">
    <div class="sv-m sv-mh" role="row"><span>মাস</span><span>ক্লাস</span><span>মাসিক হার</span><span>বিবরণ</span><span>ধার্য ফি</span></div>
    ${rows.map((a) => { const r = SICStudentView.historyRow(a, h); return `<div class="sv-m${a.fee ? "" : " sv-m-zero"}" role="row"><b>${esc(h.monthName(a.month))}</b><span class="sv-mc">${esc(r.classes)}</span><span class="sv-mr">${r.rate == null ? "—" : h.money(r.rate)}</span><span class="sv-mn">${esc(r.note) || "—"}</span><strong>${h.money(a.fee)}</strong></div>`; }).join("")}
  </div>` : "");

  // মডিউল প্রতি একটা কার্ড; cards = [{ title, status, chapters, start, fee, discount, due, months, history, actions }] — মানগুলো আগেই তৈরি HTML
  SICStudentView.modules = (cards, totalHtml) => `<div class="sv-mods">${cards.map((m) => `<article class="sv-mod">
      <header><div><b>${esc(m.title)}</b>${m.chapters ? `<small>${esc(m.chapters)}</small>` : ""}<small>শুরু: ${m.start}</small></div>${m.status || ""}</header>
      <dl><div><dt>ফি</dt><dd>${m.fee}</dd></div><div><dt>ছাড়</dt><dd>${m.discount}</dd></div><div class="sv-due"><dt>মোট দেনা</dt><dd>${m.due}${m.months ? `<small>${m.months}</small>` : ""}</dd></div></dl>
      ${m.history ? `<details class="sv-hist"><summary>মাসভিত্তিক হিসাব দেখুন</summary><div>${m.history}</div></details>` : ""}
      <footer>${m.actions}</footer>
    </article>`).join("") || '<p class="empty">কোনো মডিউলে ভর্তি নেই</p>'}
    <div class="sv-total">${totalHtml}</div></div>`;

  const loadImage = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("ছবি লোড হয়নি"));
    img.src = url;
  });
  const toPng = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("ছবি তৈরি হয়নি"))), "image/png"));

  async function photoPng(url) {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d").drawImage(img, 0, 0);
    return toPng(c);
  }
  // ছবি + নাম + আইডি একটাই ছবিতে — যেখানে পেস্ট করবেন তিনটাই একসাথে যাবে
  async function cardPng(url, s) {
    const img = await loadImage(url);
    try { await document.fonts.load("700 34px 'Hind Siliguri'"); } catch {}
    const W = 600, ph = Math.round((img.naturalHeight / img.naturalWidth) * 520) || 520, H = 40 + ph + 150;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.drawImage(img, 40, 40, 520, ph);
    x.textAlign = "center"; x.fillStyle = "#0b3b36";
    x.font = "700 34px 'Hind Siliguri', 'Nirmala UI', sans-serif"; x.fillText(String(s.name), W / 2, ph + 100, 540);
    x.font = "700 30px 'Hind Siliguri', 'Nirmala UI', sans-serif"; x.fillStyle = "#33413d"; x.fillText("আইডি: " + s.id, W / 2, ph + 148, 540);
    return toPng(c);
  }

  // কপি-বোতাম চালু করা। ছবি কপি না পারলে (পুরোনো ব্রাউজার) ফাইল হিসেবে নামিয়ে দেয়।
  SICStudentView.bind = (root, s, photoUrl, toast) => {
    root.querySelectorAll(".sv-copy [data-copy]").forEach((button) => {
      button.onclick = async () => {
        const what = button.dataset.copy;
        try {
          if (what === "photo" || what === "card") {
            const make = what === "photo" ? photoPng(photoUrl) : cardPng(photoUrl, s);
            if (navigator.clipboard && window.ClipboardItem) {
              await navigator.clipboard.write([new ClipboardItem({ "image/png": make })]);
              toast(what === "photo" ? "ছবি কপি হয়েছে — যেখানে চান পেস্ট করুন" : "কার্ড কপি হয়েছে — যেখানে চান পেস্ট করুন");
            } else {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(await make); a.download = `${s.id}.png`; a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 4000);
              toast("এই ব্রাউজারে ছবি কপি হয় না — ছবিটা ডাউনলোড করে দিলাম");
            }
          }
        } catch (error) { toast("কপি করা গেল না: " + error.message, true); }
      };
    });
  };

  // লগইনের তথ্য — যেভাবে কাউকে পাঠানো হয়
  SICStudentView.loginText = (s) => `Name: ${s.name}\nID: ${s.id}\nPIN: ${s.pin}`;
  SICStudentView.bindLoginCopy = (button, s, toast) => {
    if (!button) return;
    button.onclick = async () => {
      // চাপার মুহূর্তের s থেকে — "নতুন PIN" করার পরে নতুন PIN-ই কপি হয়
      try { await navigator.clipboard.writeText(SICStudentView.loginText(s)); toast("কপি হয়েছে — এখন পেস্ট করুন"); }
      catch (error) { toast("কপি করা গেল না: " + error.message, true); }
    };
  };

  window.SICStudentView = SICStudentView;
})();
