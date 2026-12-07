// শিক্ষার্থীর পাতা (অ্যাডমিন): আইডি / নাম / ছবি কপি, আর মডিউল-ফি-র কার্ড (পাশে টানাটানি ছাড়া)।
(() => {
  const SICStudentView = {};
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // মাথার নিচে কপি-বোতামের সারি
  SICStudentView.copyBar = (s) => `<div class="sv-copy" role="group" aria-label="কপি করুন">
    <span class="sv-copy-t">কপি:</span>
    <button type="button" data-copy="id">আইডি</button>
    <button type="button" data-copy="name">নাম</button>
    <button type="button" data-copy="both">আইডি + নাম</button>
    ${s.photo ? '<button type="button" data-copy="photo">ছবি</button><button type="button" data-copy="card">ছবিসহ কার্ড</button>' : ""}
  </div>`;

  SICStudentView.text = (s, what) => what === "id" ? String(s.id) : what === "name" ? String(s.name) : `${s.name}\nআইডি: ${s.id}`;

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
          } else {
            await navigator.clipboard.writeText(SICStudentView.text(s, what));
            toast("কপি হয়েছে");
          }
        } catch (error) { toast("কপি করা গেল না: " + error.message, true); }
      };
    });
  };

  window.SICStudentView = SICStudentView;
})();
