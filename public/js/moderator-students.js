// মডারেটর → শিক্ষার্থী: অফলাইন ও অনলাইন তালিকা, আর একজনের পুরো প্যানেল। সবই শুধু দেখা; সম্পাদনা বা পেমেন্ট নেই (সার্ভারেও বাঁধা)
window.SICModStudents = (X) => {
  "use strict";
  const { $, $$, esc, bn, api, toast } = U, find = window.SICStudentSearch;
  const S = { type: "offline", q: "", session: "", batch: "", status: "active", show: 60 };
  let data = null, C = null, opened = "";
  const STATUS = [["active", "পড়া চলছে"], ["inactive", "পড়া বন্ধ"], ["", "সবাই"]];
  const link = (id, tab) => `#students/${encodeURIComponent(id)}${tab ? "/" + tab : ""}`;
  const chip = (s) => (s.status === "inactive" ? '<span class="chip bad">পড়া বন্ধ</span>' : "");

  const pool = () => data.students.filter((s) => (S.type === "online" ? s.online : s.offline));
  function rows() {
    const q = S.q.trim();
    return pool().filter((s) => (!S.status || s.status === S.status) && (!S.session || s.session === S.session) && (!S.batch || s.batchId === S.batch) && (!q || find.match(s, q)))
      .sort((a, b) => (q && find.rank(a, b, q)) || a.id.localeCompare(b.id, "en", { numeric: true }));
  }
  const learners = () => (S.type === "online" && !S.session && !S.batch && S.status !== "inactive" ? data.learners.filter((l) => !S.q.trim() || find.match(l, S.q.trim(), [l.klass, l.college])) : []);

  function list() {
    opened = "";
    const sessions = [...new Set(data.students.map((s) => s.session).filter(Boolean))].sort(), n = (k) => data.students.filter((s) => s[k] && s.status === "active").length;
    C.innerHTML = `<section class="card ms-page">
      <div class="ms-types" role="tablist">${[["offline", "অফলাইন শিক্ষার্থী", n("offline")], ["online", "অনলাইন শিক্ষার্থী", n("online") + data.learners.length]].map(([k, t, c]) => `<button type="button" role="tab" data-type="${k}" class="${S.type === k ? "on" : ""}" aria-selected="${S.type === k}">${t}<b>${bn(c)}</b></button>`).join("")}</div>
      <div class="ms-filters"><label class="ms-q">খুঁজুন<input type="search" data-q value="${esc(S.q)}" placeholder="আইডি, নাম বা মোবাইল" autocomplete="off"></label>
        <label>সেশন<select data-f="session">${X.opt([["", "সব সেশন"], ...sessions.map((x) => [x, x])], S.session)}</select></label>
        <label>ব্যাচ<select data-f="batch">${X.opt([["", "সব ব্যাচ"], ...X.DB.batches.filter((b) => !S.session || b.session === S.session).map((b) => [b.id, U.batchLabel(b)])], S.batch)}</select></label>
        <label>অবস্থা<select data-f="status">${X.opt(STATUS, S.status)}</select></label></div>
      <div id="msList"></div></section>`;
    drawList();
  }
  function drawList() {
    const L = rows(), O = learners(), box = $("#msList", C);
    box.innerHTML = `<p class="ms-count" role="status">${bn(L.length + O.length)} জন</p>
      ${L.slice(0, S.show).map((s) => `<a class="ms-row" href="${link(s.id)}"><span class="ms-id">${esc(s.id)}</span><span class="ms-who"><b>${esc(s.name)}</b><small>${esc(X.batchName(s.batchId))}</small></span><span class="ms-tel">${esc(s.phone || s.guardianPhone || "নম্বর নেই")}</span>${chip(s)}<i aria-hidden="true">›</i></a>`).join("")}
      ${L.length > S.show ? `<button type="button" class="btn line ms-more" data-more>আরও দেখুন (${bn(L.length - S.show)} জন বাকি)</button>` : ""}
      ${O.length ? `<h3 class="ms-sub">অনলাইন কোর্সের অ্যাকাউন্ট</h3>${O.map((l) => `<a class="ms-row" href="${link(l.id)}"><span class="ms-id">${esc(l.phone)}</span><span class="ms-who"><b>${esc(l.name)}</b><small>${esc(l.courses.map((c) => c.title).join(", "))}</small></span><span class="ms-tel">${esc(l.college || l.klass || "")}</span>${l.courses.some((c) => c.status === "active") ? '<span class="chip ok">চালু</span>' : '<span class="chip warn">অপেক্ষায়</span>'}<i aria-hidden="true">›</i></a>`).join("")}` : ""}
      ${L.length + O.length ? "" : '<p class="empty">এই খোঁজে কাউকে পাওয়া যায়নি।</p>'}`;
  }

  // একজনের পাতা: উপরে আইডি ও PIN, নিচে শিক্ষার্থীর নিজের প্যানেল যেমন দেখায়
  async function one(id, tab) {
    opened = id;
    C.innerHTML = '<section class="card"><p class="muted">দেখা হচ্ছে…</p></section>';
    const isLearner = data.learners.some((l) => l.id === id) && !data.students.some((s) => s.id === id);
    const r = await api(`/api/mod/${isLearner ? "learner" : "student"}/${encodeURIComponent(id)}`);
    if (opened !== id) return;
    const p = r.profile, info = isLearner ? [["মোবাইল", p.phone], ["শ্রেণি", p.klass], ["কলেজ", p.college], ...r.courses.map((c) => [c.title, c.status === "active" ? "চালু" : "অপেক্ষায়"])].filter(([, v]) => v) : r.info;
    const report = { fees: ["fee", "ফি-র রিপোর্ট প্রিন্ট"], att: ["att", "হাজিরার রিপোর্ট প্রিন্ট"] }[tab];
    C.innerHTML = `<section class="card ms-head"><div class="ms-bar"><button type="button" class="btn line" data-back>← ফিরে যান</button>${report ? `<button type="button" class="btn gold" data-report="${report[0]}" disabled>🖨 ${report[1]}</button>` : ""}</div>
      <div class="ms-title"><div><h2>${esc(p.name)} ${chip(p)}</h2><p>${esc(isLearner ? "অনলাইন কোর্সের শিক্ষার্থী" : X.batchName(p.batchId))}</p></div>
        <dl><div><dt>${isLearner ? "লগইন মোবাইল" : "আইডি"}</dt><dd>${esc(isLearner ? p.phone : p.id)}</dd></div><div><dt>PIN</dt><dd>${esc(p.pin || "—")}</dd></div></dl>
        <button type="button" class="btn line" data-copy>আইডি ও PIN কপি</button></div>
      <details class="ms-info"${isLearner ? " open" : ""}><summary>ভর্তির সব তথ্য দেখুন</summary><dl>${info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("") || "<p>কোনো তথ্য দেওয়া নেই</p>"}</dl></details></section>
      ${isLearner ? "" : `<div class="card ms-frame"><iframe title="${esc(p.name)}-এর প্যানেল" src="/student.html?as=${encodeURIComponent(p.id)}&embed=1&mod=1${tab ? "&tab=" + encodeURIComponent(tab) : ""}"></iframe></div>`}`;
    $("[data-copy]", C).onclick = async () => { await navigator.clipboard.writeText(`Name: ${p.name}\n${isLearner ? "Mobile: " + p.phone : "ID: " + p.id}\nPIN: ${p.pin}`); toast("কপি হয়েছে"); };
  }
  // ভেতরের প্যানেল নিজের উচ্চতা জানালে ফ্রেম ততটা লম্বা হয়
  addEventListener("message", (e) => {
    const fr = $(".ms-frame iframe"); if (e.origin !== location.origin || !fr || e.source !== fr.contentWindow || !e.data?.sicH) return;
    fr.style.height = Math.max(500, Math.ceil(e.data.sicH)) + "px"; const b = $("[data-report]"); if (b) b.disabled = false;
  });

  function onClick(e) {
    const t = (s) => e.target.closest(s); let el;
    if ((el = t("[data-type]"))) { S.type = el.dataset.type; S.show = 60; return list(); }
    if (t("[data-more]")) { S.show += 120; return drawList(); }
    if (t("[data-back]")) { if (X.cameFrom()) return history.back(); location.hash = "students"; return; }
    if ((el = t("[data-report]"))) { const inner = $(".ms-frame iframe").contentDocument.querySelector(`[data-pcard="${el.dataset.report}"]`); if (!inner) return toast("নিচের প্যানেলে আগে সেই অংশটা খুলুন", true); inner.click(); }
  }
  return async function studentsPage(c, id, tab) {
    C = c; c.onclick = onClick;
    c.oninput = (e) => { if ("q" in e.target.dataset) { S.q = e.target.value; S.show = 60; drawList(); } };
    c.onchange = (e) => { const f = e.target.dataset.f; if (!f) return; S[f] = e.target.value; S.show = 60; if (f === "session") { S.batch = ""; list(); } else drawList(); };
    try {
      if (!data || !id) { if (!data) c.innerHTML = '<section class="card"><p class="muted">তালিকা আনা হচ্ছে…</p></section>'; else list(); data = await api("/api/mod/students"); if (!c.isConnected) return; }
      if (id) await one(id, tab); else if (!$("[data-q]", c)?.matches(":focus")) list();
    } catch (e) { c.innerHTML = `<section class="card"><p class="err">${esc(e.message)}</p></section>`; }
  };
};
