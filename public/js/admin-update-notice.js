// সাইট হালনাগাদ হলে খোলা অ্যাডমিন পাতায় "রিফ্রেশ করুন" বার্তা। নিজে থেকে রিফ্রেশ করে না — সেভ না করা কাজ যেন না হারায়।
(() => {
  const EVERY_MS = 3 * 60 * 1000, MIN_GAP_MS = 45 * 1000, SNOOZE_MS = 15 * 60 * 1000;

  // পাতার সব নিজস্ব CSS / JS-এর "পথ?v=সংস্করণ" তালিকা
  const assetsOf = (doc) => [...doc.querySelectorAll('script[src], link[rel="stylesheet"][href]')]
    .map((el) => el.getAttribute("src") || el.getAttribute("href"))
    .filter((url) => url && url.startsWith("/") && url.includes("?v="));

  // সার্ভারের পাতায় এমন কিছু আছে কি, যা এই খোলা পাতায় নেই
  const isNewer = (open, latest) => latest.length > 0 && latest.some((url) => !open.includes(url));

  const mine = assetsOf(document);
  let last = 0, snoozedUntil = 0, box = null;

  function show() {
    if (box || Date.now() < snoozedUntil) return;
    box = document.createElement("div");
    box.className = "sic-update no-print";
    box.setAttribute("role", "status");
    box.innerHTML = '<span>নতুন সংস্করণ এসেছে</span><button type="button" data-go>রিফ্রেশ করুন</button><button type="button" data-later aria-label="পরে">✕</button>';
    box.querySelector("[data-go]").onclick = () => location.reload(); // সেভ না করা কাজ থাকলে পাতার নিজের সতর্কতা আগে আসে
    box.querySelector("[data-later]").onclick = () => { snoozedUntil = Date.now() + SNOOZE_MS; box.remove(); box = null; };
    document.body.append(box);
  }

  async function check() {
    if (box || document.hidden || Date.now() - last < MIN_GAP_MS || Date.now() < snoozedUntil) return;
    last = Date.now();
    try {
      const response = await fetch("/admin", { cache: "no-store" });
      if (!response.ok) return;
      const latest = assetsOf(new DOMParser().parseFromString(await response.text(), "text/html"));
      if (isNewer(mine, latest)) show();
    } catch {} // ইন্টারনেট না থাকলে চুপচাপ — পরে আবার দেখবে
  }

  setInterval(check, EVERY_MS);
  document.addEventListener("visibilitychange", check); // অ্যাপে ফিরে এলেই
  window.addEventListener("focus", check);
  window.SICUpdateNotice = { check, assetsOf, isNewer };
})();
