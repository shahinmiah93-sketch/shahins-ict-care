// অ্যাডমিন → বই ও শিট — ছাপা বই / লেকচার শিটের স্টক, বিক্রি আর ওয়েবসাইটের অনলাইন অর্ডার।
// ট্যাব: বই ও শিট (তালিকা, স্টক যোগ) · নতুন বিক্রি (শিক্ষার্থী বা বাইরের ক্রেতা; ছাড়, ফ্রি, বাকি) · বিক্রির খাতা (বাকি জমা, রসিদ, বাতিল)
//        · অনলাইন অর্ডার (বিভাগ / জেলা / ঠিকানা; নিশ্চিত → পাঠানো → পৌঁছেছে) · স্টকের হিসাব
window.SICBooks = function (X) {
  "use strict";
  const MOD = !!X.moderator; // মডারেটর প্যানেল: শুধু নতুন বিক্রি আর বুকিংয়ের বই দেওয়া (সার্ভারেও একই নিয়ম)
  const { $, esc, bn, money, api, toast } = U;
  const DB = () => X.DB;
  const META = () => DB().bookMeta || { geo: {}, ship: {}, methods: ["নগদ (Cash)"], status: {} };
  const KIND = { book: "বই", sheet: "শিট" };
  const ST_CLS = { new: "warn", confirmed: "", shipped: "gold", delivered: "ok", cancelled: "bad" };
  const blankSale = () => ({ buyerType: "student", studentId: "", name: "", phone: "", items: [{ bookId: "", qty: 1, price: "" }], discount: 0, free: false, paid: "", method: META().methods[0], date: U.today(), note: "" });
  const S = { tab: "items", q: "", saleFilter: "all", saleQ: "", month: "", orderFilter: "open", bookingQ: "", bookingFilter: "open", bookingSort: "booking", sale: null, studentSession: "", studentBatch: "", studentQ: "" };
  let C = null, coverFile = null;

  const books = () => [...(DB().books || [])].sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || (a.order || 0) - (b.order || 0) || String(a.title).localeCompare(String(b.title)));
  const offerPrice = b => b?.orderStage === "preorder" ? Number(b.preorderPrice || 0) : Number(b?.price || 0);
  // বই বাছার তালিকায় নামের নিচে দাম ও স্টক
  const bookNote = (b) => "৳" + bn(offerPrice(b)) + " · " + (b.stock > 0 ? "স্টকে " + bn(b.stock) + "টি" : b.orderStage === "preorder" ? "প্রি-অর্ডার চলছে" : "স্টক নেই");
  const bookById = (id) => (DB().books || []).find((b) => b.id === id);
  const paidOf = (s) => (s.payments || []).reduce((a, p) => a + Number(p.amount || 0), 0);
  const changeDueOf=s=>Math.max(0,Number(s.changeHeld||0)-(s.changeReturns||[]).reduce((n,r)=>n+Number(r.amount||0),0));
  const dueOf = (s) => Math.max(0, Number(s.total || 0) - paidOf(s));
  const sales = () => [...(DB().bookSales || [])].sort((a, b) => String(b.date + b.createdAt).localeCompare(String(a.date + a.createdAt)));
  const orderTime = o => {const value=o.status==="delivered"?(o.deliveredAt||o.createdAt):o.createdAt;const time=Date.parse(value||"");return Number.isFinite(time)?time:0;};
  const orders = () => [...(DB().bookOrders || [])].sort((a,b)=>orderTime(b)-orderTime(a)||(Number(b.orderNo)||0)-(Number(a.orderNo)||0));
  const soldQty = (id) => (DB().bookSales || []).reduce((n, s) => n + s.lines.filter((l) => l.bookId === id).reduce((a, l) => a + l.qty, 0), 0);
  const low = (b) => b.active !== false && Number(b.stock || 0) > 0 && Number(b.stock || 0) <= Number(b.lowStock || 0);
  const cover = (b) => (b && b.image ? `/api/bookimg/${b.id}/image?v=${b.image.v}` : "");
  const when = (iso) => (iso ? new Date(iso).toLocaleString("bn-BD", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
  const linesText = (ls) => ls.map((l) => `${l.title} × ${bn(l.qty)}`).join(", ");
  const buyer = (s) => `<b>${esc(s.name)}</b><small>${s.buyerType === "student" ? `শিক্ষার্থী · ${esc(s.studentId)}` : "বাইরের ক্রেতা"}${s.phone ? " · " + esc(s.phone) : ""}</small>`;

  function render() {
    if (!C) return;
    const B = books(), SL = sales(), O = orders();
    const stockVal = B.reduce((a, b) => a + Number(b.stock || 0) * Number(b.price || 0), 0);
    const due = SL.reduce((a, s) => a + dueOf(s), 0), newO = O.filter((o) => o.status === "new").length;
    const tabs = [["items", "বই ও শিট", B.length], ["sell", "＋ নতুন বিক্রি"], ["sales", "বিক্রির খাতা", SL.length], ["orders", "অনলাইন অর্ডার", newO], ["bookings", "প্রি-বুকিং", (DB().bookBookings || []).filter(b=>!["delivered","cancelled"].includes(b.status)).length], ["stock", "স্টকের হিসাব"]];
    C.innerHTML = `<div class="ex-page bk-page">
      ${`<section class="ln-banner"><div><span class="eyebrow">স্টক · বিক্রি · অনলাইন অর্ডার</span><h2>বই ও শিট</h2>
        <p>${MOD ? "স্টক দেখুন, বিক্রি করুন, আর অনলাইন অর্ডার ও প্রি-বুকিংয়ের বই দিন।" : "বই আর লেকচার শিট স্টকে তুলুন, শিক্ষার্থী বা বাইরের যে কাউকে বিক্রি করুন (ছাড়, ফ্রি, বাকি), আর ওয়েবসাইট থেকে আসা অর্ডার সামলান।"}</p>
        <div class="ln-nums"><span><b>${bn(B.filter((b) => b.active !== false).length)}</b>বই ও শিট</span><span><b>${bn(B.reduce((a, b) => a + Number(b.stock || 0), 0))}</b>কপি স্টকে</span><span><b>${money(stockVal)}</b>স্টকের দাম</span><span><b>${money(due)}</b>মোট বাকি</span><span><b>${bn(newO)}</b>নতুন অর্ডার</span></div></div>
        <span class="rs-btns"><a class="btn line" href="/books" target="_blank">→ ওয়েবসাইটে দেখুন</a></span></section>`}
      <div class="sms-tabs bk-tabs">${tabs.map(([k, t, n]) => `<button type="button" data-tab="${k}" class="${S.tab === k ? "on" : ""}">${t}${n ? ` <i>${bn(n)}</i>` : ""}</button>`).join("")}</div>
      <div id="bkBody">${({ items: itemsHtml, sell: sellHtml, sales: salesHtml, orders: ordersHtml, stock: stockHtml, bookings: bookingsHtml }[S.tab] || itemsHtml)()}</div></div>`;
    C.querySelectorAll("table").forEach(table=>{const headers=[...table.querySelectorAll("thead th")].map(th=>th.textContent.trim());table.querySelectorAll("tbody tr").forEach(row=>[...row.cells].forEach((td,i)=>{if(td.colSpan===1 && headers[i])td.dataset.label=headers[i];}));});
    if (S.tab === "sell") { sumSale(); drawStudentSearch(); }
    if (S.tab === "bookings") drawBookingSearch();
  }


  const bookingStatus={booked:"বুকিং হয়েছে",ready:"বই প্রস্তুত",delivered:"দেওয়া হয়েছে",cancelled:"বাতিল"};
  function bookingProfileLink(b,text){return !MOD&&b.studentId&&(DB().students||[]).some(s=>s.id===b.studentId)?`<a class="bk-profile-link" href="#student/${encodeURIComponent(b.studentId)}" aria-label="${esc(b.name)} — প্রোফাইল খুলুন">${esc(text)}</a>`:esc(text);}
  function bookingInfo(b){
    const cancelled=b.status==="cancelled", delivered=b.status==="delivered", sale=delivered && (DB().bookSales || []).find(s=>s.id===b.saleId), paid=sale?paidOf(sale):b.advance;
    const label=cancelled?(b.refundedAt?"ফেরত দেওয়া":"ফেরত বাকি"):"বাকি", value=cancelled?(b.refundedAt?b.refundAmount:b.advance):Math.max(0,b.total-paid);
    return `<div class="bk-booking-meta">${b.studentId?`<span><small>শিক্ষার্থী আইডি</small><b>${bookingProfileLink(b,b.studentId)}</b></span>`:""}${b.phone?`<a href="tel:${esc(b.phone)}"><small>মোবাইল</small><b>${esc(b.phone)}</b></a>`:""}<span><small>বুকিংয়ের তারিখ</small><b>${U.date(b.date)}</b></span></div><div class="bk-booking-lines"><small>বুকিং করা বই / শিট</small>${b.lines.map(l=>`<div><b>${esc(l.title)}</b><span>${bn(l.qty)} কপি · প্রতি কপি ${money(l.price)}</span></div>`).join("")}</div><div class="bk-booking-money"><div><small>মোট দাম</small><b>${money(b.total)}</b></div><div class="paid"><small>${delivered?"মোট জমা":"অগ্রিম জমা"}</small><b>${money(paid)}</b></div><div class="${!cancelled&&value===0?"cleared":"due"}"><small>${label}</small><b>${money(value)}</b></div></div>`;
  }
  function bookingTotals(){
    const salesById=new Map((DB().bookSales || []).map(s=>[s.id,s]));
    return (DB().bookBookings || []).reduce((sum,b)=>{
      if(b.status==="cancelled"){sum.cancelled++;if(!b.refundedAt)sum.refundDue+=Number(b.advance || 0);return sum;}
      const sale=b.status==="delivered" && salesById.get(b.saleId), paid=sale?paidOf(sale):Number(b.advance || 0), total=Number(b.total || 0);
      sum.count++;sum.total+=total;sum.paid+=paid;sum.due+=Math.max(0,total-paid);
      if(b.status==="delivered")sum.delivered++;else sum.open++;
      return sum;
    },{count:0,total:0,paid:0,due:0,open:0,delivered:0,cancelled:0,refundDue:0});
  }
  function bookingMatches(b,query,student){
    const search=window.SICStudentSearch;
    const extra=["B"+b.bookingNo,String(b.bookingNo),b.studentId,...(b.lines||[]).map(l=>l.title)];
    return search.match({...b,id:b.studentId||"",nameEn:student?.nameEn},query,extra)||!!student&&search.match(student,query,extra);
  }
  function bookingInGroup(b,group=S.bookingFilter||"all"){
    return group==="all" || (group==="open"?!["delivered","cancelled"].includes(b.status):group==="due"?b.status!=="cancelled"&&Math.max(0,Number(b.total||0)-((DB().bookSales||[]).find(s=>s.id===b.saleId)?paidOf((DB().bookSales||[]).find(s=>s.id===b.saleId)):Number(b.advance||0)))>0:b.status===group);
  }
  function sortedBookings(){
    const text=window.SICStudentSearch.text;
    return [...(DB().bookBookings||[])].sort((a,b)=>S.bookingSort==="id"?(Number(!a.studentId)-Number(!b.studentId)||text(a.studentId).localeCompare(text(b.studentId),'en',{numeric:true})||Number(a.bookingNo)-Number(b.bookingNo)):Number(a.bookingNo)-Number(b.bookingNo));
  }
  function bookingReport(){
    const students=new Map((DB().students||[]).map(s=>[s.id,s])),salesById=new Map((DB().bookSales||[]).map(s=>[s.id,s]));
    const rows=sortedBookings().filter(b=>bookingInGroup(b)&&bookingMatches(b,S.bookingQ,students.get(b.studentId))).map(b=>{const student=students.get(b.studentId),sale=salesById.get(b.saleId),paid=sale?paidOf(sale):Number(b.advance||0);return {b,paid,due:b.status==="cancelled"?0:Math.max(0,Number(b.total||0)-paid),batch:student?.batchId?X.batchName(student.batchId):"—"};});
    const headers=["ক্রম","বুকিং নম্বর","শিক্ষার্থী আইডি","নাম","মোবাইল","ব্যাচ ও সময়","বুকিংয়ের তারিখ","বই / শিট","কপি","মোট মূল্য","জমা","বাকি","অবস্থা","ফেরত টাকা"];
    const values=rows.map(({b,paid,due,batch},i)=>[i+1,"B"+b.bookingNo,b.studentId||"—",b.name,b.phone||"",batch,b.date,(b.lines||[]).map(l=>l.title+" × "+l.qty).join("; "),(b.lines||[]).reduce((n,l)=>n+Number(l.qty||0),0),Number(b.total||0),paid,due,bookingStatus[b.status]||b.status,b.refundedAt?Number(b.refundAmount||0):0]);
    return {rows,headers,values};
  }
  function exportBookings(format){
    const {rows,headers,values}=bookingReport();if(!rows.length)return toast("ডাউনলোড করার মতো বুকিং নেই",true);
    const title="প্রি-বুকিং তালিকা — "+({open:"বই দেওয়া বাকি",delivered:"বই দেওয়া হয়েছে",due:"টাকা বাকি",cancelled:"বাতিল",all:"সব বুকিং"}[S.bookingFilter]||"সব বুকিং")+" · "+(S.bookingSort==="id"?"শিক্ষার্থী আইডি অনুযায়ী":"বুকিং নম্বর অনুযায়ী");
    if(format==="excel")return U.xlsx("pre-bookings-"+S.bookingSort+"-"+U.today()+".xlsx",headers,values);
    const active=rows.filter(r=>r.b.status!=="cancelled"),total=active.reduce((n,r)=>n+Number(r.b.total||0),0),paid=active.reduce((n,r)=>n+r.paid,0),due=active.reduce((n,r)=>n+r.due,0);
    const printHeaders=["ক্রম","বুকিং","আইডি","নাম","মোবাইল","ব্যাচ ও সময়","তারিখ","বই / শিট","কপি","মূল্য","জমা","বাকি","অবস্থা","ফেরত"];
    const printValues=values.map((row,i)=>{const out=[...row],student=(DB().students||[]).find(s=>s.id===rows[i].b.studentId),batch=student&&(DB().batches||[]).find(b=>b.id===student.batchId);if(batch)out[5]=[batch.name,batch.time].filter(Boolean).join(" · ");out[6]=String(out[6]||"").split("-").reverse().join("/");out[7]=(rows[i].b.lines||[]).map(l=>l.title).join("; ");out[12]=({booked:"বুকিং",ready:"প্রস্তুত",delivered:"দেওয়া হয়েছে",cancelled:"বাতিল"})[rows[i].b.status]||out[12];return out;});
    X.printDoc(title,`<style>@page{size:A4 landscape;margin:8mm}.pg{width:281mm;max-width:none;padding:0;margin:14px auto}.booking-report{width:100%;border-collapse:collapse;font-size:9px;line-height:1.4}.booking-report th,.booking-report td{padding:5px 3px!important;white-space:nowrap!important;word-break:normal;overflow-wrap:normal;vertical-align:middle}.booking-report thead{display:table-header-group}.booking-report tr{break-inside:avoid}.booking-report td{text-align:center}.booking-report td:nth-child(4),.booking-report td:nth-child(8){text-align:left}@media print{.pg{width:100%;max-width:none;margin:0;padding:0}.booking-report{font-size:9px}}</style><h2>${esc(title)}</h2><p>${bn(rows.length)}টি বুকিং · ${U.date(U.today())}${S.bookingQ?" · সার্চ: "+esc(S.bookingQ):""}</p><p>মোট মূল্য ${money(total)} · জমা ${money(paid)} · বাকি ${money(due)} (বাতিল বাদে)</p><table class="booking-report"><thead><tr>${printHeaders.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${printValues.map(row=>`<tr>${row.map((v,i)=>`<td>${esc([0,8,9,10,11,13].includes(i)?bn(v):v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);

  }
  function drawBookingSearch(){
    if(!C)return;const students=new Map((DB().students||[]).map(s=>[s.id,s]));
    const matches=new Set((DB().bookBookings||[]).filter(b=>bookingInGroup(b)&&bookingMatches(b,S.bookingQ,students.get(b.studentId))).map(b=>b.id));
    C.querySelectorAll('[data-booking-row]').forEach(row=>row.hidden=!matches.has(row.dataset.bookingRow));
    const count=$("[data-booking-count]",C),empty=$("[data-booking-empty]",C);
    if(count)count.textContent=bn(matches.size)+"টি বুকিং পাওয়া গেছে";
    if(empty)empty.hidden=matches.size>0;
  }
  function bookingsHtml(){
    const rows=sortedBookings(), totals=bookingTotals();
    const groups=[["open","বই দেওয়া বাকি"],["delivered","বই দেওয়া হয়েছে"],["due","টাকা বাকি"],["cancelled","বাতিল"],["all","সব বুকিং"]];
    const groupTabs=groups.map(([key,label])=>{const count=rows.filter(b=>bookingInGroup(b,key)).length;return `<button type="button" data-booking-filter="${key}" class="${S.bookingFilter===key?"on":""}" aria-pressed="${S.bookingFilter===key}">${label}<i>${bn(count)}</i></button>`;}).join("");
    return `<section class="card bk-bookings"><div class="bk-head bk-booking-head"><h3>প্রি-বুকিং</h3><button type="button" class="btn gold bk-booking-new" data-new-booking><span aria-hidden="true">＋</span> নতুন বুকিং নিন</button></div><div class="bk-booking-filters">${groupTabs}</div><div class="bk-booking-list-search"><label>বুকিং খুঁজুন<input type="search" data-booking-query value="${esc(S.bookingQ)}" placeholder="আইডি, নাম, মোবাইল বা বুকিং নম্বর" autocomplete="off"></label><button type="button" class="btn line" data-booking-clear>সার্চ মুছুন</button><small data-booking-count role="status"></small></div>${`<div class="bk-booking-export"><label>সাজানোর নিয়ম<select data-booking-sort><option value="booking"${S.bookingSort==="booking"?" selected":""}>বুকিং নম্বর অনুযায়ী</option><option value="id"${S.bookingSort==="id"?" selected":""}>শিক্ষার্থী আইডি অনুযায়ী</option></select></label><button type="button" class="btn line" data-booking-export="pdf">প্রিন্ট / PDF</button><button type="button" class="btn line" data-booking-export="excel">↓ Excel</button><small>নির্বাচিত ভাগ ও সার্চে পাওয়া তালিকা ডাউনলোড হবে। আইডি ছাড়া ক্রেতারা আইডি অনুযায়ী তালিকার শেষে থাকবেন।</small></div>`}<p class="empty" data-booking-empty hidden>কোনো বুকিং পাওয়া যায়নি।</p>${`<div class="bk-booking-totals"><div><small>সব বুকিংয়ের মোট মূল্য</small><b>${money(totals.total)}</b><span>${bn(totals.count)}টি বুকিং</span></div><div class="paid"><small>মোট জমা</small><b>${money(totals.paid)}</b><span>অগ্রিম ও ডেলিভারির জমাসহ</span></div><div class="due"><small>মোট বাকি</small><b>${money(totals.due)}</b><span>বাতিল বুকিং বাদে</span></div></div><p class="bk-booking-counts">চলমান ${bn(totals.open)}টি · দেওয়া হয়েছে ${bn(totals.delivered)}টি · বাতিল ${bn(totals.cancelled)}টি${totals.refundDue?` · অগ্রিম ফেরত বাকি ${money(totals.refundDue)}`:""}</p>`}<p class="muted">বুকিংয়ে স্টক কমবে না। বই দেওয়ার সময় বিক্রি ও অগ্রিম সমন্বয় হবে।</p>${rows.length?rows.map(b=>`<article class="card bk-booking-row" data-booking-row="${esc(b.id)}" style="margin-top:12px;padding:16px"><div class="bk-head bk-booking-title"><h3>B${bn(b.bookingNo)} · ${bookingProfileLink(b,b.name)}</h3><span class="chip">${bookingStatus[b.status]}</span></div>${bookingInfo(b)}${b.note?`<p>${esc(b.note)}</p>`:""}<div class="toolbar bk-booking-actions"><button type="button" class="btn line" data-booking-print="${b.id}">বুকিং স্লিপ</button>${!MOD&&b.status!=="cancelled"?`<button type="button" class="btn line" data-booking-sms="${b.id}">SMS পাঠান</button>`:""}${!["delivered","cancelled"].includes(b.status)?`${MOD?"":`<button type="button" class="btn line" data-booking-edit="${b.id}">✎ সম্পাদনা</button>`}${b.status!=="ready"?`<button type="button" class="btn line" data-booking-action="ready" data-booking-id="${b.id}">বই প্রস্তুত</button>`:""}<button type="button" class="btn gold" data-booking-deliver="${b.id}">বই দিন / বিক্রি করুন</button>${MOD?"":`<button type="button" class="btn line danger" data-booking-action="cancel" data-booking-id="${b.id}">বাতিল</button>`}`:!MOD&&b.status==="cancelled"&&b.advance&&!b.refundedAt?`<button type="button" class="btn line" data-booking-action="refund" data-booking-id="${b.id}">অগ্রিম ফেরত দিয়েছি</button>`:""}</div>${b.editHistory?.length?`<details style="margin-top:12px"><summary>সংশোধনের ইতিহাস (${bn(b.editHistory.length)})</summary>${b.editHistory.map(h=>`<p>${esc(when(h.at))} · ${esc(h.reason)}<br>আগে: ${esc(linesText(h.before.lines))} · মোট ${money(h.before.total)} · জমা ${money(h.before.advance)}<br>পরে: ${esc(linesText(h.after.lines))} · মোট ${money(h.after.total)} · জমা ${money(h.after.advance)}</p>`).join("")}</details>`:""}</article>`).join(""):"<p class='empty'>কোনো প্রি-বুকিং নেই।</p>"}</section>`;
  }
  function previousBookOrders(studentId,bookId,excludeId=""){
    if(!studentId || !bookId)return [];
    const bookings=(DB().bookBookings || []).filter(b=>b.studentId===studentId && b.id!==excludeId && b.status!=="cancelled" && b.lines.some(l=>l.bookId===bookId));
    const linked=new Set(bookings.map(b=>b.id));if(excludeId)linked.add(excludeId);
    return [...bookings.map(b=>({code:"B"+b.bookingNo,date:b.date,status:bookingStatus[b.status],qty:b.lines.filter(l=>l.bookId===bookId).reduce((n,l)=>n+l.qty,0)})),...(DB().bookSales || []).filter(s=>s.studentId===studentId && !linked.has(s.bookingId) && s.lines.some(l=>l.bookId===bookId)).map(s=>({code:"S"+s.saleNo,date:s.date,status:"বিক্রি হয়েছে",qty:s.lines.filter(l=>l.bookId===bookId).reduce((n,l)=>n+l.qty,0)}))];
  }
  function bookingForm(existing=null){
    let selectedStudentId=existing?.studentId || "";
    X.openForm({title:existing?"বুকিং সম্পাদনা — B"+existing.bookingNo:"বই / শিট প্রি-বুকিং",fields:[
      {name:"bookingQuery",label:"শিক্ষার্থী খুঁজুন",placeholder:"আইডি, নাম বা মোবাইল লিখুন"},
      {type:"html",html:'<div id="bookingStudentMatches" class="wide bk-booking-matches"></div>'},
      {name:"name",label:"ক্রেতার নাম — শিক্ষার্থী বাছলে স্বয়ংক্রিয়"},{name:"phone",label:"ক্রেতার মোবাইল",type:"tel"},
      {name:"bookId",label:"বই / শিট",type:"select",wide:true,required:true,options:[["","বেছে নিন"],...books().filter(b=>!MOD||b.active!==false).map(b=>[b.id,b.title])]},
      {name:"qty",label:"পরিমাণ",type:"number",min:1,required:true},{name:"price",label:"প্রতি কপির দাম",type:"number",min:0},{type:"html",html:'<div id="bookingPreviousOrders" class="wide bk-booking-previous" hidden></div>'},{name:"bookingTotal",label:"মোট মূল্য",type:"text"},
      {name:"advance",label:"অগ্রিম টাকা",type:"number",min:0},{name:"method",label:"মাধ্যম",type:"select",options:META().methods.map(m=>[m,m])},...(MOD?[]:[{name:"date",label:"বুকিংয়ের তারিখ",type:"date"}]),{name:"note",label:"নোট"},...(existing?[{name:"reason",label:"সংশোধনের কারণ",required:true,wide:true}]:[])
    ],values:existing?{...existing,bookingQuery:existing.studentId || "",bookId:existing.lines[0].bookId,qty:existing.lines[0].qty,price:existing.lines[0].price}:{qty:1,advance:0,date:U.today(),method:META().methods[0]},onSave:async d=>{if(d.bookingQuery && !selectedStudentId)throw Error("তালিকা থেকে শিক্ষার্থী বেছে নিন; বাইরের ক্রেতা হলে সার্চ খালি রাখুন");d.studentId=selectedStudentId;delete d.bookingQuery;delete d.bookingTotal;const r=await api("/api/admin/books/bookings"+(existing?"/"+existing.id:""),{body:{...d,...(existing?{action:"edit",revision:existing.revision || 0}:{}),items:[{bookId:d.bookId,qty:d.qty,price:d.price}]}});await X.load();render();toast(existing?"বুকিং সংশোধন হয়েছে":"বুকিং সেভ হয়েছে");bookingPrint(r.item);}});
    const bookSelect=$('#modalBody [name="bookId"]'), priceInput=$('#modalBody [name="price"]');
    if(bookSelect.options){
      for(const o of bookSelect.options){const b=bookById(o.value);if(b){o.dataset.kind=KIND[b.kind] || "বই";o.dataset.note=bookNote(b);}}
      bookSelect.setAttribute("data-sheet","");bookSelect.setAttribute("data-book-picker","");
    }
    const previousBox=$("#bookingPreviousOrders");
    const showPrevious=()=>{
      const rows=previousBookOrders(selectedStudentId,bookSelect.value,existing?.id || "");
      previousBox.hidden=!rows.length;
      previousBox.innerHTML=rows.length?`<strong>এই শিক্ষার্থী আগে এই বই বুকিং / কিনেছে</strong><ul>${rows.map(r=>`<li><b>${esc(r.code)}</b> · ${U.date(r.date)} · ${bn(r.qty)} কপি · ${esc(r.status)}</li>`).join("")}</ul><small>নতুন বুকিং দেওয়ার আগে আগের তথ্য মিলিয়ে নিন।</small>`:"";
    };
    bookSelect.addEventListener("change",showPrevious);
    const qtyInput=$('#modalBody [name="qty"]'), totalInput=$('#modalBody [name="bookingTotal"]'), advanceInput=$('#modalBody [name="advance"]');
    totalInput.readOnly=true;priceInput.readOnly=MOD;
    let advanceEdited=!!existing;
    const updateBookingTotal=()=>{const total=Math.round(Math.max(0,Number(qtyInput.value)||0)*Math.max(0,Number(priceInput.value)||0)*100)/100;totalInput.value=String(total);if(!advanceEdited)advanceInput.value=String(total);};
    advanceInput.addEventListener("input",()=>{advanceEdited=true;});
    qtyInput.addEventListener("input",updateBookingTotal);priceInput.addEventListener("input",updateBookingTotal);
    const fillBookPrice=()=>{const book=bookById(bookSelect.value);priceInput.value=book?String(offerPrice(book)):"";updateBookingTotal();};
    bookSelect.addEventListener("change",fillBookPrice);
    if(!existing)fillBookPrice();else updateBookingTotal();
    const query=$('#modalBody [name="bookingQuery"]'), name=$('#modalBody [name="name"]'), phone=$('#modalBody [name="phone"]'), box=$("#bookingStudentMatches");
    const selectStudent=student=>{
      selectedStudentId=student.id;name.value=student.name || "";phone.value=student.phone || student.guardianPhone || "";
      const batchText=student.batchId && X.batchName ? X.batchName(student.batchId) : "";
      name.readOnly=true;phone.readOnly=true;showPrevious();
      box.innerHTML=`<div class="bk-booking-selected">✓ <b>${esc(student.name)}</b> · ${esc(student.id)}${batchText?` <span class="bk-booking-batch">· ব্যাচ: ${esc(batchText)}</span>`:""}${student.nameEn?`<small>${esc(student.nameEn)}</small>`:""}</div>`;
    };
    showPrevious();
    if(existing?.studentId){const student=DB().students.find(s=>s.id===existing.studentId);if(student)selectStudent(student);}
    query.closest("label")?.classList.add("wide", "bk-booking-search");
    $('#modalBody [name="note"]').closest("label")?.classList.add("wide");
    query.addEventListener("input",()=>{
      if(selectedStudentId){selectedStudentId="";name.value="";phone.value="";}
      name.readOnly=false;phone.readOnly=false;showPrevious();
      const value=query.value.trim(), search=window.SICStudentSearch;
      if(!value){box.innerHTML="";return;}
      const matches=DB().students.filter(student=>search.match(student,value)).sort((a,b)=>search.rank(a,b,value));
      const exact=matches.find(student=>search.text(student.id)===search.text(value));
      if(exact){selectStudent(exact);return;}
      box.innerHTML=matches.length?matches.map(student=>search.row(student,"data-booking-student")).join(""):"<p>কোনো শিক্ষার্থী পাওয়া যায়নি।</p>";
    });
    box.addEventListener("click",event=>{const button=event.target.closest("[data-booking-student]");if(!button)return;const student=DB().students.find(s=>s.id===button.dataset.bookingStudent);if(student){query.value=student.id;selectStudent(student);}});

  }
  function bookPaidSeal(total,paid){
    return Number.isFinite(Number(total)) && Number(total)>0 && Number.isFinite(Number(paid)) && Number(paid)>=Number(total) ? '<div style="position:absolute;left:50%;top:-15mm;transform:translateX(-50%) rotate(-8deg);border:3px double #c51d39;border-radius:5px;width:43mm;box-sizing:border-box;padding:2mm 2mm;color:#c51d39;background:#fff7f7;text-align:center;font:900 20px/1.15 Arial,sans-serif;letter-spacing:1px;white-space:nowrap">FULL PAID<small style="display:block!important;max-width:100%;margin-top:2px;font-family:Kalpurush,sans-serif!important;font-size:12px!important;font-weight:600!important;line-height:1.4!important;letter-spacing:0!important;white-space:nowrap">সম্পূর্ণ পরিশোধিত</small></div>' : '';
  }
  function bookingPrint(b){const linkedSale=b.saleId && (DB().bookSales || []).find(s=>s.id===b.saleId), paid=linkedSale?paidOf(linkedSale):b.advance;X.printDoc("প্রি-বুকিং B"+b.bookingNo,`<h2>বই / শিট প্রি-বুকিং স্লিপ</h2><p>B${bn(b.bookingNo)} · ${U.date(b.date)} · ${bookingStatus[b.status]}</p><p>${esc(b.name)} · ${esc(b.studentId || "")} · ${esc(b.phone || "")}</p><table><thead><tr><th>বই</th><th>পরিমাণ</th><th>প্রতি কপি</th><th>মোট</th></tr></thead><tbody>${b.lines.map(l=>`<tr><td>${esc(l.title)}</td><td>${bn(l.qty)}</td><td>${money(l.price)}</td><td>${money(l.qty*l.price)}</td></tr>`).join("")}</tbody></table><table class="bk-print-totals" style="width:100%;border-collapse:separate;border-spacing:8px;margin:14px -8px 0;width:calc(100% + 16px)"><tbody><tr><td style="width:33.33%;padding:11px 14px;border:1px solid #d4e4dc;border-radius:9px;background:#f4f8f6"><small style="display:block;color:#62756b;font-size:11px">মোট দাম</small><b style="display:block;margin-top:4px;font-size:20px;color:#204f3e">${money(b.total)}</b></td><td style="width:33.33%;padding:11px 14px;border:1px solid #bce0cb;border-radius:9px;background:#edf8f1"><small style="display:block;color:#62756b;font-size:11px">জমা</small><b style="display:block;margin-top:4px;font-size:20px;color:#176b4d">${money(paid)}</b></td><td style="width:33.33%;padding:11px 14px;border:1px solid #d4e4dc;border-radius:9px;background:#f4f8f6"><small style="display:block;color:#62756b;font-size:11px">বাকি</small><b style="display:block;margin-top:4px;font-size:20px;color:#204f3e">${money(Math.max(0,b.total-paid))}</b></td></tr></tbody></table>${b.status==="cancelled"?`<p>অগ্রিম ফেরত: ${b.refundedAt?money(b.refundAmount):"বাকি"}</p>`:""}<p>${esc(b.note || "")}</p><div class="sign" style="position:relative;margin-top:25mm">${b.status!=="cancelled"?bookPaidSeal(b.total,paid):""}<span>ক্রেতার স্বাক্ষর</span>${U.sig("গ্রহণকারীর স্বাক্ষর")}</div>`);}
  function deliverBooking(b){
    const due=Math.max(0,Number(b.total||0)-Number(b.advance||0)),full=due===0;
    X.openForm({title:"বই দিন — B"+b.bookingNo,saveText:full?"বই ডেলিভারি নিশ্চিত করুন":"জমা নিয়ে বই দিন",fields:[
      {type:"html",html:`<div class="wide bk-delivery-summary"><b>${esc(b.name)}</b><div><span>মোট <strong>${money(b.total)}</strong></span><span>পরিশোধিত <strong>${money(b.advance)}</strong></span><span class="${full?"paid":"due"}">${full?"✓ সম্পূর্ণ পরিশোধিত":"বাকি "+money(due)}</span></div></div>`},
      ...(!full?[{name:"amount",label:"এখন জমা (৳) — বাকি রাখলে ০",type:"number",min:0,max:due},{name:"method",label:"মাধ্যম",type:"select",options:META().methods.map(m=>[m,m])},{type:"html",html:'<p class="wide bk-delivery-remainder" id="bkDeliveryRemainder" aria-live="polite"></p>'}]:[])
    ],values:{amount:due,method:META().methods[0]},onSave:async d=>{const amount=full?0:Number(d.amount);if(!Number.isFinite(amount)||amount<0||amount>due)throw new Error("জমার পরিমাণ ০ থেকে "+money(due)+" এর মধ্যে দিন");const r=await api("/api/admin/books/bookings/"+b.id,{body:{action:"deliver",...d,amount}});await X.load();render();toast("বই দেওয়া ও বিক্রি সেভ হয়েছে");receipt(r.sale);}});
    if(!full){const input=$('#modalBody [name="amount"]'),note=$("#bkDeliveryRemainder"),button=$("#modalSave");const update=()=>{const amount=Math.max(0,Math.min(due,Number(input.value)||0));note.textContent="এরপর বাকি "+money(due-amount);button.textContent=amount>0?"জমা নিয়ে বই দিন":"বাকি রেখে বই দিন";};input.addEventListener("input",update);update();}
  }
  // ---------- বই ও শিট ----------
  function itemsHtml() {
    const q = S.q.trim().toLowerCase(), L = books().filter((b) => !q || `${b.title} ${b.titleEn || ""} ${b.author}`.toLowerCase().includes(q));
    return `<section class="card"><div class="bk-head bk-catalogue-toolbar"><h3>বই ও শিটের তালিকা</h3><input type="search" data-q value="${esc(S.q)}" placeholder="নাম দিয়ে খুঁজুন">${MOD ? "" : '<button type="button" class="btn gold" data-new>＋ নতুন বই / শিট</button>'}</div>
      ${L.length ? `<div class="tbl-wrap"><table class="exam-entry-table bk-tbl bk-items"><thead><tr><th>বই / শিট</th><th class="num">দাম</th><th class="num">স্টকে</th><th class="num">বিক্রি</th><th>ওয়েবসাইটে</th><th></th></tr></thead><tbody>
      ${L.map((b) => `<tr class="${b.active === false ? "bk-off" : ""}"><td><div class="bk-item">${cover(b) ? `<img src="${cover(b)}" alt="">` : `<span class="bk-ph">${b.kind === "sheet" ? "📄" : "📘"}</span>`}<span><b>${esc(b.title)}</b>${b.titleEn?`<small lang="en">${esc(b.titleEn)}</small>`:""}<small>${KIND[b.kind] || "বই"}${b.author ? " · " + esc(b.author) : ""}${b.active === false ? " · বন্ধ" : ""}</small></span></div></td>
        <td class="num"><div class="bk-cell-value">${money(offerPrice(b))}${b.orderStage==="preorder"?`<small>প্রি-অর্ডার · নিয়মিত ${money(b.price)}</small>`:""}${b.oldPrice > b.price ? `<small><s>${money(b.oldPrice)}</s></small>` : ""}</div></td>
        <td class="num"><div class="bk-cell-value"><b class="${Number(b.stock || 0) <= 0 || low(b) ? "bk-low" : "bk-stock-ok"}">${bn(b.stock || 0)}</b>${Number(b.stock || 0) <= 0 ? '<small class="bk-low">স্টক শেষ</small>' : low(b) ? '<small class="bk-low">কম আছে</small>' : '<small class="bk-stock-ok">স্টক আছে</small>'}</div></td><td class="num">${bn(soldQty(b.id))}</td>
        <td>${b.online && b.active !== false ? `<span class="chip ok">${b.orderStage==="preorder"?"প্রি-অর্ডার চালু":"অর্ডার চালু"}</span>` : '<span class="chip">বন্ধ</span>'}</td>
        <td class="num bk-acts">${MOD ? (b.active !== false && b.stock > 0 ? `<button type="button" class="btn sm gold" data-sell="${b.id}">বিক্রি করুন</button>` : "") : `<button type="button" class="btn sm gold" data-stock="${b.id}">＋ স্টক</button><button type="button" class="btn sm line" data-sell="${b.id}">বিক্রি</button><button type="button" class="btn sm line" data-edit="${b.id}" title="তথ্য সম্পাদনা" aria-label="${esc(b.title)} সম্পাদনা">✎ সম্পাদনা</button><button type="button" class="btn sm line danger" data-del="${b.id}" title="বই মুছুন" aria-label="${esc(b.title)} মুছুন">মুছুন</button>`}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="empty">${q ? "এই নামে কিছু পাওয়া যায়নি।" : "এখনো কোনো বই বা শিট যোগ করা হয়নি — \"＋ নতুন বই / শিট\" চাপুন।"}</p>`}</section>`;
  }
  function bookForm(b) {
    coverFile = null;
    X.openForm({
      title: b ? "বই / শিট বদলান" : "নতুন বই / শিট",
      fields: [
        { name: "kind", label: "ধরন", type: "select", options: [["book", "বই"], ["sheet", "লেকচার শিট"]] },
        { name: "title", label: "নাম (বাংলা)", required: true, placeholder: "যেমন: HSC ICT সম্পূর্ণ গাইড" },
        { name: "titleEn", label: "ইংরেজি নাম — ঐচ্ছিক", placeholder: "যেমন: HSC ICT MCQ Final Suggestion" },
        { name: "author", label: "লেখক / বিষয়", placeholder: "যেমন: Shahin Sir · অধ্যায় ১–৬" },
        { name: "orderStage", label: "অর্ডারের পর্যায়", type: "select", options: [["regular","নিয়মিত অর্ডার"],["preorder","প্রি-অর্ডার"]] },
        { name: "preorderPrice", label: "প্রি-অর্ডারের দাম (৳)", type: "number", min: 0 },
        { name: "price", label: "নিয়মিত অর্ডারের দাম (৳)", type: "number", min: 0, required: true },
        { name: "oldPrice", label: "আগের দাম (৳) — কাটা দাম দেখাতে", type: "number", min: 0 },
        { name: "cost", label: "খরচ / কেনা দাম (৳) — শুধু আপনার হিসাবে", type: "number", min: 0 },
        { name: "lowStock", label: "কতটায় নামলে \"কম আছে\" দেখাবে", type: "number", min: 0 },
        ...(b ? [] : [{ name: "opening", label: "এখন স্টকে কতটি আছে", type: "number", min: 0 }]),
        { name: "short", label: "ছোট বিবরণ (ওয়েবসাইটে দেখায়)", type: "textarea", wide: true },
        { type: "html", html: `<label class="wide">কভার ছবি <b>(খাড়া, ৩:৪ — সবচেয়ে ভালো ৯০০ × ১২০০ পিক্সেল)</b> <small style="color:var(--muted);font-weight:400">JPG / PNG, ৮ MB পর্যন্ত${b && b.image ? " — না দিলে আগেরটাই থাকবে" : ""}</small><small style="display:block;color:var(--muted);font-weight:400;margin:2px 0 4px">ওয়েবসাইটে সব বইয়ের ছবি ৩:৪ ফ্রেমে বসে — অন্য মাপ দিলে কিনারা কেটে যায়, তাই নাম ও গুরুত্বপূর্ণ লেখা ছবির মাঝখানে রাখুন।</small><input type="file" accept="image/jpeg,image/png,image/webp" id="bkCover"></label>` },
        { name: "online", label: "ওয়েবসাইটে অনলাইন অর্ডার চালু", type: "check" },
        { name: "active", label: "চালু (বন্ধ করলে বিক্রি / অর্ডারে আসে না, হিসাব থাকে)", type: "check" },
      ],
      values: b ? { ...b, orderStage:b.orderStage || "regular" } : { kind: "book", orderStage:"regular", preorderPrice:0, price: 0, lowStock: 5, opening: 0, online: true, active: true },
      onSave: async (d) => {
        const opening = Math.max(0, Math.floor(d.opening || 0)); delete d.opening;
        const r = await X.save("books", d, b && b.id), id = r.item.id;
        if (opening) await api("/api/admin/books/stock", { body: { bookId: id, qty: opening, note: "শুরুর স্টক" } });
        if (coverFile) {
          const ext = "." + (coverFile.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
          const res = await fetch(`/api/admin/books/${encodeURIComponent(id)}/image?ext=${encodeURIComponent(ext)}`, { method: "POST", body: coverFile });
          if (!res.ok) toast((await res.json().catch(() => ({}))).error || "ছবি আপলোড হয়নি", true);
        }
        await X.load(); render(); toast("সেভ হয়েছে");
      },
    });
    const f = $("#bkCover"); if (f) f.onchange = () => { coverFile = f.files[0] || null; };
  }
  function stockForm(b) {
    X.openForm({
      title: `স্টক — ${b.title}`,
      fields: [
        { type: "html", html: `<p class="bk-note wide">এখন স্টকে আছে <b>${bn(b.stock || 0)}টি</b>। নতুন ছাপা / কেনা এলে যোগ করুন; হারানো বা নষ্ট হলে মাইনাস দিন (যেমন -২)।</p>` },
        { name: "qty", label: "কতটি (+ যোগ / − বিয়োগ)", type: "number", required: true },
        { name: "cost", label: "মোট খরচ (৳) — ঐচ্ছিক", type: "number", min: 0 },
        { name: "date", label: "তারিখ", type: "date" },
        { name: "note", label: "নোট", placeholder: "যেমন: প্রেস থেকে ২০০ কপি" },
      ],
      values: { date: U.today() },
      onSave: async (d) => { await api("/api/admin/books/stock", { body: { bookId: b.id, ...d } }); await X.load(); render(); toast("স্টক আপডেট হয়েছে"); },
    });
  }

  // ---------- নতুন বিক্রি ----------
  function saleStudents() {
    return DB().students.filter((x) => x.status !== "inactive"
      && (!S.studentSession || x.session === S.studentSession)
      && (!S.studentBatch || x.batchId === S.studentBatch));
  }
  function drawStudentSearch() {
    const box=$("#bkStudentMatches",C), who=$("#bkWho",C); if(!box || !S.sale)return;
    const selected=DB().students.find(x=>x.id===S.sale.studentId), query=S.studentQ.trim();
    who.innerHTML=selected ? `<span class="bk-selected-icon">✓</span><div><b>${esc(selected.name)}</b><small>ID: ${esc(selected.id)} · ${esc(X.batchName(selected.batchId))}</small><small>${esc(selected.phone || selected.guardianPhone || "নম্বর দেওয়া নেই")}</small></div>` : '<small>নাম, ID বা নম্বর লিখে নিচের তালিকা থেকে শিক্ষার্থী বেছে নিন।</small>';
    const matches=query && !selected ? saleStudents().filter(st=>window.SICStudentSearch.match(st,query)) : [];
    box.innerHTML=matches.slice().sort((a,b)=>window.SICStudentSearch.rank(a,b,query)).map(st=>window.SICStudentSearch.row(st,"data-book-student")).join('') || (query && !selected ? '<p>এই খোঁজে কোনো শিক্ষার্থী পাওয়া যায়নি। সেশন ও ব্যাচের ফিল্টারও দেখুন।</p>' : '');
  }
  function sellHtml() {
    const s = S.sale || (S.sale = blankSale()), avail = books().filter((b) => b.active !== false);
    const st = s.buyerType === "student" && s.studentId ? DB().students.find((x) => x.id === s.studentId.trim()) : null;
    return `<section class="card bk-sell"><h3>নতুন বিক্রি</h3>
      <div class="sms-tabs">${[["student", "শিক্ষার্থী"], ["outside", "বাইরের ক্রেতা"]].map(([k, t]) => `<button type="button" data-buyer="${k}" class="${s.buyerType === k ? "on" : ""}">${t}</button>`).join("")}</div>
      ${s.buyerType === "student" ? `<div class="bk-student-search"><label class="sms-f">শিক্ষার্থী খুঁজুন — ID, নাম বা যোগাযোগ নম্বর<input type="search" data-student-query value="${esc(S.studentQ || (st ? st.id + " · " + st.name : s.studentId))}" placeholder="ID, বাংলা / ইংরেজি নাম বা মোবাইল" autocomplete="off" aria-label="বিক্রির শিক্ষার্থী খুঁজুন"></label><div id="bkStudentMatches" class="bk-student-matches" aria-live="polite"></div><div class="bk-who" id="bkWho"></div></div>
          <div class="bk-row">
          <label class="sms-f">সেশন<select data-student-session>${X.opt([["", "সব সেশন"], ...DB().sessions.map((x) => [x.name, x.name])], S.studentSession)}</select></label>
          <label class="sms-f">ব্যাচ<select data-student-batch>${X.opt([["", "সব ব্যাচ"], ...DB().batches.filter((x) => !S.studentSession || x.session === S.studentSession).map((x) => [x.id, x.name + ([x.days, x.time].filter(Boolean).length ? " (" + [x.days, x.time].filter(Boolean).join(" · ") + ")" : "")])], S.studentBatch)}</select></label>
          <label class="sms-f">শিক্ষার্থী বেছে নিন<select data-student-pick>${X.opt([["", saleStudents().length ? "— শিক্ষার্থী বেছে নিন —" : "এই সেশন / ব্যাচে শিক্ষার্থী নেই"], ...saleStudents().slice().sort(window.SICStudentSearch.byRoll).map((x) => [x.id, x.id + " · " + x.name])], s.studentId)}</select></label>
        </div>
`
        : `<div class="bk-row"><label class="sms-f">ক্রেতার নাম<input data-s="name" value="${esc(s.name)}" placeholder="নাম"></label><label class="sms-f">মোবাইল<input data-s="phone" value="${esc(s.phone)}" placeholder="01XXXXXXXXX" inputmode="tel"></label></div>`}
      <div class="tbl-wrap"><table class="exam-entry-table bk-lines"><thead><tr><th>বই / শিট</th><th class="num">স্টকে</th><th class="num">পরিমাণ</th><th class="num">দাম (প্রতিটি)</th><th class="num">মোট</th><th></th></tr></thead><tbody>
        ${s.items.map((it, i) => { const b = bookById(it.bookId); return `<tr><td><select data-sheet data-book-picker aria-label="বই / শিট বেছে নিন" data-line="${i}" data-k="bookId"><option value="">— বেছে নিন —</option>${avail.map((x) => `<option value="${x.id}" data-kind="${esc(KIND[x.kind] || "বই")}" data-note="${esc(bookNote(x))}"${x.id === it.bookId ? " selected" : ""}${!x.stock ? " disabled" : ""}>${esc(x.title)} (${KIND[x.kind]})${!x.stock ? " — স্টক নেই" : ""}</option>`).join("")}</select></td>
          <td class="num">${b ? bn(b.stock || 0) : "—"}</td><td class="num"><input type="number" min="1" data-line="${i}" data-k="qty" value="${esc(it.qty)}" class="bk-num"></td>
          <td class="num"><input type="number" min="0" data-line="${i}" data-k="price" value="${esc(it.price === "" && b ? offerPrice(b) : it.price)}" class="bk-num"${MOD ? " readonly" : ""}></td><td class="num" id="bkLt${i}">—</td>
          <td class="num">${s.items.length > 1 ? `<button type="button" class="btn sm line danger" data-rmline="${i}">✕</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>
      <button type="button" class="btn line sm" data-addline>＋ আরেকটা বই / শিট</button>
      <div class="bk-pay">
        ${MOD ? "" : `<label class="sms-check"><input type="checkbox" data-s="free"${s.free ? " checked" : ""}> 🎁 ফ্রি দিন (টাকা লাগবে না, স্টক কমবে)</label>`}
        <div class="bk-row">
          <label class="sms-f">এখন জমা (৳)<input type="number" min="0" data-s="paid" value="${esc(s.paid === "" ? calc().paid : s.paid)}" placeholder="জমার পরিমাণ"${s.free ? " disabled" : ""}></label>
          ${MOD ? "" : `<label class="sms-f">ছাড় (৳)<input type="number" min="0" data-s="discount" value="${esc(s.discount)}"${s.free ? " disabled" : ""}></label>`}
          <label class="sms-f">মাধ্যম<select data-s="method">${X.opt(META().methods.map((m) => [m, m]), s.method)}</select></label>
          ${MOD ? "" : `<label class="sms-f">তারিখ<input type="date" data-s="date" value="${esc(s.date)}"></label>`}
        </div>
        <label class="sms-f">নোট<input data-s="note" value="${esc(s.note)}" placeholder="ঐচ্ছিক"></label>
        <div class="bk-sum" id="bkSum"></div>
        <div class="rs-act"><button type="button" class="btn gold" data-dosale>✓ বিক্রি সেভ করুন</button><button type="button" class="btn line" data-resetsale>নতুন করে</button></div>
      </div></section>`;
  }
  // বিক্রির হিসাব (টাইপ করার সাথে সাথে)
  function calc() {
    const s = S.sale, lines = s.items.map((it) => { const b = bookById(it.bookId); return { b, qty: Math.max(0, Math.floor(Number(it.qty) || 0)), price: it.price === "" ? (b ? offerPrice(b) : 0) : Math.max(0, Number(it.price) || 0) }; });
    const subtotal = lines.reduce((a, l) => a + (l.b ? l.qty * l.price : 0), 0), discount = s.free ? subtotal : Math.min(subtotal, Math.max(0, Number(s.discount) || 0));
    const total = s.free ? 0 : subtotal - discount, received = s.free ? 0 : s.paid === "" ? total : Math.max(0, Math.round(Number(s.paid) || 0)), paid=Math.min(total,received);
    return { lines, subtotal, discount, total, paid, received, changeDue:Math.max(0,received-total), due: total - paid };
  }
  function sumSale() {
    const el = $("#bkSum", C); if (!el || !S.sale) return;
    const c = calc();
    const paidInput = $('[data-s="paid"]', C);
    if (paidInput && S.sale.paid === "" && document.activeElement !== paidInput) paidInput.value = c.paid;
    c.lines.forEach((l, i) => { const td = $("#bkLt" + i, C); if (td) td.textContent = l.b ? money(l.qty * l.price) : "—"; });
    el.innerHTML = `<span>মোট <b>${money(c.subtotal)}</b></span>${c.discount ? `<span>ছাড় <b>− ${money(c.discount)}</b></span>` : ""}<span class="bk-total">দিতে হবে <b>${money(c.total)}</b></span><span>হাতে নিলেন <b>${money(c.received)}</b></span>${c.changeDue?`<span class="bk-change-due">ক্রেতা ফেরত পাবেন <b>${money(c.changeDue)}</b></span>`:""}<span class="${c.due ? "bk-low" : ""}">বাকি <b>${money(c.due)}</b></span>${S.sale.free ? '<span class="chip ok">🎁 ফ্রি</span>' : ""}`;
  }
  let saleBusy = false; // দুবার চাপে দুটো বিক্রি যেন না হয়
  async function doSale() {
    if (saleBusy) return;
    const s = S.sale, c = calc();
    const items = s.items.filter((it) => it.bookId).map((it) => ({ bookId: it.bookId, qty: Math.floor(Number(it.qty) || 0), price: it.price === "" ? undefined : Number(it.price) || 0 }));
    if (s.buyerType === "student" && !DB().students.some(st=>st.id===s.studentId)) return toast("তালিকা থেকে শিক্ষার্থী বেছে নিন",true);
    if (!items.length) return toast("অন্তত একটা বই / শিট বেছে নিন", true);
    if (c.due && s.buyerType === "outside" && !s.phone && !confirm("বাকি রাখছেন কিন্তু ক্রেতার মোবাইল নেই। তবুও সেভ করবেন?")) return;
    saleBusy = true;
    try {
      const r = await api("/api/admin/books/sale", { body: { ...s, studentId: s.studentId.trim(), items, paid: c.received } });
      S.sale = blankSale(); S.studentQ=""; await X.load(); render();
      toast(`বিক্রি সেভ হয়েছে — রসিদ নং S${bn(r.item.saleNo)}`);
      if (confirm("রসিদ প্রিন্ট করবেন?")) receipt(r.item);
    } catch (e) { toast(e.message, true); }
    finally { saleBusy = false; }
  }

  // ---------- বিক্রির খাতা ----------
  function salesHtml() {
    const q = S.saleQ.trim().toLowerCase();
    const L = sales().filter((s) => (S.saleFilter === "change" ? changeDueOf(s)>0 : S.saleFilter === "due" ? dueOf(s) > 0 : S.saleFilter === "free" ? s.free : S.saleFilter === "student" ? s.buyerType === "student" : S.saleFilter === "outside" ? s.buyerType === "outside" : true)
      && (!S.month || String(s.date).startsWith(S.month)) && (!q || (window.SICStudentSearch.match(s, q, ["S" + s.saleNo, linesText(s.lines)]) || window.SICStudentSearch.match(DB().students.find(student => student.id === s.studentId), q))));
    const tot = L.reduce((a, s) => a + Number(s.total || 0), 0), got = L.reduce((a, s) => a + paidOf(s), 0), due = L.reduce((a, s) => a + dueOf(s), 0), changeDue=L.reduce((n,s)=>n+changeDueOf(s),0), copies = L.reduce((a, s) => a + s.lines.reduce((n, l) => n + l.qty, 0), 0);
    const chips = [["all", "সব"], ["due", "বাকি আছে"], ["change", "ক্রেতার ফেরত বাকি"], ["free", "ফ্রি দেওয়া"], ["student", "শিক্ষার্থী"], ["outside", "বাইরের ক্রেতা"]];
    return `<section class="card"><div class="bk-head bk-sales-toolbar"><h3>বিক্রির খাতা</h3><input type="search" data-saleq value="${esc(S.saleQ)}" placeholder="নাম, আইডি, মোবাইল, রসিদ নং"><input type="month" data-month value="${esc(S.month)}" title="মাস (খালি = সব)"></div>
      <div class="gl-chips bk-sales-filters">${chips.map(([k, t]) => `<button type="button" data-sf="${k}" class="${S.saleFilter === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="bk-sum bk-sum-top"><span><small>বিক্রি / কপি</small><b>${bn(L.length)}টি · ${bn(copies)} কপি</b></span><span>মোট দাম <b>${money(tot)}</b></span><span>বিলে জমা <b>${money(got)}</b></span>${changeDue?`<span class="bk-change-due">ক্রেতাদের ফেরত বাকি <b>${money(changeDue)}</b></span>`:""}<span class="${due ? "bk-low" : ""}">বাকি <b>${money(due)}</b></span></div>
      ${L.length ? `<div class="tbl-wrap"><table class="exam-entry-table bk-tbl bk-ledger"><thead><tr><th>রসিদ · তারিখ</th><th>ক্রেতা</th><th>কী কী</th><th class="num">মোট</th><th class="num">জমা</th><th class="num">বাকি</th><th></th></tr></thead><tbody>
      ${L.map((s) => `<tr><td><b>S${bn(s.saleNo)}</b><small>${U.date(s.date)}${s.orderId ? " · অনলাইন" : ""}${s.soldBy ? ` · ${esc(s.soldBy)}` : ""}</small></td><td class="bk-buyer">${buyer(s)}</td><td class="bk-what"><div class="bk-what-list">${s.lines.map((l) => `<span>${esc(l.title)} <b>× ${bn(l.qty)}</b></span>`).join("")}${s.discount && !s.free ? `<small>ছাড় ${money(s.discount)}</small>` : ""}${s.delivery ? `<small>ডেলিভারি ${money(s.delivery)}</small>` : ""}</div></td>
        <td class="num">${s.free ? '<span class="chip ok">ফ্রি</span>' : money(s.total)}</td><td class="num"><div class="bk-paid-cell"><b class="bk-paid-amount">${money(paidOf(s))}</b>${Number(s.changeHeld||0)?changeDueOf(s)?`<span class="bk-buyer-credit"><span>ক্রেতা ফেরত পাবেন</span><strong>${money(changeDueOf(s))}</strong></span>`:`<span class="bk-change-settled">✓ ফেরত দেওয়া হয়েছে</span>`:""}</div></td><td class="num">${dueOf(s) ? `<b class="bk-low">${money(dueOf(s))}</b>` : "—"}</td>
        <td class="num bk-acts">${!MOD&&changeDueOf(s)?`<button type="button" class="btn sm line" data-change-return="${s.id}">↩ টাকা ফেরত দিন</button>`:""}${dueOf(s) ? `<button type="button" class="btn sm gold" data-pay="${s.id}">টাকা জমা</button>` : ""}<button type="button" class="btn sm line" data-rcpt="${s.id}">রসিদ</button>${MOD ? "" : `<button type="button" class="btn sm line danger" data-cancel="${s.id}" title="বিক্রি বাতিল — স্টক ফেরত আসবে">বাতিল</button>`}</td></tr>`).join("")}</tbody></table></div>`
      : '<p class="empty">এই ফিল্টারে কোনো বিক্রি নেই।</p>'}</section>`;
  }
  function changeReturnForm(s){const due=changeDueOf(s);X.openForm({title:"ক্রেতার টাকা ফেরত — S"+s.saleNo,saveText:"টাকা ফেরত দিয়েছি",fields:[{type:"html",html:`<p class="wide">${esc(s.name)} · ফেরত বাকি <b>${money(due)}</b></p>`},{name:"amount",label:"কত টাকা ফেরত দিয়েছেন",type:"number",min:1,max:due,required:true},{name:"method",label:"মাধ্যম",type:"select",options:META().methods.map(m=>[m,m])},{name:"date",label:"তারিখ",type:"date"}],values:{amount:due,method:META().methods[0],date:U.today()},onSave:async d=>{await api("/api/admin/books/sales/"+s.id+"/change-return",{body:{...d,expectedDue:due}});await X.load();render();toast("ফেরতের হিসাব সেভ হয়েছে");}});}
  function payForm(s) {
    X.openForm({
      title: `বাকি জমা — S${bn(s.saleNo)} · ${s.name}`,
      fields: [
        { type: "html", html: `<p class="bk-note wide">মোট ${money(s.total)} · আগে জমা ${money(paidOf(s))} · <b>বাকি ${money(dueOf(s))}</b></p>` },
        { name: "amount", label: "কত টাকা জমা নিচ্ছেন", type: "number", min: 1, required: true },
        { name: "method", label: "মাধ্যম", type: "select", options: META().methods.map((m) => [m, m]) },
        ...(MOD ? [] : [{ name: "date", label: "তারিখ", type: "date" }]),
      ],
      values: { amount: dueOf(s), method: META().methods[0], date: U.today() },
      onSave: async (d) => { const r = await api(`/api/admin/books/sales/${s.id}/pay`, { body: d }); await X.load(); render(); toast(dueOf(r.item) ? `জমা হয়েছে — আরও বাকি ${money(dueOf(r.item))}` : "পুরো টাকা শোধ হয়েছে"); },
    });
  }
  function receipt(s) {
    const st = s.studentId && DB().students.find((x) => x.id === s.studentId);
    X.printDoc(`বইয়ের রসিদ S${s.saleNo}`, `<h2 style="margin:6px 0 2px">মানি রসিদ — বই ও শিট</h2>
      <p>রসিদ নং: <b>S${bn(s.saleNo)}</b> · তারিখ: <b>${U.date(s.date)}</b>${s.orderId ? " · অনলাইন অর্ডার" : ""}</p>
      <p>ক্রেতা: <b>${esc(s.name)}</b>${st ? ` · আইডি ${esc(st.id)} · ব্যাচ ${esc(X.batchName(st.batchId))}` : ""}${s.phone ? " · মোবাইল " + esc(s.phone) : ""}${s.address ? `<br>ঠিকানা: ${esc(s.address)}` : ""}</p>
      <table><thead><tr><th>#</th><th>বই / শিট</th><th class="r">পরিমাণ</th><th class="r">দাম</th><th class="r">মোট</th></tr></thead><tbody>
      ${s.lines.map((l, i) => `<tr><td>${bn(i + 1)}</td><td>${esc(l.title)}</td><td class="r">${bn(l.qty)}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.qty * l.price)}</td></tr>`).join("")}
      <tr><td colspan="4" class="r">মোট</td><td class="r">${money(s.subtotal)}</td></tr>
      ${s.discount ? `<tr><td colspan="4" class="r">${s.free ? "ফ্রি" : "ছাড়"}</td><td class="r">− ${money(s.discount)}</td></tr>` : ""}
      ${s.delivery ? `<tr><td colspan="4" class="r">ডেলিভারি চার্জ</td><td class="r">${money(s.delivery)}</td></tr>` : ""}
      <tr><td colspan="4" class="r"><b>দিতে হবে</b></td><td class="r"><b>${money(s.total)}</b></td></tr>
      ${Number(s.changeHeld||0)?`<tr><td colspan="4" class="r">হাতে নেওয়া মোট টাকা</td><td class="r">${money(paidOf(s)+Number(s.changeHeld))}</td></tr><tr><td colspan="4" class="r">ক্রেতাকে ফেরত দেওয়া</td><td class="r">${money((s.changeReturns||[]).reduce((n,r)=>n+Number(r.amount||0),0))}</td></tr><tr><td colspan="4" class="r"><b>ক্রেতা ফেরত পাবেন</b></td><td class="r"><b>${money(changeDueOf(s))}</b></td></tr>`:""}
      <tr><td colspan="4" class="r">বিলে জমা</td><td class="r">${money(paidOf(s))}</td></tr>
      <tr><td colspan="4" class="r"><b>বাকি</b></td><td class="r"><b>${money(dueOf(s))}</b></td></tr></tbody></table>
      ${(s.payments || []).length > 1 ? `<p style="margin-top:8px">জমার ইতিহাস: ${s.payments.map((p) => `${U.date(p.date)} — ${money(p.amount)} (${esc(p.method)})`).join(" · ")}</p>` : ""}
      <div class="sign" style="position:relative;margin-top:25mm">${bookPaidSeal(s.total,paidOf(s))}<span>ক্রেতার স্বাক্ষর</span>${U.sig("গ্রহণকারীর স্বাক্ষর")}</div>`);
  }

  // ---------- অনলাইন অর্ডার ----------
  function onlinePaymentInfo(o){
    if(!o.pay)return '<div class="bk-online-pay"><b>ক্যাশ অন ডেলিভারি</b><small>পণ্য হাতে পেয়ে টাকা দেবেন</small></div>';
    const method={bkash:"বিকাশ",nagad:"নগদ",rocket:"রকেট",upay:"উপায়"}[o.pay.method]||"বিকাশ";
    const label=method+" · "+({submitted:"যাচাইয়ের অপেক্ষায়",paid:"পেমেন্ট অনুমোদিত",rejected:"তথ্য মেলেনি",refunded:"টাকা ফেরত দেওয়া হয়েছে"}[o.pay.status]||"পেমেন্ট");
    return `<div class="bk-online-pay"><b>${label} · ${money(o.pay.amount)}</b><small>পাঠানো নম্বর: ${esc(o.pay.sender)} · TrxID: ${esc(o.pay.trxId)}</small></div>`;
  }
  function orderDeliveryInfo(o){
    const done=o.status==="delivered",cancelled=o.status==="cancelled",shipped=o.status==="shipped";
    const title=done?(o.pickup?"বই হাতে দেওয়া হয়েছে":"ক্রেতা বই পেয়েছেন"):cancelled?"অর্ডার বাতিল":shipped?"কুরিয়ারে পাঠানো হয়েছে":"বই দেওয়া এখনও নিশ্চিত করা হয়নি";
    const detail=done?(o.deliveredAt?"ডেলিভারি নিশ্চিত: "+when(o.deliveredAt):"ডেলিভারি সম্পন্ন হিসেবে সংরক্ষিত"):cancelled?"এই অর্ডারের ডেলিভারি বন্ধ":shipped?"ক্রেতা বই পেলে নিচের বাটনে নিশ্চিত করুন":o.pickup?"ক্রেতার হাতে বই দেওয়ার পরে ‘বই হাতে দিয়েছি’ চাপুন।":"ক্রেতার কাছে বই পৌঁছালে ‘ক্রেতা বই পেয়েছেন’ চাপুন।";
    return `<div class="bk-delivery-state ${done?"is-done":cancelled?"is-cancelled":shipped?"is-shipped":"is-pending"}" role="status"><span class="bk-delivery-symbol" aria-hidden="true">${done?"✓":cancelled?"×":shipped?"🚚":"!"}</span><div><b>${title}</b><small>${esc(detail)}</small></div></div>`;
  }
  // মডারেটর: অগ্রিম পেমেন্টের অর্ডার অ্যাডমিন যাচাই না করা পর্যন্ত বই দেওয়া যায় না (সার্ভারেও একই নিয়ম)
  const waitPay = (o) => MOD && o.status === "new" && !o.saleId && (["bkash", "nagad", "rocket", "upay"].includes(o.paymentMode) || o.preorder) && o.pay?.status !== "paid";
  const orderDue = (o) => { const sale = (DB().bookSales || []).find((s) => s.id === o.saleId); return sale ? dueOf(sale) : Math.max(0, Number(o.total) - (o.pay?.status === "paid" ? Number(o.pay.amount) : 0)); };
  function orderDeliverForm(o) {
    const due = orderDue(o);
    X.openForm({ title: `${o.pickup ? "বই হাতে দিন" : "ক্রেতা বই পেয়েছেন"} — #${bn(o.orderNo)}`, saveText: due ? `${money(due)} নিয়ে বই দিন` : "বই দেওয়া নিশ্চিত করুন",
      fields: [{ type: "html", html: `<div class="wide bk-delivery-summary"><b>${esc(o.name)}</b><div><span>মোট <strong>${money(o.total)}</strong></span><span class="${due ? "due" : "paid"}">${due ? "নিতে হবে " + money(due) : "✓ সম্পূর্ণ পরিশোধিত"}</span></div><p>${esc(linesText(o.lines))}</p></div>` }, ...(due ? [{ name: "method", label: "টাকা কীভাবে নিলেন", type: "select", wide: true, options: META().methods.map((m) => [m, m]) }] : [])],
      values: { method: META().methods[0] },
      onSave: async (d) => { await api(`/api/admin/books/orders/${o.id}`, { body: { action: "deliver", method: d.method } }); await X.load(); render(); toast("বই দেওয়া সেভ হয়েছে"); } });
  }
  function ordersHtml() {
    const ST = META().status, sh = META().ship;
    const L = orders().filter((o) => S.orderFilter === "all" || (S.orderFilter === "open" ? ["new", "confirmed", "shipped"].includes(o.status) : o.status === S.orderFilter));
    const chips = [["open", "চলমান"], ["new", "নতুন"], ["shipped", "পাঠানো হয়েছে"], ["delivered", "বই দেওয়া সম্পন্ন"], ["cancelled", "বাতিল"], ["all", "সব"]];
    const cnt = (k) => orders().filter((o) => (k === "all" ? true : k === "open" ? ["new", "confirmed", "shipped"].includes(o.status) : o.status === k)).length;
    return `<section class="card"><div class="bk-head bk-online-head"><h3>ওয়েবসাইট থেকে আসা অর্ডার</h3>${MOD ? "" : '<button type="button" class="btn line" data-shipset>⚙ ডেলিভারি চার্জ</button>'}</div>
      <p class="bp-hint">ডেলিভারি চার্জ: ${esc(sh.home)} জেলায় ${money(sh.inside)}, অন্য জেলায় ${money(sh.outside)}${sh.pickup ? " · অফিস থেকে নিজে নিলে ফ্রি" : ""}। নিয়মিত অর্ডারে বিকাশ / নগদ / রকেট বা ক্যাশ অন ডেলিভারি; প্রি-অর্ডারে সম্পূর্ণ টাকা অগ্রিম। "নিশ্চিত" করলে বিক্রির খাতায় ওঠে আর স্টক কমে; বই দেওয়ার বাটনে নিশ্চিত করলে ডেলিভারি সম্পন্ন হয় এবং বাকি টাকা থাকলে জমা ধরা হয়।</p>
      <div class="gl-chips bk-order-filters">${chips.map(([k, t]) => `<button type="button" data-of="${k}" class="${S.orderFilter === k ? "on" : ""}">${t} <i>${bn(cnt(k))}</i></button>`).join("")}</div>
      ${L.length ? `<div class="bk-orders">${L.map((o) => `<article class="bk-order st-${o.status}">
        <header><b>${o.preorder?"প্রি-অর্ডার ":""}#${bn(o.orderNo)}</b><span class="chip ${ST_CLS[o.status] || ""}">${esc(o.status==="delivered"?"বই দেওয়া সম্পন্ন":o.status==="confirmed"?"অর্ডার নিশ্চিত":ST[o.status] || o.status)}</span><small>${when(o.createdAt)}</small></header>
        ${orderDeliveryInfo(o)}<div class="bk-ob"><div class="bk-order-customer"><b class="bk-order-customer-name">${esc(o.name)}</b> · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>${o.studentId ? ` · শিক্ষার্থী ${esc(o.studentId)}` : ""}
          </div><div class="bk-order-details"><small class="bk-order-fulfilment ${o.pickup ? "is-pickup" : "is-delivery"}">${o.pickup ? `<span class="bk-fulfilment-icon" aria-hidden="true">🏢</span><span><b>${o.status==="delivered"?"অফিস থেকে বই নিয়েছেন":"অফিস থেকে নিজে নেবেন"}</b><em>ডেলিভারি চার্জ নেই</em></span>` : `📍 ${esc([o.address, o.area, o.district, o.division].filter(Boolean).join(", "))}`}</small>${o.note ? `<small class="bk-order-note">💬 ${esc(o.note)}</small>` : ""}
          ${onlinePaymentInfo(o)}</div><ul class="bk-order-lines"><li class="bk-order-line-head"><span>বই / শিট</span><span>পরিমাণ</span><span>মোট টাকা</span></li>${o.lines.map((l) => `<li><span>${esc(l.title)}</span><span>${bn(l.qty)}টি</span><span>${money(l.qty * l.price)}</span></li>`).join("")}<li><span>ডেলিভারি</span><span>—</span><span>${money(o.delivery)}</span></li><li class="bk-ot"><span>মোট</span><span>${bn(o.lines.reduce((n,l)=>n+l.qty,0))}টি</span><span>${money(o.total)}</span></li></ul></div>
        <footer>${!MOD && o.pay?.status==="submitted" && o.status==="new"?`<button type="button" class="btn sm gold" data-oa="verifyPayment" data-o="${o.id}">✓ পেমেন্ট যাচাই করে অনুমোদন</button><button type="button" class="btn sm line danger" data-oa="rejectPayment" data-o="${o.id}">পেমেন্টের তথ্য মেলেনি</button>`:""}${!MOD && o.pay?.status==="paid" && o.status!=="delivered" && o.status!=="cancelled"?`<button type="button" class="btn sm line" data-oa="refundPayment" data-o="${o.id}">↩ টাকা ফেরত দিয়েছি</button>`:""}${waitPay(o) ? '<p class="bk-wait-pay">⏳ অ্যাডমিন পেমেন্ট যাচাই করলে বই দেওয়া যাবে।</p>' : ""}${!waitPay(o) && !o.pickup && o.status === "new" ? `<button type="button" class="btn sm gold" data-oa="confirm" data-o="${o.id}">✓ নিশ্চিত করুন</button>` : ""}
          ${!waitPay(o) && !o.pickup && ["new", "confirmed"].includes(o.status) ? `<button type="button" class="btn sm line" data-oa="ship" data-o="${o.id}">🚚 পাঠানো হয়েছে</button>` : ""}
          ${!waitPay(o) && ["new", "confirmed", "shipped"].includes(o.status) ? `<button type="button" class="btn sm gold bk-deliver-action" data-oa="deliver" data-o="${o.id}">${o.pickup?"✓ বই হাতে দিয়েছি":"✓ ক্রেতা বই পেয়েছেন"}</button>${MOD ? "" : `<button type="button" class="btn sm line danger" data-oa="cancel" data-o="${o.id}">× অর্ডার বাতিল</button>`}` : ""}
          ${!MOD && ["delivered", "cancelled"].includes(o.status) ? `<button type="button" class="btn sm line" data-oa="reopen" data-o="${o.id}">আবার খুলুন</button>` : ""}
          ${o.saleId && (DB().bookSales || []).some((s) => s.id === o.saleId) ? `<button type="button" class="btn sm line" data-rcpt="${o.saleId}">রসিদ</button>` : ""}
          <a class="btn sm line" href="https://wa.me/88${esc(o.phone)}" target="_blank" rel="noopener">WhatsApp</a></footer></article>`).join("")}</div>`
      : '<p class="empty">এই ভাগে কোনো অর্ডার নেই।</p>'}</section>`;
  }
  async function orderAct(id, action) {
    const o = orders().find((x) => x.id === id); if (!o) return;
    if (MOD && action === "deliver") return orderDeliverForm(o);
    const ask = {verifyPayment:`#${o.orderNo} — পেমেন্ট নম্বর ${o.pay?.sender}, TrxID ${o.pay?.trxId}, টাকা ${money(o.pay?.amount)}। নিজের নির্বাচিত পেমেন্ট হিসাবে টাকা পেয়েছেন এবং মিলিয়েছেন—নিশ্চিত?`,rejectPayment:`#${o.orderNo} — পেমেন্টের তথ্য মেলেনি হিসেবে রাখবেন?`,refundPayment:`#${o.orderNo} — ${money(o.pay?.amount)} ক্রেতাকে ফেরত দিয়েছেন—নিশ্চিত? অর্ডার বাতিল হবে এবং স্টক ফেরত আসবে।`, confirm: `#${o.orderNo} নিশ্চিত করবেন? বিক্রির খাতায় উঠবে আর স্টক কমবে।`, deliver: `#${o.orderNo} — ${o.pickup?"ক্রেতার হাতে বই দেওয়া হয়েছে":"ক্রেতা বই পেয়েছেন"}—নিশ্চিত করবেন?${(()=>{const sale=(DB().bookSales||[]).find(s=>s.id===o.saleId),due=sale?dueOf(sale):Math.max(0,Number(o.total)-(o.pay?.status==="paid"?Number(o.pay.amount):0));return due?" বাকি "+money(due)+" পেয়েছেন—এই টাকাও জমা হবে।":" সম্পূর্ণ পরিশোধিত; নতুন টাকা জমা হবে না।";})()}`, cancel: `#${o.orderNo} বাতিল করবেন?${o.saleId ? " বিক্রিও বাতিল হবে, স্টক ফেরত আসবে।" : ""}` }[action];
    if (ask && !confirm(ask)) return;
    try { await api(`/api/admin/books/orders/${id}`, { body: { action } }); await X.load(); render(); toast("অর্ডার আপডেট হয়েছে"); }
    catch (e) { toast(e.message, true); }
  }
  function shipForm() {
    const sh = META().ship, geo = META().geo;
    X.openForm({
      title: "ডেলিভারি চার্জ",
      fields: [
        { name: "payNagad", label: "নগদ পেমেন্ট গ্রহণের নম্বর" },
        { name: "payRocket", label: "রকেট পেমেন্ট গ্রহণের নম্বর" },
        { name: "payUpay", label: "উপায় পেমেন্ট গ্রহণের নম্বর" },
        { name: "payBkash", label: "বিকাশ পেমেন্ট গ্রহণের নম্বর", placeholder:"নম্বর ও প্রয়োজনে অ্যাকাউন্টের ধরন" },
        { name: "homeDiv", label: "আপনার বিভাগ", type: "select", options: Object.keys(geo).map((d) => [d, d]) },
        { name: "home", label: "আপনার জেলা", type: "select", options: Object.values(geo).flat().map((d) => [d, d]) },
        { name: "inside", label: "নিজের জেলায় চার্জ (৳)", type: "number", min: 0 },
        { name: "outside", label: "অন্য জেলায় চার্জ (৳)", type: "number", min: 0 },
        { name: "pickup", label: "অফিস থেকে নিজে নেওয়া যাবে (চার্জ ০)", type: "check" },
        { name: "note", label: "অর্ডার পাতায় নোট (ঐচ্ছিক)", type: "textarea", wide: true, placeholder: "যেমন: অর্ডারের ২–৪ দিনের মধ্যে কুরিয়ারে পাঠানো হয়।" },
      ],
      values: { ...sh, payBkash: DB().settings.payBkash || "", payNagad: DB().settings.payNagad || "", payRocket: DB().settings.payRocket || "", payUpay: DB().settings.payUpay || "" },
      onSave: async (d) => {
        if (!(geo[d.homeDiv] || []).includes(d.home)) throw new Error("জেলাটা ঐ বিভাগের নয় — ঠিক করে বাছুন");
        await api("/api/admin/books/settings", { body: d }); await X.load(); render(); toast("সেভ হয়েছে");
      },
    });
  }

  // ---------- স্টকের হিসাব ----------
  function stockHtml() {
    const mv = [...(DB().bookMoves || [])].map((m) => ({ ...m, k: "in" })), out = (DB().bookSales || []).map((s) => ({ k: "sale", date: s.date, createdAt: s.createdAt, s }));
    const L = [...mv, ...out].sort((a, b) => String(b.date + b.createdAt).localeCompare(String(a.date + a.createdAt))).slice(0, 200);
    return `<section class="card"><h3>স্টকের হিসাব <small class="ln-count">স্টক যোগ / বিয়োগ আর বিক্রি — শেষ ২০০টি</small></h3>
      ${L.length ? `<div class="tbl-wrap"><table class="exam-entry-table bk-tbl"><thead><tr><th>তারিখ</th><th>কী হয়েছে</th><th>বই / শিট</th><th class="num">পরিমাণ</th><th>নোট</th></tr></thead><tbody>
      ${L.map((x) => x.k === "in" ? `<tr><td>${U.date(x.date)}</td><td><span class="chip ${x.qty > 0 ? "ok" : "bad"}">${x.qty > 0 ? "স্টক যোগ" : "স্টক বিয়োগ"}</span></td><td>${esc((bookById(x.bookId) || {}).title || "—")}</td><td class="num"><b>${x.qty > 0 ? "+" : "−"}${bn(Math.abs(x.qty))}</b></td><td>${esc(x.note || "")}${x.cost ? ` · খরচ ${money(x.cost)}` : ""}</td></tr>`
        : `<tr><td>${U.date(x.date)}</td><td><span class="chip ${x.s.free ? "gold" : ""}">${x.s.free ? "ফ্রি দেওয়া" : "বিক্রি"} S${bn(x.s.saleNo)}</span></td><td>${esc(linesText(x.s.lines))}</td><td class="num"><b>−${bn(x.s.lines.reduce((n, l) => n + l.qty, 0))}</b></td><td>${esc(x.s.name)}</td></tr>`).join("")}</tbody></table></div>`
      : '<p class="empty">এখনো কোনো হিসাব নেই।</p>'}</section>`;
  }

  // ---------- ঘটনা ----------
  function onClick(e) {
    const t = (s) => e.target.closest(s); let el;
    if ((el = t("[data-book-student]"))) { S.sale.studentId=el.dataset.bookStudent; const student=DB().students.find(x=>x.id===S.sale.studentId);S.studentQ=student ? student.id + " · " + student.name : "";return render(); }
    if ((el=t("[data-booking-sms]"))) {
      const b=(DB().bookBookings || []).find(b=>b.id===el.dataset.bookingSms);
      if(!confirm(b.name+"-কে বুকিং / ডেলিভারির SMS আবার পাঠাবেন? আগের SMS পৌঁছে থাকলে একই বার্তা আবার যাবে এবং SMS চার্জ কাটবে।"))return;
      el.disabled=true;
      return api("/api/admin/books/bookings/"+b.id,{body:{action:"resendSms"}}).then(async r=>{await X.load();render();const info=r.item.smsNotifications?.[b.status==="delivered"?"bookDelivery":"bookBooking"];toast(info?.ok?"SMS গেটওয়ে গ্রহণ করেছে":info?.error || "SMS পাঠানোর ফল নিশ্চিত নয়",!info?.ok);}).catch(error=>{el.disabled=false;toast(error.message,true);});
    }
    if (t("[data-new-booking]")) return bookingForm();
    if((el=t("[data-booking-filter]"))){S.bookingFilter=el.dataset.bookingFilter;return render();}
    if((el=t("[data-booking-export]")))return exportBookings(el.dataset.bookingExport);
    if(t("[data-booking-clear]")){S.bookingQ="";const input=$("[data-booking-query]",C);if(input){input.value="";input.focus();}drawBookingSearch();return;}
    if ((el=t("[data-booking-edit]"))) return bookingForm((DB().bookBookings || []).find(b=>b.id===el.dataset.bookingEdit));
    if ((el=t("[data-booking-print]"))) return bookingPrint((DB().bookBookings || []).find(b=>b.id===el.dataset.bookingPrint));
    if ((el=t("[data-booking-deliver]"))) return deliverBooking((DB().bookBookings || []).find(b=>b.id===el.dataset.bookingDeliver));
    if ((el=t("[data-booking-action]"))) {
      const action=el.dataset.bookingAction,id=el.dataset.bookingId;
      if(!confirm(action==="refund"?"অগ্রিম টাকা ক্রেতাকে ফেরত দিয়েছেন—নিশ্চিত?":action==="cancel"?"বুকিং বাতিল করবেন? অগ্রিম থাকলে ফেরতের হিসাব আলাদা থাকবে।":"বই প্রস্তুত হিসেবে রাখবেন?"))return;
      return api("/api/admin/books/bookings/"+id,{body:{action}}).then(async()=>{await X.load();render();toast("সেভ হয়েছে");}).catch(error=>toast(error.message,true));
    }
    if ((el = t("[data-tab]"))) { S.tab = el.dataset.tab; return render(); }
    if (t("[data-new]")) return bookForm(null);
    if ((el = t("[data-edit]"))) return bookForm(bookById(el.dataset.edit));
    if ((el = t("[data-stock]"))) return stockForm(bookById(el.dataset.stock));
    if ((el = t("[data-del]"))) { const b = bookById(el.dataset.del); return X.remove("books", b.id, `"${b.title}"`); }
    if ((el = t("[data-sell]"))) { S.sale = blankSale(); S.studentQ=""; S.sale.items[0].bookId = el.dataset.sell; S.tab = "sell"; return render(); }
    if ((el = t("[data-buyer]"))) { S.sale.buyerType = el.dataset.buyer; return render(); }
    if (t("[data-addline]")) { S.sale.items.push({ bookId: "", qty: 1, price: "" }); return render(); }
    if ((el = t("[data-rmline]"))) { S.sale.items.splice(+el.dataset.rmline, 1); return render(); }
    if (t("[data-dosale]")) return doSale();
    if (t("[data-resetsale]")) { S.sale = blankSale(); S.studentQ=""; return render(); }
    if ((el = t("[data-sf]"))) { S.saleFilter = el.dataset.sf; return render(); }
    if((el=t("[data-change-return]")))return changeReturnForm(sales().find(s=>s.id===el.dataset.changeReturn));
    if ((el = t("[data-pay]"))) return payForm(sales().find((s) => s.id === el.dataset.pay));
    if ((el = t("[data-rcpt]"))) return receipt(sales().find((s) => s.id === el.dataset.rcpt));
    if ((el = t("[data-cancel]"))) {
      const s = sales().find((x) => x.id === el.dataset.cancel);
      if (!confirm(`S${s.saleNo} — ${s.name}-এর বিক্রি বাতিল করবেন?\n${linesText(s.lines)} স্টকে ফেরত যাবে${paidOf(s) ? `, আর জমা ${money(paidOf(s))}-এর হিসাবও মুছে যাবে` : ""}।`)) return;
      return api(`/api/admin/books/sales/${s.id}`, { method: "DELETE" }).then(async () => { await X.load(); render(); toast("বিক্রি বাতিল হয়েছে"); }).catch((er) => toast(er.message, true));
    }
    if ((el = t("[data-of]"))) { S.orderFilter = el.dataset.of; return render(); }
    if ((el = t("[data-oa]"))) return orderAct(el.dataset.o, el.dataset.oa);
    if (t("[data-shipset]")) return shipForm();
  }
  function onInput(e) {
    const d = e.target.dataset;
    if ("bookingQuery" in d) {S.bookingQ=e.target.value;drawBookingSearch();return;}
    if ("q" in d) { S.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("[data-q]", C); i.focus(); i.selectionStart = i.selectionEnd = pos; return; }
    if ("saleq" in d) { S.saleQ = e.target.value; const pos = e.target.selectionStart; render(); const i = $("[data-saleq]", C); i.focus(); i.selectionStart = i.selectionEnd = pos; return; }
    if (!S.sale) return;
    if ("studentQuery" in d) {
      S.studentQ=e.target.value;S.sale.studentId="";
      const exact=saleStudents().find(st=>window.SICStudentSearch.text(st.id)===window.SICStudentSearch.text(S.studentQ));if(exact)S.sale.studentId=exact.id;
      const pick=$("[data-student-pick]",C);if(pick)pick.value=S.sale.studentId;
      drawStudentSearch();return;
    }
    if ("line" in d && d.k !== "bookId") { S.sale.items[+d.line][d.k] = e.target.value; return sumSale(); }
    if (d.s && e.target.type !== "checkbox" && e.target.tagName !== "SELECT") {
      S.sale[d.s] = e.target.value;
      if (d.s === "studentId") { const pick = $("[data-student-pick]", C); if (pick) pick.value = e.target.value.trim(); const st = DB().students.find((x) => x.id === e.target.value.trim()), w = $("#bkWho", C); if (w) w.innerHTML = st ? `<b>${esc(st.name)}</b><small>${esc(X.batchName(st.batchId))} · ${esc(st.phone || st.guardianPhone || "")}</small>` : e.target.value ? '<span class="bk-low">এই আইডিতে কেউ নেই</span>' : "<small>আইডি লিখলে নাম দেখাবে</small>"; }
      return sumSale();
    }
  }
  function onChange(e) {
    const d = e.target.dataset;
    if ("bookingSort" in d) {S.bookingSort=e.target.value;return render();}
    if ("month" in d) { S.month = e.target.value; return render(); }
    if (!S.sale) return;
    if ("studentSession" in d || "studentBatch" in d) {
      if ("studentSession" in d) { S.studentSession = e.target.value; S.studentBatch = ""; }
      else S.studentBatch = e.target.value;
      if (!saleStudents().some((x) => x.id === S.sale.studentId)) { S.sale.studentId = ""; S.studentQ=""; }
      return render();
    }
    if ("studentPick" in d) { S.sale.studentId = e.target.value; const st=DB().students.find(x=>x.id===S.sale.studentId);S.studentQ=st ? st.id + " · " + st.name : "";return render(); }
    if ("line" in d && d.k === "bookId") { const it = S.sale.items[+d.line]; it.bookId = e.target.value; it.price = ""; return render(); }
    if (d.s === "free") { S.sale.free = e.target.checked; return render(); }
    if (d.s) { S.sale[d.s] = e.target.value; return sumSale(); } // মাধ্যম, তারিখ (ক্যালেন্ডার থেকে)
  }

  return function booksPage(c, arg) { if(arg==="bookings"){S.tab="bookings";S.bookingFilter="open";S.bookingQ="";} C = c; c.onclick = onClick; c.oninput = onInput; c.onchange = onChange; render(); };
};

