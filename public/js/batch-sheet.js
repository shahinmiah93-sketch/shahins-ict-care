// মোবাইলে ব্যাচ বাছাই — ফোনের সাধারণ তালিকার বদলে নিচ থেকে ওঠা সুন্দর তালিকা।
// যে select-এ ব্যাচের তালিকা আছে ("27-A (শনি, সোম, বুধ · সকাল ৭:০০)" ধাঁচের লেখা) সেটা নিজে থেকেই চেনা হয়; অন্য তালিকায় চাইলে data-sheet দিতে হয়।
// select আগের মতোই থাকে (মান ও change ইভেন্ট একই), শুধু ছোট পর্দায় একটা বাটন তার জায়গা নেয়।
(() => {
  const MOBILE = window.matchMedia("(max-width: 700px)");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // "★ 27-A (শনি, সোম, বুধ · সকাল ৭:০০) — বর্তমান ব্যাচ" → নাম, দিন, সময়, বর্তমান কিনা
  const parse = (text) => {
    let t = String(text || "").trim(), current = false, note = "";
    if (t.startsWith("★ ")) { current = true; t = t.slice(2); }
    t = t.replace(/\s+—\s+বর্তমান ব্যাচ$/, () => { current = true; return ""; });
    t = t.replace(/\s+—\s+(.+)$/, (_, n) => { note = n; return ""; });
    const m = /^(.+?)\s*\((.+)\)$/.exec(t);
    if (!m) return { name: t, days: "", time: "", current, note };
    const parts = m[2].split(" · ");
    return { name: m[1], days: parts[0] || "", time: parts.slice(1).join(" · "), current, note };
  };

  const DAY = /শনি|রবি|সোম|মঙ্গল|বুধ|বৃহ|শুক্র/;
  // শিক্ষার্থীর তালিকা: লেখা শুরু হয় রোল দিয়ে, যেটা option-এর মানও ("270251 · আরমান")
  const student = (o) => {
    const m = /^(\S*\d\S*) (?:·|—) (.+)$/.exec(String(o?.textContent || "").trim());
    if (!m || m[1] !== o.value) return null;
    return { roll: m[1], name: m[2].replace(/ \([^()]*\([^()]*\)[^()]*\)$/, "").split(" · ")[0], off: / · নিষ্ক্রিয়$/.test(m[2]) };
  };
  const listsStudents = (select) => [...select.options].some((o) => student(o));
  const face = (st) => `<i class="sp-roll">${esc(st.roll)}</i><b class="sp-name">${esc(st.name)}</b>${st.off ? '<em class="sp-off">নিষ্ক্রিয়</em>' : ""}`;
  const wanted = (select) => select.hasAttribute("data-sheet") || (!select.multiple && listsStudents(select)) || (!select.multiple && [...select.options].some((o) => { const t = parse(o.textContent); return t.days && DAY.test(t.days); }));

  const titleOf = (select) => {
    const label = select.closest("label");
    const own = label ? [...label.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").replace(/\*$/, "").trim() : "";
    return own || select.getAttribute("aria-label") || select.closest("td")?.dataset.l || "ব্যাচ বেছে নিন";
  };

  // বইয়ের নাম এক লাইনে রাখা: জায়গা কম হলে অক্ষর একটু ছোট হয়; তবু না আঁটলে তবেই দুই লাইন
  const fit = (root) => root.querySelectorAll(".bs-fit").forEach((el) => {
    if (!el.clientWidth) return;
    el.classList.remove("bs-wrap");
    el.style.fontSize = "";
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth && size > 12) el.style.fontSize = (size -= 0.5) + "px";
    if (el.scrollWidth > el.clientWidth) el.classList.add("bs-wrap");
  });
  const bookTitle = (option) => option.textContent.replace(/\s*—\s*স্টক নেই$/, "").replace(/\s*\((?:বই|শিট)\)$/, "");

  const paint = (select) => {
    const button = select._sheetButton;
    if (!button) return;
    const option = select.options[select.selectedIndex];
    const info = option && option.value ? parse(option.textContent) : null;
    button.disabled = select.disabled;
    const key = (option ? option.value + "|" + option.textContent : "") + select.disabled;
    if (button._key === key) return;
    button._key = key;
    if (select.hasAttribute("data-book-picker")) {
      button.classList.add("bs-book-field");
      button.innerHTML = `<span class="bs-fit${option?.value ? "" : " bs-none"}">${esc(option?.value ? bookTitle(option) : "বই / শিট বেছে নিন")}</span><i aria-hidden="true">⌄</i>`;
      requestAnimationFrame(() => fit(button));
      return;
    }
    const st = student(option);
    button.classList.toggle("bs-stu-field", !!st);
    if (st) { button.innerHTML = `<span class="bs-stu-face">${face(st)}</span><i aria-hidden="true">⌄</i>`; return; }
    button.innerHTML = info
      ? `<span class="bs-main"><b>${esc(info.name)}</b>${info.current ? '<em class="bs-now">বর্তমান</em>' : ""}</span>
         <small>${esc([info.days, info.time].filter(Boolean).join(" · "))}</small><i aria-hidden="true">⌄</i>`
      : `<span class="bs-main bs-empty">${esc(option ? option.textContent : "ব্যাচ বেছে নিন")}</span><i aria-hidden="true">⌄</i>`;
  };

  const close = () => {
    const sheet = document.querySelector(".bs-overlay");
    if (!sheet) return;
    sheet.classList.remove("open");
    document.documentElement.classList.remove("bs-lock");
    setTimeout(() => sheet.remove(), 180);
    sheet._select?._sheetButton?.focus();
  };

  const open = (select) => {
    document.querySelectorAll(".bs-overlay").forEach((old) => old.remove());
    const rows = [];
    for (const node of select.children) {
      if (node.tagName === "OPTGROUP") {
        rows.push(`<h4>${esc(node.label)}</h4>`);
        for (const o of node.children) rows.push(item(o, select));
      } else rows.push(item(node, select));
    }
    const find = select.options.length > 12 && listsStudents(select);
    const overlay = document.createElement("div");
    overlay.className = "bs-overlay" + (select.hasAttribute("data-book-picker") ? " bs-book-picker" : "");
    overlay._select = select;
    overlay.innerHTML = `<div class="bs-sheet" role="dialog" aria-modal="true" aria-label="${esc(titleOf(select))}">
      <div class="bs-head"><span class="bs-grip"></span><h3>${esc(titleOf(select))}</h3><button type="button" class="bs-x" aria-label="বন্ধ করুন">✕</button></div>
      ${find ? '<div class="bs-find"><input type="search" autocomplete="off" placeholder="রোল বা নাম লিখে খুঁজুন" aria-label="শিক্ষার্থী খুঁজুন"></div>' : ""}
      <div class="bs-list">${rows.join("")}<p class="bs-none-found" hidden>কোনো শিক্ষার্থী মেলেনি</p></div></div>`;
    if (find) {
      const input = overlay.querySelector(".bs-find input"), norm = (v) => String(v).normalize("NFKC").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)).trim().toLowerCase();
      const items = [...overlay.querySelectorAll(".bs-item")].map((el) => [el, norm(el.dataset.bsFind || "")]);
      input.oninput = (event) => {
        event.stopPropagation();
        const q = norm(input.value); let shown = 0;
        for (const [el, text] of items) { el.hidden = !!q && !text.includes(q); if (!el.hidden) shown++; }
        overlay.querySelector(".bs-none-found").hidden = shown > 0;
        overlay.querySelector(".bs-list").scrollTop = 0;
      };
      input.onkeydown = (event) => { if (event.key === "Enter") event.preventDefault(); }; // ফর্ম যেন জমা না হয়
    }
    // খোলা dialog-এর ভেতরের তালিকা dialog-এর উপরেই উঠতে হবে (নইলে পেছনে ঢাকা পড়ে)
    const dialog = select.closest("dialog[open]");
    (dialog || document.body).append(overlay);
    if (dialog && overlay.showPopover) { overlay.setAttribute("popover", "manual"); overlay.showPopover(); }
    document.documentElement.classList.add("bs-lock");
    requestAnimationFrame(() => overlay.classList.add("open"));
    fit(overlay);
    overlay.querySelector(".bs-on")?.scrollIntoView({ block: "center" });
    overlay.onclick = (event) => {
      if (event.target === overlay || event.target.closest(".bs-x")) return close();
      const pick = event.target.closest("[data-bs-value]");
      if (!pick) return;
      const value = pick.dataset.bsValue;
      if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      paint(select);
      close();
    };
  };

  const item = (option, select) => {
    const selected = option.value === select.value;
    if (select.hasAttribute("data-book-picker") && option.value) {
      const note = option.dataset.note || (option.disabled ? "স্টক নেই" : "স্টকে আছে");
      return `<button type="button" class="bs-item bs-book-item${selected ? " bs-on" : ""}" data-bs-value="${esc(option.value)}"${option.disabled ? " disabled" : ""}><span class="bs-code"><b>${esc(option.dataset.kind || "বই")}</b></span><span class="bs-book-text"><b class="bs-fit">${esc(bookTitle(option))}</b><small>${esc(note)}</small></span><span class="bs-tick">${selected ? "✓" : ""}</span></button>`;
    }
    const st = student(option);
    if (st) return `<button type="button" class="bs-item bs-stu${selected ? " bs-on" : ""}" data-bs-value="${esc(option.value)}" data-bs-find="${esc(st.roll + " " + st.name)}"${option.disabled ? " disabled" : ""}><span class="bs-stu-face">${face(st)}</span><span class="bs-tick">${selected ? "✓" : ""}</span></button>`;
    if (!option.value || !parse(option.textContent).days) { // "সব ব্যাচ", "বেছে নিন", "অনলাইন শিক্ষার্থী" ইত্যাদি
      return `<button type="button" class="bs-item bs-plain${selected ? " bs-on" : ""}" data-bs-value="${esc(option.value)}"${option.disabled ? " disabled" : ""}><span>${esc(option.textContent)}</span><span class="bs-tick">${selected ? "✓" : ""}</span></button>`;
    }
    const info = parse(option.textContent);
    const dayShade=/(?:শনি|শনিবার|Saturday|\bSat\b)/i.test(info.days)?" bs-saturday":/(?:রবি|রবিবার|Sunday|\bSun\b)/i.test(info.days)?" bs-sunday":"";
    return `<button type="button" class="bs-item${dayShade}${selected ? " bs-on" : ""}${info.current ? " bs-cur" : ""}" data-bs-value="${esc(option.value)}"${option.disabled ? " disabled" : ""}>
      <span class="bs-code"><b>${esc(info.name)}</b>${info.current ? "<small>বর্তমান</small>" : ""}</span>
      <span class="bs-body">
        ${info.days ? `<span class="bs-days">${esc(info.days)}</span>` : ""}
        ${info.time ? `<span class="bs-time">${esc(info.time)}</span>` : ""}
        ${info.note ? `<em class="bs-note">${esc(info.note)}</em>` : ""}
      </span>
      <span class="bs-tick">${selected ? "✓" : ""}</span>
    </button>`;
  };

  const enhance = (select) => {
    if (select._sheetButton || !wanted(select)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bs-field";
    select.after(button);
    select._sheetButton = button;
    select.classList.add("bs-native");
    button.onclick = () => { if (!select.disabled) open(select); };
    select.addEventListener("change", () => paint(select));
    new MutationObserver(() => paint(select)).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    paint(select);
  };

  const scan = (root = document) => root.querySelectorAll?.("select").forEach(enhance);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.target.nodeName === "SELECT" || m.target.nodeName === "OPTGROUP") { const select = m.target.closest("select"); if (select) enhance(select); continue; } // পরে ভরা তালিকা
      for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.nodeName === "SELECT") enhance(n); else scan(n); }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  // কোডে সরাসরি মান বদলালে (change ছাড়া) বাটন যেন পিছিয়ে না থাকে
  const repaint = () => document.querySelectorAll("select.bs-native").forEach((s) => s._sheetButton && paint(s));
  setInterval(repaint, 1500);
  for (const type of ["input", "click"]) document.addEventListener(type, () => requestAnimationFrame(repaint)); // খুঁজে বাছলে সঙ্গে সঙ্গে
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.querySelector(".bs-overlay")) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  MOBILE.addEventListener?.("change", () => { if (!MOBILE.matches) close(); });
  scan();
})();
