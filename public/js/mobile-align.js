// মোবাইলের অ্যালাইনমেন্ট — সব পাতার জন্য এক জায়গায়।
// ১) গুটিয়ে যাওয়া চওড়া টেবিল কার্ড হয়; ২) দুই কলামের ঘরে কেউ একা পড়লে সে পুরো লাইন নেয়।
// শুধু চেহারার class বসায়; লেখা, বাটন বা হিসাব বদলায় না।
(() => {
  const MOBILE = window.matchMedia("(max-width: 650px)");
  const CARD_PAGES = new Set(["fees", "students", "enquiries", "sms", "results", "quiz", "evaluation", "student"]);
  const TITLE = /^(শিক্ষার্থী|শিক্ষার্থীর নাম|নাম|নাম ও মোবাইল|পরীক্ষা|ব্যাচ|কুইজ|সেশন)$/;
  const headText = (th) => [...th.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(" ");

  // টেবিলের কোন ঘর নাম, কোনটা বাটন, কোনটা পুরো লাইন নেবে
  const plan = (heads, cells) => {
    let title = heads.findIndex((h, i) => TITLE.test(h) && cells[i] && !cells[i].num);
    if (title < 0) title = 0;
    const kinds = cells.map((c, i) => i === title ? "ma-title" : c.empty ? "ma-empty" : c.button && !heads[i] ? "ma-acts" : c.button || c.field ? "ma-mixed" : c.block || c.length > 24 ? "ma-full" : "");
    const half = kinds.map((k, i) => (k === "" ? i : -1)).filter((i) => i >= 0);
    // পাশাপাশি জোড়া না মিললে একা ঘরটা পুরো লাইন
    let run = [];
    const flush = () => { if (run.length % 2) kinds[run.at(-1)] = "ma-line"; run = []; };
    kinds.forEach((k, i) => { if (half.includes(i)) run.push(i); else if (k !== "ma-empty" && k !== "ma-title") flush(); });
    flush();
    return kinds;
  };

  const cards = () => {
    const page = document.body.dataset.adminPage;
    document.querySelectorAll("#content table").forEach((table) => {
      if (table.matches(".mobile-record-table,.fr-tbl,.ek-sheet,.bk-lines") || table.closest("dialog") || !table.tHead) return;
      if (!CARD_PAGES.has(page)) return;
      const heads = [...table.querySelectorAll("thead th")].map(headText), rows = [...(table.tBodies[0]?.rows || [])];
      if (!rows.length || table.tHead.rows.length > 1 || heads.length < 3) return;
      if (rows[0].querySelector('input:not([type=checkbox]):not([type=radio])')) { table.classList.add("ma-scroll"); return; } // নম্বর / টাকা লেখার খাতা টেবিলই থাকে
      if (!table.classList.contains("ma-cards")) {
        if (heads.some((h) => /মেধা|Rank/.test(h)) || heads.length > 12) { table.classList.add("ma-scroll"); return; } // মেধাতালিকা: এক লাইনে, পাশে সরানো যায়
        if (getComputedStyle(table).display !== "table") return; // আগে থেকেই কার্ড
        if (MOBILE.matches && table.scrollWidth <= table.parentElement.clientWidth + 1 && ![...rows].slice(0, 5).some((r) => r.offsetHeight > 92)) return; // ঠিকমতো ধরছে
        table.classList.add("ma-cards");
        table.parentElement.classList.add("ma-cards-wrap");
      }
      for (const row of rows) {
        if (row._ma === row.cells.length + "|" + row.textContent.length) continue;
        row._ma = row.cells.length + "|" + row.textContent.length;
        const tds = [...row.cells];
        if (tds.some((td) => td.colSpan > 1)) { row.classList.add("ma-span"); continue; }
        const kinds = plan(heads, tds.map((td) => ({
          num: td.classList.contains("num"), empty: !td.textContent.trim() && !td.querySelector("img,input,select,button"),
          button: !!td.querySelector("button,a.btn"), field: !!td.querySelector("select,input"), block: !!td.querySelector(".rs-batch-list"), length: Math.max(0, ...[...td.childNodes].map((n) => n.textContent.trim().length)) })));
        tds.forEach((td, i) => { td.dataset.label = heads[i] || ""; td.classList.remove("ma-line", "ma-title", "ma-acts", "ma-mixed", "ma-full", "ma-empty"); if (kinds[i]) td.classList.add(kinds[i]); });
      }
    });
  };

  // দুই (বা তিন) সমান কলামের ঘরে একা পড়া ঘর
  const lonely = (grid) => {
    const style = getComputedStyle(grid);
    if (style.display !== "grid") return [];
    const cols = style.gridTemplateColumns.split(" ").map(parseFloat);
    if (cols.length < 2 || cols.length > 3 || cols.some((c) => !(c > 0)) || Math.max(...cols) / Math.min(...cols) > 1.15) return [];
    const lines = [];
    for (const child of grid.children) {
      const r = child.getBoundingClientRect();
      if (!r.width || !r.height || /absolute|fixed/.test(getComputedStyle(child).position)) continue;
      const line = lines.find((l) => r.top < l.bottom - 2 && r.bottom > l.top + 2);
      if (line) { line.items.push(child); line.top = Math.min(line.top, r.top); line.bottom = Math.max(line.bottom, r.bottom); } else lines.push({ top: r.top, bottom: r.bottom, items: [child], width: r.width });
    }
    if (lines.length < 2 || [...grid.children].some((c) => getComputedStyle(c).display === "contents")) return []; // ভেতরের ঘরগুলো আলাদা নিয়মে সাজানো
    return lines.filter((l) => l.items.length === 1 && l.width <= cols[0] * 1.1).map((l) => l.items[0]);
  };
  const GRIDS = "#content div,#content dl,#content form,#content section,#modal .fgrid,#app div,#app dl,.batches";
  const fill = () => {
    document.querySelectorAll(".ma-fill").forEach((el) => el.classList.remove("ma-fill"));
    if (!MOBILE.matches) return;
    const out = [];
    document.querySelectorAll(GRIDS).forEach((el) => { if (el.children.length > 1 && el.children.length < 60 && !el.closest("td,.ma-keep,.bs-overlay,.sdp-pop")) out.push(...lonely(el)); });
    document.querySelectorAll("#content table").forEach((table) => { // সব সারি এক রকম — একটা মেপে সবগুলোতে
      const rows = [...(table.tBodies[0]?.rows || [])].filter((r) => r.cells.length > 2), first = rows.find((r) => r.offsetHeight);
      if (!first || table.classList.contains("ma-cards")) return;
      const at = lonely(first).map((td) => td.cellIndex);
      if (at.length) for (const r of rows) for (const i of at) if (r.cells[i]) out.push(r.cells[i]);
    });
    out.forEach((el) => el.classList.add("ma-fill"));
  };

  let timer = 0;
  const run = () => { timer = 0; cards(); fill(); };
  const later = (ms = 60) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  new MutationObserver(() => later()).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", () => later(80));
  document.addEventListener("change", () => later(80));
  MOBILE.addEventListener?.("change", () => later());
  later(0);
  if (window.__MA_TEST__) window.__MA_TEST__({ plan, lonely });
})();
