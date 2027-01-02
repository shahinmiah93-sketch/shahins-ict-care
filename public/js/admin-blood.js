// ব্লাড ব্যাংক: অ্যাডমিন ও মডারেটর প্যানেলে একই পাতা (শুধু দেখা, খোঁজা, কল, প্রিন্ট, Excel)
window.SICBlood = function (X) {
  "use strict";
  const { $, esc, bn, toast } = U;
  const everyone = () => [...X.DB.students, ...(X.DB.inactiveStudents || [])];
  // ---------- ব্লাড ব্যাংক: শিক্ষার্থীর তথ্য থেকে — রক্তের গ্রুপ আর শিক্ষার্থী / অভিভাবক / বাবা / মায়ের নম্বর ----------
  const bb = { q: "", g: "", sess: "", batch: "", old: false };
  return function bloodBank(c) {
    const GROUPS = U.BLOOD_GROUPS.filter((x) => /^(A|B|AB|O)[+-]$/.test(x));
    const norm = (v) => String(v || "").toUpperCase().replace(/\s+/g, "").replace("−", "-");
    const groupOf = (s) => (GROUPS.includes(norm(s.bloodGroup)) ? norm(s.bloodGroup) : "");
    const pool = () => everyone().filter((s) => bb.old || s.status !== "inactive");
    const sessions = [...new Set(everyone().map((s) => s.session).filter(Boolean))].sort();
    c.innerHTML = `<div class="card bb">
      <div class="card-head"><div><h2>ব্লাড ব্যাংক</h2><small class="muted">শিক্ষার্থীর ভর্তির তথ্য থেকে${X.moderator ? "" : " — রক্তের গ্রুপ বদলাতে শিক্ষার্থীর তথ্য সম্পাদনা করুন"}</small></div>
        <div class="toolbar" style="margin:0"><button type="button" class="btn line" id="bbPrint">প্রিন্ট / PDF</button><button type="button" class="btn line" id="bbXl">Excel</button></div></div>
      <div class="bb-groups" id="bbGroups"></div>
      <div class="toolbar bb-bar">
        <input class="grow" id="bbQ" placeholder="নাম, আইডি বা মোবাইল" value="${esc(bb.q)}">
        <select id="bbS">${X.opt([["", "সব সেশন"], ...sessions.map((x) => [x, x])], bb.sess)}</select>
        <select id="bbB"></select>
        <label class="check bb-old"><input type="checkbox" id="bbOld"${bb.old ? " checked" : ""}> নিষ্ক্রিয় শিক্ষার্থীসহ</label>
      </div>
      <div class="tbl-wrap"><table class="bb-tbl"><thead><tr><th class="c">নং</th><th>শিক্ষার্থী</th><th class="c">রক্তের গ্রুপ</th><th>শিক্ষার্থীর নম্বর</th><th>অভিভাবকের নম্বর</th><th>বাবার নম্বর</th><th>মায়ের নম্বর</th></tr></thead><tbody id="bbRows"></tbody></table></div>
    </div>`;
    const batchOpts = () => { const L = X.DB.batches.filter((b) => !bb.sess || b.session === bb.sess); if (!L.some((b) => b.id === bb.batch)) bb.batch = ""; return X.opt([["", "সব ব্যাচ"], ...L.map((b) => [b.id, U.batchLabel(b)])], bb.batch); };
    const list = () => {
      const q = bb.q.trim().toLowerCase();
      return pool().filter((s) => (!bb.sess || s.session === bb.sess) && (!bb.batch || s.batchId === bb.batch)
        && (!bb.g || (bb.g === "?" ? !groupOf(s) : groupOf(s) === bb.g))
        && (!q || window.SICStudentSearch.match(s, q)))
        .sort((a, b) => (groupOf(a) || "zz").localeCompare(groupOf(b) || "zz") || a.id.localeCompare(b.id));
    };
    const tel = (n, who) => n ? `<a class="bb-tel" href="tel:${esc(n)}">${esc(n)}</a>${who ? `<small>${esc(who)}</small>` : ""}` : '<span class="muted">—</span>';
    const draw = () => {
      // গ্রুপের ঘর: সেশন / ব্যাচ ফিল্টার মেনে কতজন
      const base = pool().filter((s) => (!bb.sess || s.session === bb.sess) && (!bb.batch || s.batchId === bb.batch));
      const cnt = (g) => base.filter((s) => (g === "?" ? !groupOf(s) : groupOf(s) === g)).length;
      $("#bbGroups").innerHTML = [["", "সব", base.length], ...GROUPS.map((g) => [g, g, cnt(g)]), ["?", "জানা নেই", cnt("?")]]
        .map(([g, l, n]) => `<button type="button" class="bb-g${bb.g === g ? " on" : ""}${g === "?" ? " unk" : ""}" data-g="${g}"><b>${l}</b><small>${bn(n)} জন</small></button>`).join("");
      const L = list();
      $("#bbRows").innerHTML = L.map((s, i) => `<tr${s.status === "inactive" ? ' class="off"' : ""}><td class="c">${bn(i + 1)}</td>
        <td><b>${esc(s.name)}</b><small>${esc(s.id)} · ${esc([s.session, X.batchName(s.batchId)].filter(Boolean).join(" · ") || "—")}${s.status === "inactive" ? " · নিষ্ক্রিয়" : ""}</small></td>
        <td class="c">${groupOf(s) ? `<span class="bb-badge">${groupOf(s)}</span>` : '<span class="muted">জানা নেই</span>'}</td>
        <td>${tel(s.phone)}</td><td>${tel(s.guardianPhone, [s.guardianName, s.guardianRelation && "(" + s.guardianRelation + ")"].filter(Boolean).join(" "))}</td>
        <td>${tel(s.fatherPhone, s.fatherName)}</td><td>${tel(s.motherPhone, s.motherName)}</td></tr>`).join("")
        || '<tr><td colspan="7" class="empty">এই খোঁজে কেউ নেই</td></tr>';
      document.querySelectorAll("#bbRows tr").forEach(tr => [...tr.cells].forEach((td,i) => { if(td.colSpan === 1) td.dataset.label = ["নং","শিক্ষার্থী","রক্তের গ্রুপ","শিক্ষার্থী","অভিভাবক","বাবা","মা"][i]; }));
    };
    $("#bbB").innerHTML = batchOpts();
    $("#bbGroups").onclick = (e) => { const t = e.target.closest("[data-g]"); if (t) { bb.g = t.dataset.g; draw(); } };
    $("#bbQ").oninput = (e) => { bb.q = e.target.value; draw(); };
    $("#bbS").onchange = (e) => { bb.sess = e.target.value; $("#bbB").innerHTML = batchOpts(); draw(); };
    $("#bbB").onchange = (e) => { bb.batch = e.target.value; draw(); };
    $("#bbOld").onchange = (e) => { bb.old = e.target.checked; draw(); };
    $("#bbPrint").onclick = () => {
      if (X.printPage) return X.printPage($(".bb", c));
      const L = list(); if (!L.length) return toast("এই খোঁজে কেউ নেই", true);
      X.printDoc("ব্লাড ব্যাংক", `<h2>ব্লাড ব্যাংক${bb.g ? " — " + (bb.g === "?" ? "গ্রুপ জানা নেই" : bb.g) : ""}</h2><p>${bn(L.length)} জন · ${U.date(U.today())}</p><table><thead><tr>${["নং", "আইডি", "নাম", "ব্যাচ", "গ্রুপ", "শিক্ষার্থী", "অভিভাবক", "বাবা", "মা"].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${L.map((s, i) => `<tr>${[bn(i + 1), s.id, s.name, X.batchName(s.batchId), groupOf(s) || "—", s.phone || "—", s.guardianPhone || "—", s.fatherPhone || "—", s.motherPhone || "—"].map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    };
    $("#bbXl").onclick = () => {
      const L = list();
      if (!L.length) return toast("এই খোঁজে কেউ নেই", true);
      U.xlsx(`blood-bank-${bb.g ? bb.g.replace("+", "pos").replace("-", "neg") + "-" : ""}${U.today()}.xlsx`, ["আইডি", "নাম", "সেশন", "ব্যাচ", "রক্তের গ্রুপ", "শিক্ষার্থীর নম্বর", "অভিভাবক", "অভিভাবকের নম্বর", "বাবা", "বাবার নম্বর", "মা", "মায়ের নম্বর"],
        L.map((s) => [s.id, s.name, s.session || "", X.batchName(s.batchId), groupOf(s) || "জানা নেই", s.phone || "", s.guardianName || "", s.guardianPhone || "", s.fatherName || "", s.fatherPhone || "", s.motherName || "", s.motherPhone || ""]));
    };
    draw();
  };
};
