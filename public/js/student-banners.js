// Student dashboard uses the same carousel layout and controls as the home page.
window.SICStudentBanners=function(el,initial,seconds,refresh){
 const esc=U.esc,bn=U.bn,$=(q,r=el)=>U.$(q,r),$$=(q,r=el)=>U.$$(q,r);
 el.innerHTML='<section id="banners" class="bnr student-banner-section" aria-label="বিজ্ঞাপন" hidden><div id="bnrStage" class="bnr-stage" role="region" aria-label="বিজ্ঞাপনের স্লাইডার"></div></section>';
  let allBanners = initial || [];
  let bannerTimer, bannerKey;
  function renderBanners(){
    const banners=allBanners.filter(b=>(!b.startsAt || Date.parse(b.startsAt)<=Date.now()) && (!b.expiresAt || Date.parse(b.expiresAt)>Date.now()));
    const key=banners.map(b=>b.id).join(',');if(key===bannerKey)return;bannerKey=key;
    clearInterval(bannerTimer);
    const oldStage=$("#bnrStage");oldStage.replaceWith(oldStage.cloneNode(false));
    $("#banners").hidden=!banners.length;
  if (banners.length) {
    const sec = $("#banners"), stage = $("#bnrStage"), n = banners.length, secs = Math.max(2, Number(seconds) || 5) * 1000;
    sec.hidden = false;
    stage.innerHTML = banners.map((b, i) => {
      const tag = b.link ? "a" : "div", href = b.link ? ` href="${esc(b.link)}"${/^https?:/i.test(b.link) ? ' target="_blank" rel="noopener"' : ""}` : "";
      return `<${tag} class="bnr-slide" data-i="${i}"${href}><img class="bg" src="${esc(b.img)}" alt="" aria-hidden="true"><img class="fg" src="${esc(b.img)}" alt="${esc(b.title || "বিজ্ঞাপন")}"${i > 1 ? ' loading="lazy"' : ""}></${tag}>`;
    }).join("") + (n > 1 ? `<button type="button" class="bnr-arrow prev" aria-label="আগের ছবি">←</button><button type="button" class="bnr-arrow next" aria-label="পরের ছবি">→</button>
      <div class="bnr-dots">${banners.map((_, i) => `<button type="button" data-go="${i}" aria-label="ছবি ${bn(i + 1)}"></button>`).join("")}</div>` : "");
    const slides = $$(".bnr-slide", stage), dots = $$(".bnr-dots button", stage);
    let cur = 0, prevOff = [];
    const offOf = (i) => { let d = (((i - cur) % n) + n) % n; if (d > n / 2) d -= n; return d; };
    const draw = () => {
      slides.forEach((s, i) => {
        const d = offOf(i);
        // এক পাশ থেকে অন্য পাশে লাফ দিলে (লুপের মোড়) মাঝখান দিয়ে না গিয়ে সরাসরি জায়গায় বসে
        if (prevOff[i] !== undefined && Math.abs(d - prevOff[i]) > 1) { s.classList.add("jump"); void s.offsetWidth; }
        s.dataset.pos = d === 0 ? "c" : d === -1 ? "l" : d === 1 ? "r" : d < 0 ? "ll" : "rr";
        s.tabIndex = d === 0 ? 0 : -1;
        prevOff[i] = d;
        requestAnimationFrame(() => s.classList.remove("jump"));
      });
      dots.forEach((b, i) => b.classList.toggle("on", i === cur));
    };
    const go = (k) => { cur = ((k % n) + n) % n; draw(); };
    const play = () => { clearInterval(bannerTimer); if (n > 1) bannerTimer = setInterval(() => go(cur + 1), secs); };
    stage.addEventListener("click", (e) => {
      const t = e.target.closest("button, .bnr-slide");
      if (!t) return;
      if (t.matches(".prev")) { go(cur - 1); return play(); }
      if (t.matches(".next")) { go(cur + 1); return play(); }
      if (t.dataset.go) { go(Number(t.dataset.go)); return play(); }
      // পাশের ছবিতে চাপ দিলে সেটা মাঝে আসে (লিংকে যায় না)
      if (t.classList.contains("bnr-slide") && t.dataset.pos !== "c") { e.preventDefault(); go(Number(t.dataset.i)); play(); }
    });
    // Keep autoplay running while the pointer rests over a banner.
    // মোবাইলে আঙুল দিয়ে টেনে বদলানো
    let sx = null;
    stage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; clearInterval(bannerTimer); }, { passive: true });
    stage.addEventListener("touchend", (e) => { if (sx !== null) { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); } sx = null; play(); });
    stage.addEventListener("touchcancel", () => { sx = null; play(); }, { passive: true });
    draw(); play();
  }

  }

 let stopped=false;
 const stop=()=>{stopped=true;clearInterval(bannerTimer);clearInterval(watch);clearInterval(poll);};
 const watch=setInterval(()=>{if(!el.isConnected)return stop();renderBanners();},1000);
 const poll=setInterval(async()=>{if(stopped||document.hidden)return;try{const data=await refresh();if(stopped)return;allBanners=data.banners||[];seconds=data.seconds||seconds;renderBanners();}catch{}},60000);
 renderBanners();return stop;
};
