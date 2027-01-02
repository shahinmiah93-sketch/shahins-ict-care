// মডারেটর প্যানেল (/moderator): বকেয়া কল, অনুপস্থিতি কল, বই ও শিট, শিক্ষার্থী (শুধু দেখা), ব্লাড ব্যাংক। পর্দাগুলো অ্যাডমিনের একই ফাইল (admin-dues / admin-absence / admin-books),
// শুধু বাড়তি বোতাম ছাড়া; সব অনুরোধ যায় /api/mod/-এ, আর সীমা সার্ভারেই বাঁধা (server.mjs → modApi)
(() => {
  "use strict";
  const { $, $$, esc, bn, toast } = U, raw = U.api.bind(U);
  let DB = null, name = "";
  const logout = () => { DB = null; $("#app").hidden = true; $("#modal").open && $("#modal").close(); $("#loginScreen").hidden = false; };
  U.api = async (p, o) => { try { return await raw(p.replace("/api/admin/", "/api/mod/"), o); } catch (e) { if (e.status === 401 && !p.endsWith("/login")) logout(); throw e; } };
  // পড়া বন্ধ করা যায় না, শুধু কথাটা লিখে রাখা যায়
  SICAbsence.reasons = SICAbsence.reasons.map((r) => (r === "আর পড়বে না" ? "আর পড়বে না বলেছেন" : r));
  const opt = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("");
  const batchName = (id) => { const b = DB.batches.find((x) => x.id === id); return b ? U.batchLabel(b) : "—"; };
  const load = async () => { DB = await U.api("/api/mod/db"); DB.batches.sort(U.compareBatchSchedule); U.extraLists = {}; counts(); };

  // ---------- ছোট ফর্ম ----------
  const modal = $("#modal"); let submit = null;
  const field = (f, v) => {
    if (f.type === "html") return `<div class="wide">${f.html}</div>`;
    const val = v ?? "", req = f.required ? " required" : "";
    const input = f.type === "select" ? `<select name="${f.name}"${req}>${opt(f.options, val)}</select>` : f.type === "textarea" ? `<textarea name="${f.name}" rows="${f.rows || 3}"${req}>${esc(val)}</textarea>`
      : `<input name="${f.name}" type="${f.type || "text"}" value="${esc(val)}"${req}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""}${f.min !== undefined ? ` min="${f.min}"` : ""}${f.max !== undefined ? ` max="${f.max}"` : ""}>`;
    return `<label${f.wide ? ' class="wide"' : ""}>${esc(f.label)}${input}</label>`;
  };
  function openForm({ title, fields, values = {}, saveText = "সেভ করুন", onSave }) {
    $("#modalTitle").textContent = title; $("#modalErr").textContent = ""; $("#modalSave").textContent = saveText; $("#modalSave").disabled = false;
    $("#modalBody").innerHTML = `<div class="fgrid">${fields.map((f) => field(f, values[f.name])).join("")}</div>`;
    submit = () => { const d = {}; for (const f of fields) if (f.name) { const el = $(`#modalBody [name="${f.name}"]`); d[f.name] = f.type === "number" ? Number(el.value || 0) : el.value.trim(); if (f.required && !String(d[f.name])) throw new Error(`"${f.label}" দিতে হবে`); } return onSave(d); };
    if (!modal.open) modal.showModal();
  }
  $("#modalX").onclick = $("#modalCancel").onclick = () => modal.close();
  $("#modalForm").onsubmit = async (e) => {
    e.preventDefault(); const b = $("#modalSave"); if (b.disabled) return; b.disabled = true; $("#modalErr").textContent = "";
    try { if ((await submit()) !== true) modal.close(); } catch (er) { $("#modalErr").textContent = er.message; }
    b.disabled = false;
  };
  function printDoc(title, html) {
    const w = window.open("", "_blank"); if (!w) return toast("পপ-আপ বন্ধ আছে — ব্রাউজারে পপ-আপের অনুমতি দিন", true);
    w.document.write(U.printDocument(title, html, DB.settings)); w.document.close();
  }

  // ---------- তিনটা পাতা ----------
  let moved = 0; // প্যানেলের ভেতরে কতবার পাতা বদলেছে (ফিরে যাওয়ার বোতামের জন্য)
  const X = { get DB() { return DB; }, moderator: true, cameFrom: () => moved > 0, load, opt, openForm, printDoc, batchName };
  let due = null, abs = null, books = null, students = null, blood = null;
  const PAGES = {
    dues: ["বকেয়া কল তালিকা", "fees", (c) => (due ||= SICDues(X))(c)],
    absence: ["অনুপস্থিতি কল তালিকা", "attendance", (c) => (abs ||= SICAbsence(X))(c)],
    books: ["বই ও শিট", "books", (c) => (books ||= SICBooks(X))(c)],
    students: ["শিক্ষার্থী", "students", (c, id, tab) => (students ||= SICModStudents(X))(c, id, tab)],
    blood: ["ব্লাড ব্যাংক", "bloodbank", (c) => (blood ||= SICBlood(X))(c)],
  };
  function counts() {
    const n = { dues: (due ||= SICDues(X)).pending(), absence: (abs ||= SICAbsence(X)).pending(), books: DB.bookBookings.filter((b) => !["delivered", "cancelled"].includes(b.status)).length + DB.bookOrders.filter((o) => o.status === "new").length };
    for (const [k, v] of Object.entries(n)) { const b = $(`#md-n-${k}`); b.textContent = v ? bn(v) : ""; b.hidden = !v; }
  }
  function route() {
    if (!DB) return;
    const [want, id = "", tab = ""] = location.hash.slice(1).split("/").map(decodeURIComponent), key = PAGES[want] ? want : "dues", [title, page, draw] = PAGES[key];
    document.body.dataset.adminPage = page; document.title = title + " — মডারেটর"; $("#pageTitle").textContent = title;
    $$(".md-tabs a").forEach((a) => { const on = a.hash === "#" + key; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    const c = $("#content"), host = document.createElement("div"); host.className = "md-page"; c.replaceChildren(host); draw(host, id, tab); scrollTo(0, 0);
  }
  addEventListener("hashchange", () => { moved++; route(); });
  // সেভের পর উপরের সংখ্যাও ঠিক থাকে
  new MutationObserver(() => { if (DB) counts(); }).observe($("#content"), { childList: true, subtree: true });
  // মেনু উপরের বারের ঠিক নিচে আটকে থাকে: বারের আসল উচ্চতা মেপে নেওয়া
  new ResizeObserver(([e]) => document.documentElement.style.setProperty("--md-top", (getComputedStyle(e.target).position === "sticky" ? Math.round(e.target.offsetHeight) : 0) + "px")).observe($(".md-top"));
  async function enter() { await load(); $("#modName").textContent = name; $("#loginScreen").hidden = true; $("#app").hidden = false; route(); }

  $("#loginForm").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, b = $("#loginBtn"); b.disabled = true; $("#loginErr").textContent = "";
    try { name = (await U.api("/api/mod/login", { body: { phone: f.phone.value, pin: f.pin.value } })).name; f.reset(); await enter(); }
    catch (er) { $("#loginErr").textContent = er.message; }
    b.disabled = false;
  };
  $("#logoutBtn").onclick = async () => { if (!confirm("লগআউট করবেন?")) return; await U.api("/api/mod/logout", { body: {} }).catch(() => {}); location.reload(); };
  U.api("/api/mod/status").then((s) => { if (!s.loggedIn) return logout(); name = s.name; return enter(); }).catch((e) => { logout(); $("#loginErr").textContent = e.message; });
})();
