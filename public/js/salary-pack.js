// সব ব্যাচের বেতন কার্ড একসাথে: প্রতি ব্যাচের রঙিন ও প্রিন্টের PDF বানিয়ে এক ZIP-এ।
// কার্ডের HTML (admin.js-এর printSalaryCards) লুকানো iframe-এ বসিয়ে জায়গার মাপ নেওয়া হয়, তারপর সেই মাপে
// PDF-এ লেখা ও দাগ ভেক্টর হিসেবে আঁকা হয় (ছবি নয়) — তাই জুম বা প্রিন্টে ফাটে না। সব কাজ ব্রাউজারেই হয়, কোনো তথ্য বাইরে যায় না।
import * as hb from "/vendor/harfbuzz-1.6.4/index.js";

const MM = 96 / 25.4, enc = new TextEncoder();
const FONT_FILES = {
  br: "/fonts/Bornomala-Regular.ttf", bb: "/fonts/Bornomala-Bold.ttf", dg: "/fonts/tiro-digits-bold.ttf",
  h5: "/fonts/HindSiliguri-Medium.ttf", h6: "/fonts/HindSiliguri-SemiBold.ttf", h7: "/fonts/HindSiliguri-Bold.ttf",
};
const LOCAL_FACES = [[500, "Medium"], [600, "SemiBold"], [700, "Bold"]]
  .map(([w, n]) => `@font-face{font-family:'Hind Siliguri';src:url('${location.origin}/fonts/HindSiliguri-${n}.ttf') format('truetype');font-weight:${w};font-style:normal}`).join("");
const IMAGES = { color: "/images/logo-print-hq.png", mono: "/images/logo-print-mono.png", sign: "/images/signature.png" };

const n2 = (v) => String(Math.round(v * 1000) / 1000);
const deflate = async (bytes) => {
  if (typeof CompressionStream === "undefined") return { bytes, filter: "" };
  const out = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
  return { bytes: new Uint8Array(out), filter: "/Filter /FlateDecode " };
};
const getBytes = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error("ফাইল পাওয়া যায়নি: " + url); return r.arrayBuffer(); };

let fontsReady = null;
const loadFonts = () => (fontsReady ||= Promise.all(Object.entries(FONT_FILES).map(async ([key, url]) => {
  const face = new hb.Face(new hb.Blob(await getBytes(url)));
  return [key, { key, font: new hb.Font(face), upem: face.upem, paths: new Map(), shaped: new Map() }];
})).then(Object.fromEntries).catch((e) => { fontsReady = null; throw e; }));

// ছবি একবারই তৈরি হয়; প্রতিটা PDF-এ একবার করে বসে
const imageCache = new Map();
const loadImage = (key) => {
  if (!imageCache.has(key)) imageCache.set(key, (async () => {
    const img = new Image(); img.src = IMAGES[key]; await img.decode();
    const w = Math.min(1200, img.naturalWidth), h = Math.round((img.naturalHeight * w) / img.naturalWidth);
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3), alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { alpha[i] = px[i * 4 + 3]; if (alpha[i]) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; } }
    return { w, h, rgb: await deflate(rgb), alpha: await deflate(alpha) };
  })());
  return imageCache.get(key);
};

// ---------- লেখা ----------
const isDigit = (c) => c >= 0x9e6 && c <= 0x9ef, isMark = (c) => (c >= 0x981 && c <= 0x983) || (c >= 0x9bc && c <= 0x9d7 && c !== 0x9bd && c !== 0x9ce) || c === 0x200c || c === 0x200d;
function shapeRun(F, text) {
  if (F.shaped.has(text)) return F.shaped.get(text);
  const buf = new hb.Buffer(); buf.addText(text); buf.guessSegmentProperties(); hb.shape(F.font, buf);
  const infos = buf.getGlyphInfos(), pos = buf.getGlyphPositions();
  const out = infos.map((g, i) => ({ g: g.codepoint, ax: pos[i].xAdvance, dx: pos[i].xOffset, dy: pos[i].yOffset }));
  F.shaped.set(text, out); return out;
}
const hasGlyph = (F, ch) => { F.has ||= new Map(); if (!F.has.has(ch)) F.has.set(ch, shapeRun(F, ch).every((x) => x.g !== 0)); return F.has.get(ch); };
function runsOf(fonts, family, weight, text) {
  const hind = fonts[weight >= 700 ? "h7" : weight >= 600 ? "h6" : "h5"], first = /Bornomala/.test(family) ? fonts[weight > 500 ? "bb" : "br"] : null;
  const pick = (ch) => (first && hasGlyph(first, ch) ? first : isDigit(ch.codePointAt(0)) ? fonts.dg : hind);
  const runs = []; let last = null;
  for (const ch of text) {
    const F = last && (isMark(ch.codePointAt(0)) || (ch === " " && last.F !== fonts.dg)) ? last.F : pick(ch);
    if (last && last.F === F) last.t += ch; else runs.push((last = { F, t: ch }));
  }
  return runs;
}
// একটা লেখার টুকরো কোন কোন লাইনে পড়েছে
function linesOf(node, doc) {
  const range = doc.createRange(), lines = [], text = node.data;
  const add = (from, to) => {
    range.setStart(node, from); range.setEnd(node, to);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!rects.length) return;
    if (rects.length > 1 && Math.abs(rects[0].top - rects[rects.length - 1].top) > 2) { // লম্বা শব্দ মাঝখানে ভেঙেছে
      let i = from;
      const parts = typeof Intl !== "undefined" && Intl.Segmenter ? [...new Intl.Segmenter("bn").segment(text.slice(from, to))].map((x) => x.segment) : [...text.slice(from, to)];
      if (parts.length > 1) { for (const p of parts) { add(i, i + p.length); i += p.length; } return; }
    }
    const r = rects[0], last = lines[lines.length - 1];
    if (last && Math.abs(last.top - r.top) < 2) { last.to = to; last.right = rects[rects.length - 1].right; } else lines.push({ from, to, top: r.top, height: r.height, left: r.left, right: rects[rects.length - 1].right });
  };
  for (const m of text.matchAll(/\S+/g)) add(m.index, m.index + m[0].length);
  return lines.map((l) => ({ ...l, text: text.slice(l.from, l.to).replace(/\s+/g, " ") }));
}

// ---------- একটা পাতার আঁকা ----------
const colorOf = (css) => { const m = /rgba?\(([^)]+)\)/.exec(css); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return v.length > 3 && v[3] === 0 ? null : v.slice(0, 3).map((x) => n2(x / 255)).join(" "); };
function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (!(r > 0)) return `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re`;
  const k = r * 0.5523, p = (...a) => a.map(n2).join(" ");
  return `${p(x + r, y)} m ${p(x + w - r, y)} l ${p(x + w - r + k, y, x + w, y + r - k, x + w, y + r)} c ${p(x + w, y + h - r)} l ${p(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h)} c ${p(x + r, y + h)} l ${p(x + r - k, y + h, x, y + h - r + k, x, y + h - r)} c ${p(x, y + r)} l ${p(x, y + r - k, x + r - k, y, x + r, y)} c h`;
}
function paintPage(pg, win, ctx) {
  const doc = win.document, base = pg.getBoundingClientRect(), ops = [], { fonts, used, mode, measure } = ctx;
  const X = (v) => v - base.left, Y = (v) => v - base.top;
  const fill = (color, path) => color && ops.push(`${color} rg ${path} f`);
  const ascent = (font) => { if (!measure.cache.has(font)) { measure.g.font = font; const m = measure.g.measureText("ক"); measure.cache.set(font, [Math.round(m.fontBoundingBoxAscent), Math.round(m.fontBoundingBoxDescent)]); } return measure.cache.get(font); };
  const drawText = (node, cs) => {
    const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400, color = colorOf(cs.color) || "0 0 0", sp = parseFloat(cs.letterSpacing) || 0;
    for (const line of linesOf(node, doc)) {
      const [asc, desc] = ascent(`${weight} ${size}px ${cs.fontFamily}`), y = Y(line.top) + (line.height - asc - desc) / 2 + asc;
      const glyphs = []; let x = 0;
      for (const run of runsOf(fonts, cs.fontFamily, weight, line.text)) {
        const s = size / run.F.upem;
        for (const q of shapeRun(run.F, run.t)) { glyphs.push([run.F, q.g, x + q.dx * s, -q.dy * s, s]); x += q.ax * s + (q.ax ? sp : 0); }
      }
      const want = line.right - line.left, fit = x > 0 && Math.abs(want / x - 1) < 0.25 ? want / x : 1; // ব্রাউজারের মাপের সঙ্গে হুবহু মেলানো
      ops.push(`${color} rg`);
      for (const [F, g, gx, gy, s] of glyphs) {
        const name = F.key + g;
        if (!F.paths.has(g)) F.paths.set(g, F.font.glyphToPath(g));
        if (!F.paths.get(g)) continue;
        used.set(name, [F, g]);
        ops.push(`q ${(s * fit).toFixed(6)} 0 0 ${(-s).toFixed(6)} ${n2(X(line.left) + gx * fit)} ${n2(y + gy)} cm /${name} Do Q`);
      }
    }
  };
  const walk = (el) => {
    const cs = win.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    const r = el.getBoundingClientRect(), x = X(r.left), y = Y(r.top), w = r.width, h = r.height, rad = parseFloat(cs.borderTopLeftRadius) || 0;
    if (el.tagName === "IMG") {
      const key = el.classList.contains("card-signature") ? "sign" : mode, im = ctx.images[key], k = Math.min(w / im.w, h / im.h), iw = im.w * k, ih = im.h * k;
      ctx.usedImages.add(key);
      ops.push(`q ${n2(iw)} 0 0 ${n2(-ih)} ${n2(x + (w - iw) / 2)} ${n2(y + (h + ih) / 2)} cm /Im${key} Do Q`);
      return;
    }
    fill(colorOf(cs.backgroundColor), roundRect(x, y, w, h, rad));
    const sides = ["Top", "Right", "Bottom", "Left"].map((s) => ({ w: cs[`border${s}Style`] === "none" ? 0 : parseFloat(cs[`border${s}Width`]) || 0, c: colorOf(cs[`border${s}Color`]) }));
    const cell = el.tagName === "TD" || el.tagName === "TH", clip = cs.overflowX === "hidden" && rad > 0;
    const border = () => {
      if (sides.every((s) => s.w && s.c && s.w === sides[0].w && s.c === sides[0].c) && !cell) {
        const b = sides[0].w; ops.push(`${sides[0].c} RG ${n2(b)} w ${roundRect(x + b / 2, y + b / 2, w - b, h - b, Math.max(0, rad - b / 2))} S`); return;
      }
      const [t, rt, b, l] = sides, o = cell ? 0.5 : 0; // collapse করা ছকে দাগ ঘরের কিনারার ঠিক মাঝে
      if (t.w) fill(t.c, `${n2(x - o)} ${n2(y - o * t.w)} ${n2(w + 2 * o)} ${n2(t.w)} re`);
      if (b.w) fill(b.c, `${n2(x - o)} ${n2(y + h - (cell ? b.w / 2 : b.w))} ${n2(w + 2 * o)} ${n2(b.w)} re`);
      if (l.w) fill(l.c, `${n2(x - o * l.w)} ${n2(y)} ${n2(l.w)} ${n2(h)} re`);
      if (rt.w) fill(rt.c, `${n2(x + w - (cell ? rt.w / 2 : rt.w))} ${n2(y)} ${n2(rt.w)} ${n2(h)} re`);
    };
    if (clip) ops.push(`q ${roundRect(x, y, w, h, rad)} W n`); else border();
    for (const n of el.childNodes) { if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && n.data.trim()) drawText(n, cs); }
    if (clip) { ops.push("Q"); border(); }
    if (el.classList.contains("sg")) { const c = mode === "mono" ? "0 0 0" : "0.114 0.169 0.157"; fill(c, `${n2(x + (w - 32 * MM) / 2)} ${n2(y)} ${n2(32 * MM)} 0.8 re`); }
  };
  pg.querySelectorAll(".cd").forEach((cd, i) => {
    if (i) { // কাটার দাগ ও কাঁচি
      const r = cd.getBoundingClientRect(), y = Y(r.top) + 1.2 - 2.6 * MM, x0 = X(r.left) - 2.5 * MM, c = mode === "mono" ? "0.6 0.6 0.6" : "0.541 0.604 0.584", s = mode === "mono" ? "0.33 0.33 0.33" : "0.373 0.435 0.416";
      ops.push(`q ${c} RG 1 w [4 3] 0 d ${n2(x0 + 9)} ${n2(y)} m ${n2(X(r.right) + 2.5 * MM)} ${n2(y)} l S Q`);
      const ring = (cx, cy) => roundRect(cx - 1.7, cy - 1.7, 3.4, 3.4, 1.7);
      ops.push(`q ${s} RG 0.9 w ${ring(x0 - 1, y - 2.4)} S ${ring(x0 - 1, y + 2.4)} S ${n2(x0 + 0.5)} ${n2(y - 1.6)} m ${n2(x0 + 8)} ${n2(y + 1.9)} l ${n2(x0 + 0.5)} ${n2(y + 1.6)} m ${n2(x0 + 8)} ${n2(y - 1.9)} l S Q`);
    }
    walk(cd);
  });
  return ops.join("\n");
}

// ---------- PDF ----------
const svgToPdf = (d) => { // গ্লিফের SVG path → PDF path (font unit)
  const out = []; let x = 0, y = 0;
  for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = (m[2].match(/-?[\d.]+/g) || []).map(Number);
    if (m[1] === "Z") out.push("h");
    else if (m[1] === "M" || m[1] === "L") { [x, y] = v; out.push(`${n2(x)} ${n2(y)} ${m[1] === "M" ? "m" : "l"}`); }
    else if (m[1] === "Q") { const [a, b, c, e] = v; out.push([x + (2 * (a - x)) / 3, y + (2 * (b - y)) / 3, c + (2 * (a - c)) / 3, e + (2 * (b - e)) / 3, c, e].map(n2).join(" ") + " c"); x = c; y = e; }
    else { out.push(v.map(n2).join(" ") + " c"); [x, y] = v.slice(4); }
  }
  return out.join(" ") + " f";
};
async function makePdf(pages, used, images, usedImages, title) {
  const objs = [null, null, null], add = (o) => objs.push(o) - 1; // ০ ফাঁকা, ১ catalog, ২ pages
  const stream = async (dict, text, packed) => { const z = packed || (await deflate(enc.encode(text))); return { dict: `<<${dict}${z.filter}/Length ${z.bytes.length}>>`, bytes: z.bytes }; };
  const res = [];
  for (const [name, [F, g]] of used) { F.forms ||= new Map(); if (!F.forms.has(g)) F.forms.set(g, await stream("/Type /XObject /Subtype /Form /BBox [-6000 -6000 9000 9000] ", svgToPdf(F.paths.get(g)))); res.push(`/${name} ${add(F.forms.get(g))} 0 R`); }
  for (const key of usedImages) {
    const im = images[key], dim = `/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /BitsPerComponent 8 `;
    const mask = add(await stream(dim + "/ColorSpace /DeviceGray ", "", im.alpha));
    res.push(`/Im${key} ${add(await stream(dim + `/ColorSpace /DeviceRGB /SMask ${mask} 0 R `, "", im.rgb))} 0 R`);
  }
  const resId = add({ dict: `<</XObject <<${res.join(" ")}>>>>` }), kids = [];
  for (const ops of pages) {
    const body = add(await stream("", `0.75 0 0 -0.75 17.008 824.882 cm\n${ops}`));
    kids.push(add({ dict: `<</Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources ${resId} 0 R /Contents ${body} 0 R>>` }));
  }
  objs[1] = { dict: "<</Type /Catalog /Pages 2 0 R /ViewerPreferences <</DisplayDocTitle true>>>>" };
  objs[2] = { dict: `<</Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => k + " 0 R").join(" ")}]>>` };
  const info = add({ dict: `<</Title <FEFF${[...title].flatMap((c) => c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)]).map((v) => v.toString(16).padStart(4, "0")).join("")}>>>` });
  const parts = []; let off = 0; const at = [];
  const put = (v) => { const b = typeof v === "string" ? enc.encode(v) : v; parts.push(b); off += b.length; };
  put("%PDF-1.5\n"); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  for (let i = 1; i < objs.length; i++) { at[i] = off; put(`${i} 0 obj\n${objs[i].dict}`); if (objs[i].bytes) { put("\nstream\n"); put(objs[i].bytes); put("\nendstream"); } put("\nendobj\n"); }
  const xref = off;
  put(`xref\n0 ${objs.length}\n0000000000 65535 f \n${at.slice(1).map((v) => String(v).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${objs.length} /Root 1 0 R /Info ${info} 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

// ---------- ZIP (PDF আগেই সংকুচিত, তাই শুধু একসাথে রাখা) ----------
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function makeZip(files) {
  const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = []; let off = 0;
  for (const { name, bytes } of files) {
    const nb = enc.encode(name), crc = crc32(bytes), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, bytes.length, true); v.setUint32(o + 18, bytes.length, true); v.setUint16(o + 22, nb.length, true); };
    h.setUint32(0, 0x04034b50, true); common(h, 4);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); common(c, 6); c.setUint32(42, off, true);
    parts.push(h.buffer, nb, bytes); central.push(c.buffer, nb); off += 30 + nb.length + bytes.length;
  }
  const size = central.reduce((t, b) => t + b.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
}

// batches: [{ name, html }] — html হলো printSalaryCards-এর পুরো পাতা
// tag: ফাইলের নামে বাড়তি শব্দ; all: দিলে সব ব্যাচের প্রিন্টের (সাদাকালো) পাতা একসাথে এই নামে আরেকটা PDF
export async function salaryCardsZip(batches, onProgress = () => {}, { tag = "", all = "" } = {}) {
  const fonts = await loadFonts(), images = Object.fromEntries(await Promise.all(Object.keys(IMAGES).map(async (k) => [k, await loadImage(k)])));
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:0;top:0;width:820px;height:1160px;border:0;opacity:0;pointer-events:none;z-index:-1";
  document.body.append(frame);
  const allPrint = { pages: [], used: new Map(), usedImages: new Set() };
  const files = [], safe = (s) => s.replace(/[\\/:*?"<>|]+/g, "-").trim();
  try {
    for (let i = 0; i < batches.length; i++) {
      onProgress(i, batches.length, batches[i].name);
      const html = batches[i].html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link [^>]*>/g, "")
        .replace("</head>", `<style>${LOCAL_FACES}html{-webkit-text-size-adjust:none;text-size-adjust:none}.pb{display:none}.pg{margin:0!important;box-shadow:none!important;grid-template-rows:repeat(3,94mm)!important}</style></head>`);
      await new Promise((ok) => { frame.onload = ok; frame.srcdoc = html; });
      const win = frame.contentWindow, doc = win.document;
      doc.body.getBoundingClientRect(); await doc.fonts.ready;
      const measure = { g: doc.createElement("canvas").getContext("2d"), cache: new Map() };
      for (const mode of ["color", "mono"]) {
        doc.body.className = mode;
        doc.querySelectorAll(".card-one-line").forEach((el) => { // admin.js-এর fitSalaryCardLines-এর মতো
          el.style.removeProperty("font-size");
          let size = parseFloat(win.getComputedStyle(el).fontSize) || 12;
          while (el.scrollWidth > el.clientWidth + 1 && size > 6) { size -= 0.2; el.style.setProperty("font-size", size + "px", "important"); }
        });
        const ctx = { fonts, images, mode, measure, used: new Map(), usedImages: new Set() };
        const pages = [...doc.querySelectorAll(".pg")].map((pg) => paintPage(pg, win, ctx));
        if (all && mode === "mono") { allPrint.pages.push(...pages); ctx.used.forEach((v, k) => allPrint.used.set(k, v)); ctx.usedImages.forEach((k) => allPrint.usedImages.add(k)); }
        const label = mode === "color" ? "Color" : "Print";
        files.push({ name: `${label}/${safe(batches[i].name)}${tag ? " " + tag : ""} ${label}.pdf`, bytes: await makePdf(pages, ctx.used, images, ctx.usedImages, `বেতন কার্ড — ${batches[i].name}`) });
      }
      await new Promise((ok) => setTimeout(ok)); // পর্দা যেন আটকে না থাকে
    }
  } finally { frame.remove(); }
  files.sort((a, b) => a.name.localeCompare(b.name));
  if (all) files.push({ name: `${safe(all)}.pdf`, bytes: await makePdf(allPrint.pages, allPrint.used, images, allPrint.usedImages, "বেতন কার্ড — সব ব্যাচ") });
  onProgress(batches.length, batches.length, "");
  return { blob: makeZip(files), files: files.length };
}
