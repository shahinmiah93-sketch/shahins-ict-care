// Cloudflare Git deployment enabled
// Shahin's ICT Care — লোকাল সার্ভার
// চালাতে: node server.mjs   (অথবা "Start Website.bat" এ ডাবল-ক্লিক)
// সব তথ্য data/database.json ফাইলে থাকে; পাসওয়ার্ড থাকে data/auth.json-এ।
//
// কাঠামো: সেশন (HSC-27) → ক্লাস ব্যাচ (27-B)। মডিউল (০১–০৫) আলাদা।
// শিক্ষার্থী একটি সেশন ও ব্যাচে থাকে, আর এক বা একাধিক মডিউলে ভর্তি (enrollment) হতে পারে।

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { seedDatabase, makeBatches, DB_VERSION } from "./seed.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
// পরীক্ষার হিসাব (গড়, পাস-ফেল, মেধাক্রম) — ব্রাউজারের সাথে একই ফাইল
await import(pathToFileURL(path.join(PUBLIC, "js", "examcalc.js")).href);
const EC = globalThis.ExamCalc;
const DATA = path.join(ROOT, "data");
const DB_FILE = path.join(DATA, "database.json");
const AUTH_FILE = path.join(DATA, "auth.json");
const BACKUPS = path.join(DATA, "backups");
const ADMISSION_FILES = path.join(DATA, "admission-files");
fs.mkdirSync(ADMISSION_FILES, { recursive: true });
const PHOTOS = path.join(DATA, "photos"); // শিক্ষার্থী ও আবেদনের ছবি (s-<id>.jpg, a-<id>.jpg)
const PORT = Number(process.env.PORT) || 8090;
const HOST = "127.0.0.1"; // শুধু এই কম্পিউটার থেকে খোলা যায়
// অ্যাডমিন লগইন চালু: প্রথমে ৬ সংখ্যার PIN, তারপর ইমেইল + পাসওয়ার্ড।
// (শুধু লোকালে পরীক্ষার জন্য বন্ধ করতে: "Start Website.bat"-এ  set ADMIN_LOCK=0)
const ADMIN_LOCK = process.env.ADMIN_LOCK !== "0";
// লগইন একবার করলে অনেকদিন থাকে; প্রতিবার ব্যবহারে মেয়াদ আবার বাড়ে।
// লগইন data/logins.json-এ রাখা হয়, তাই সার্ভার নতুন করে চালু হলেও লগআউট হয় না।
const SESSION_DAYS = 90;
const LOGINS_FILE = path.join(DATA, "logins.json");

const DOCS = path.join(DATA, "docs"); // পরীক্ষার প্রশ্ন, উত্তরপত্র, দেখা খাতা (PDF / ছবি / ভিডিও …)
fs.mkdirSync(BACKUPS, { recursive: true });
fs.mkdirSync(PHOTOS, { recursive: true });
fs.mkdirSync(DOCS, { recursive: true });
const BANNERS = path.join(DATA, "banners"); // মূল পাতার ব্যানার স্লাইডারের ছবি (<id>.jpg / .png / .webp / .gif)
fs.mkdirSync(BANNERS, { recursive: true });
const GALLERY = path.join(DATA, "gallery"); // পাবলিক সাইটের ফটো গ্যালারি
fs.mkdirSync(GALLERY, { recursive: true });
const ACHIEVERS = path.join(DATA, "achievers"); // মূল পাতার "সফল শিক্ষার্থী" ছবি
fs.mkdirSync(ACHIEVERS, { recursive: true });
const LEARN_IMG = path.join(DATA, "learn-images"); // ফ্রি ক্লাসের থাম্বনেইল আর অনলাইন কোর্সের কভার ছবি
const VIDEOS = path.join(DATA, "videos"); // আপলোড করা ভিডিও (ফ্রি ক্লাস: fc-<id>, কোর্সের ক্লাস: oc-<কোর্স>-<ক্লাস>)
fs.mkdirSync(LEARN_IMG, { recursive: true });
fs.mkdirSync(VIDEOS, { recursive: true });
const NOTICE_PDFS = path.join(DATA, "notice-pdfs"); // নোটিশের সাথে জুড়ে দেওয়া PDF (<নোটিশ id>.pdf) — যেমন পরীক্ষার রুটিন
fs.mkdirSync(NOTICE_PDFS, { recursive: true });
const EXAM_ROUTINES = path.join(DATA, "exam-routines"); // পরীক্ষার রুটিন PDF (<id>.pdf) — শিক্ষার্থীর প্যানেলে যায়
fs.mkdirSync(EXAM_ROUTINES, { recursive: true });
const TEACHER_IMG = path.join(DATA, "teacher-photos"); // শিক্ষকের আপলোড করা ছবি (<id>.jpg …)
fs.mkdirSync(TEACHER_IMG, { recursive: true });
const COURSE_IMG = path.join(DATA, "course-images"); // কোর্স মডিউলের কভার ছবি (<id>.jpg …)
fs.mkdirSync(COURSE_IMG, { recursive: true });
const COURSE_PDFS = path.join(DATA, "course-routines"); // কোর্স মডিউলের ক্লাস রুটিন PDF (<id>.pdf)
fs.mkdirSync(COURSE_PDFS, { recursive: true });
const DAILY_IMG = path.join(DATA, "daily-images"); // "প্রতিদিন শিখি" পোস্টের ছবি (<id>.jpg …)
fs.mkdirSync(DAILY_IMG, { recursive: true });
const EBOOK_IMG = path.join(DATA, "ebook-covers"); // ই-বুকের কভার ছবি (<id>.jpg …)
const EBOOK_PDFS = path.join(DATA, "ebook-pdfs"); // ই-বুকের PDF (<id>.pdf) — ফ্রি: লগইন করলে, প্রিমিয়াম: কেনা থাকলে
fs.mkdirSync(EBOOK_IMG, { recursive: true }); fs.mkdirSync(EBOOK_PDFS, { recursive: true });
const BOOK_IMG = path.join(DATA, "book-covers"); // ছাপা বই ও শিটের কভার ছবি (<id>.jpg …)
fs.mkdirSync(BOOK_IMG, { recursive: true });
function streamEbookPdf(res, ebook) {
  const stream = fs.createReadStream(ebookPdf(ebook));
  return res.sendStream ? res.sendStream(stream) : stream.pipe(res);
}
const ebookPdf = (e) => path.join(EBOOK_PDFS, `${String(e.id).replace(/[^\w-]/g, "")}.pdf`);
const QNA = path.join(DATA, "qna"); // প্রশ্নোত্তর বক্সের ফাইল: <id>-q-image / q-audio (প্রশ্নকারীর), a-image / a-audio / a-video (শিক্ষকের উত্তর)
fs.mkdirSync(QNA, { recursive: true });
const routinePdf = (c) => path.join(COURSE_PDFS, `${String(c.id).replace(/[^\w-]/g, "")}.pdf`);
const examRoutineFile = (r) => path.join(EXAM_ROUTINES, `${String(r.id).replace(/[^\w-]/g, "")}.pdf`);
const noticePdf = (n) => path.join(NOTICE_PDFS, `${String(n.id).replace(/[^\w-]/g, "")}.pdf`);

// ---------- ডেটাবেজ ----------
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJsonAtomic(file, data) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

let db = readJson(DB_FILE, null);
if (!db) {
  db = seedDatabase();
  writeJsonAtomic(DB_FILE, db);
  console.log("নতুন ডেটাবেজ তৈরি হয়েছে (নমুনা তথ্যসহ)।");
} else if ((db.meta?.version || 1) < DB_VERSION) {
  // পুরনো কাঠামো (শুধু নমুনা তথ্য ছিল) → নতুন কাঠামো; যোগাযোগের তথ্য রাখা হয়, আগের ফাইলের কপি থাকে
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-v${DB_VERSION}-${Date.now()}.json`));
  const s = db.settings || {};
  const keep = Object.fromEntries(["phone", "phone2", "whatsapp", "email", "facebook", "mapUrl"].filter((k) => s[k] && !/X{3}/.test(s[k])).map((k) => [k, s[k]]));
  db = seedDatabase(keep);
  writeJsonAtomic(DB_FILE, db);
  console.log(`ডেটাবেজ নতুন কাঠামোয় (v${DB_VERSION}) আপডেট হয়েছে।`);
}
const COLLECTIONS = ["sessions", "courses", "batches", "students", "enrollments", "payments", "exams", "enquiries", "notices", "teachers", "applications", "closures", "docs", "homework", "quizzes", "banners", "achievers", "leads", "smsLog", "talentHunts", "thRegs", "freeClasses", "onlineCourses", "learners", "ocEnrolls", "gallery", "ratings", "onlineApps", "faqs", "qna", "ebooks", "daily", "examRoutines", "books", "bookMoves", "bookSales", "bookOrders", "bookBookings", "smsRecharges"];
for (const c of COLLECTIONS) db[c] ||= [];
db.attendance ||= {};
db.absentSent ||= {}; // আজ কার অভিভাবককে অনুপস্থিতির SMS গেছে: { তারিখ: [আইডি] }
db.absenceCalls ||= {}; // অনুপস্থিত শিক্ষার্থীর অভিভাবককে কল: { "তারিখ|আইডি": { status, reason, note, followUp, at } }
db.dueCalls ||= {}; // বকেয়া ফি-র জন্য অভিভাবককে কল: { শিক্ষার্থীর আইডি: { status, reason, note, followUp, promiseDate, at, log } }
db.monthlySent ||= {}; // এই মাসে কার অভিভাবককে অগ্রগতির SMS গেছে: { মাস: [আইডি] }
db.feeSent ||= {}; // এই মাসে কার বকেয়ার SMS গেছে: { মাস: [আইডি] }
db.quizGuests ||= []; // অনলাইন কুইজ দেওয়া ব্যাচের বাইরের শিক্ষার্থী
db.settings ||= {};
db.lists ||= { OCCUPATIONS: [], RELATIONS: [] }; // অফিস নিজে লিখে যা ব্যবহার করেছে — পরের বার তালিকায় আসে

// পুরনো আইডি (SIC-27-0001) → নতুন আইডি (270001); পুরনো/খালি সিরিয়াল → 1001 থেকে। সব জায়গার রেফারেন্স ও ছবি সাথে বদলায়।
(function migrateIds() {
  const map = {};
  for (const s of db.students) {
    const m = /^SIC-(\d{2})-(\d+)$/.exec(s.id);
    if (m) map[s.id] = m[1] + m[2].padStart(4, "0");
  }
  const badSerial = db.students.some((s) => !s.serial || s.serial > 100000);
  if (!Object.keys(map).length && !badSerial) return;
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-new-ids-${Date.now()}.json`));
  const to = (id) => map[id] || id;
  for (const s of db.students) {
    if (map[s.id]) {
      const oldPhoto = path.join(PHOTOS, `s-${s.id.replace(/[^\w-]/g, "")}.jpg`);
      if (fs.existsSync(oldPhoto)) fs.renameSync(oldPhoto, path.join(PHOTOS, `s-${map[s.id]}.jpg`));
      s.id = map[s.id];
    }
  }
  for (const c of ["enrollments", "payments", "applications"]) for (const x of db[c]) if (x.studentId) x.studentId = to(x.studentId);
  const rekey = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [to(k), v]));
  for (const e of db.exams) e.marks = rekey(e.marks);
  for (const k of Object.keys(db.attendance)) db.attendance[k] = rekey(db.attendance[k]);
  if (badSerial) {
    let n = 1000;
    [...db.students].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).forEach((s) => (s.serial = ++n));
  }
  writeJsonAtomic(DB_FILE, db);
  console.log(`শিক্ষার্থী আইডি নতুন নিয়মে বদলানো হয়েছে (${Object.keys(map).length}টি)।`);
})();

// পুরনো পরীক্ষা (এক ঘরে মোট নম্বর) → নতুন কাঠামো (ধরন, বিষয়ের CQ/MCQ, প্রতিবারের নম্বর)। নম্বর হারায় না।
(function migrateExams() {
  const old = db.exams.filter((e) => !Array.isArray(e.subjects));
  if (!old.length) return;
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-new-exams-${Date.now()}.json`));
  for (const e of old) {
    const full = Number(e.fullMarks) || 100, b = db.batches.find((x) => x.id === e.batchId);
    const marks = {};
    for (const [sid, v] of Object.entries(e.marks || {})) if (v !== "" && v !== null && v !== undefined) marks[sid] = [{ "ICT|cq": Number(v) }];
    Object.assign(e, {
      type: "weekly", mode: "cq", subjects: [{ name: "ICT", cq: full, mcq: 0 }], session: b ? b.session : "", batchIds: e.batchId ? [e.batchId] : [],
      studentIds: [...new Set([...Object.keys(marks), ...db.students.filter((s) => s.batchId === e.batchId && s.status !== "inactive").map((s) => s.id)])],
      attemptDates: [], chapter: "", syllabus: "", time: "", marks,
    });
    delete e.fullMarks; delete e.batchId;
  }
  writeJsonAtomic(DB_FILE, db);
  console.log(`পুরনো ${old.length}টি পরীক্ষা নতুন কাঠামোয় নেওয়া হয়েছে।`);
})();

// ফলাফল প্রকাশ (ফলাফল ব্যবস্থাপনা): exam.published = { [batchId]: { at } } — শিক্ষার্থী শুধু নিজের ব্যাচের প্রকাশিত ফলাফল দেখে।
// এই ব্যবস্থা চালুর আগের পরীক্ষাগুলো (নম্বর থাকলে) প্রকাশিত ধরা হয়, যাতে শিক্ষার্থীরা যা দেখছিল তা হঠাৎ লুকিয়ে না যায়।
db.resultLog ||= [];
db.settings.meritWeights ||= { weekly: 1, monthly: 1, chapter: 1, model: 1, class: 1 };
if (db.settings.meritWeights.class === undefined) db.settings.meritWeights.class = 1; // Class Assessment (পরে যোগ হওয়া ধরন)
db.settings.perfWeights ||= { exam: 40, att: 20, hw: 20, lesson: 20, minDays: 5 }; // Class Performance: ভাগ আর ন্যূনতম হাজিরার দিন
(function migratePublish() {
  const old = db.exams.filter((e) => !e.published);
  if (!old.length) return;
  for (const e of old) {
    e.published = {};
    if (!Object.keys(e.marks || {}).length) continue;
    for (const b of examBatchIds(e)) e.published[b] = { at: e.updatedAt || e.createdAt || new Date().toISOString() };
    db.resultLog.push({ id: "log_" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"), at: new Date().toISOString(), action: "publish", examId: e.id, batchIds: Object.keys(e.published), note: "আগের ফলাফল — নতুন ব্যবস্থা চালুর সময় প্রকাশিত ধরা হয়েছে" });
  }
  writeJsonAtomic(DB_FILE, db);
})();
function examBatchIds(e) { return [...new Set((e.studentIds || []).map((id) => (db.students.find((s) => s.id === id) || {}).batchId).filter(Boolean))]; }
const isPublishedFor = (e, s) => !!(e.published && s && e.published[s.batchId]);

// নতুন পেশা/সম্পর্ক মনে রাখা (শুধু অফিসের সেভ থেকে, অনলাইন আবেদন থেকে না)
function rememberLists(st) {
  const add = (key, v) => {
    v = str(v, 60);
    if (!v || v === "অন্যান্য") return;
    const l = (db.lists[key] ||= []);
    if (!l.includes(v)) { l.push(v); if (l.length > 300) l.shift(); }
  };
  add("OCCUPATIONS", st.fatherOccupation);
  add("OCCUPATIONS", st.motherOccupation);
  add("RELATIONS", st.guardianRelation);
  add("OCCUPATIONS", st.refOccupation);
  add("OCCUPATIONS", st.guardianOccupation);
  add("SOURCES", st.source);
  add("FOURTH_SUBJECTS", st.fourthSubject);
  add("EXAMS", st.sscExam);
}

function syncExamParticipants() {
  for (const ex of db.exams || []) {
    if (ex.participantMode !== "batch") continue;
    const batches = new Set(ex.batchIds || []), excluded = new Set(ex.excludedStudentIds || []);
    const ids = db.students.filter(s => s.status !== "inactive" && batches.has(s.batchId) && (!ex.session || s.session === ex.session) && !excluded.has(s.id)).map(s => s.id);
    // Keep previously recorded results even after a batch/status change.
    ex.studentIds = [...new Set([...ids, ...(ex.studentIds || []).filter(id => ex.marks?.[id] && !excluded.has(id))])];
  }
}
function saveDb() {
  syncExamParticipants();
  db.meta = { ...(db.meta || {}), version: DB_VERSION, updated: new Date().toISOString() };
  try{writeJsonAtomic(DB_FILE,db);}catch(error){try{recordSystemIssue('database-save','database','ডেটা সংরক্ষণ ব্যর্থ হয়েছে','পরিবর্তনটি সংরক্ষিত হয়েছে কি না যাচাই করুন।');}catch{}throw error;}
  try{resolveSystemIssue('database-save');}catch{}
  try{dailyBackup();try{resolveSystemIssue('backup-write');}catch{}}catch(error){try{recordSystemIssue('backup-write','backup','স্বয়ংক্রিয় ব্যাকআপ লেখা যায়নি','ব্যাকআপ ও স্টোরেজ পরীক্ষা করুন।','#settings/backup');}catch{}throw error;}
}
function dailyBackup() {
  const day = new Date().toISOString().slice(0, 10);
  const file = path.join(BACKUPS, `database-${day}.json`);
  if (fs.existsSync(file)) return;
  fs.copyFileSync(DB_FILE, file);
  const old = fs.readdirSync(BACKUPS).filter((f) => f.startsWith("database-")).sort();
  while (old.length > 30) fs.unlinkSync(path.join(BACKUPS, old.shift()));
}
dailyBackup();

// ---------- পাসওয়ার্ড ও সেশন ----------
let auth = readJson(AUTH_FILE, null); // { salt, hash, pinSalt, pinHash, email } — PIN আর পাসওয়ার্ড শুধু হ্যাশ হিসেবে
// আগের শুধু-পাসওয়ার্ডের auth.json থাকলে PIN / ইমেইল নেই → নতুন করে সেটআপ করতে হবে
const authReady = () => !!(auth && auth.hash && auth.pinHash && auth.email);
// ফাইলে টোকেনের হ্যাশ রাখা হয়, আসল টোকেন না
const tokenKey = (t) => crypto.createHash("sha256").update(t).digest("hex");
const logins = new Map(Object.entries(readJson(LOGINS_FILE, {})).filter(([, v]) => v && v.exp > Date.now())); // hash -> { role, sid, exp }
let loginsDirty = false;
function saveLogins() {
  loginsDirty = false;
  try { writeJsonAtomic(LOGINS_FILE, Object.fromEntries([...logins].filter(([, v]) => v.exp > Date.now()))); } catch (e) { console.error(e); }
}
setInterval(() => { if (loginsDirty) saveLogins(); }, 60e3).unref();
// পাসওয়ার্ড রিসেট করা হলে (auth.json নেই) পুরনো অ্যাডমিন লগইন আর কাজ করবে না
if (!authReady()) { for (const [k, v] of logins) if (v.role === "admin") logins.delete(k); saveLogins(); }
const loginFails = new Map(); // ip -> { count, until }
// PIN ঠিক হলে ৫ মিনিটের একটা টিকিট — শুধু এটা দিয়েই দ্বিতীয় ধাপ (ইমেইল + পাসওয়ার্ড) খোলে, একবারই চলে
const pinTickets = new Map(); // ticket -> { ip, exp }
const SESSION_MS = SESSION_DAYS * 24 * 3600e3;
// HTTPS-এ (Cloudflare Tunnel দিয়ে ডোমেইনে) কুকি শুধু নিরাপদ সংযোগে যায় — res.secureCookie ঠিক হয় api()-এর শুরুতে
const setLoginCookie = (res, role, token) => res.setHeader("Set-Cookie", `sic_${role}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 24 * 3600}${res.secureCookie ? "; Secure" : ""}`);

const hashPassword = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString("hex");
function checkPassword(pw) {
  if (!auth || !auth.hash) return false;
  const a = Buffer.from(hashPassword(pw, auth.salt), "hex");
  const b = Buffer.from(auth.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const sameHash = (x, y) => { const a = Buffer.from(String(x), "hex"), b = Buffer.from(String(y || ""), "hex"); return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b); };
function checkPin(pin) {
  if (!authReady()) return false;
  const a = Buffer.from(hashPassword(pin, auth.pinSalt), "hex");
  const b = Buffer.from(auth.pinHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Owner-only, purpose-bound two-channel verification. No codes in DB backups or API responses.
const OWNER_EMAIL = "shahin.miah93@gmail.com", OWNER_PHONE = "01749105902";
const SECURITY_ENV = process.env;
const SECURITY_FILE = path.join(DATA, "owner-security.json");
const ownerSecurity = readJson(SECURITY_FILE, { enabled: false, challenges: {}, sent: [] });
const saveOwnerSecurity = () => writeJsonAtomic(SECURITY_FILE, ownerSecurity);
function ownerError(message, status=400) { const e=new Error(message); e.status=status; return e; }
// লগইনের কোড যে ব্রাউজারে শুরু, সেখানেই চলে (HttpOnly কুকি)। আগে IP ধরা হতো: মোবাইল নেটওয়ার্ক / ওয়াইফাই IP বদলালে সঠিক কোডও বাতিল হতো
const ownerBound = (req,purpose) => purpose === "login" ? (req.ownerBrowser || (String(req.headers?.cookie || "").match(/(?:^|;\s*)sic_verify=([a-f0-9]{48})/) || [])[1]) : getLogin(req,"admin")?.key;
function ownerBrowser(req,res) { req.ownerBrowser=crypto.randomBytes(24).toString("hex"); res.setHeader("Set-Cookie",`sic_verify=${req.ownerBrowser}; HttpOnly; SameSite=Strict; Path=/api/admin/; Max-Age=1800${res.secureCookie?"; Secure":""}`); }
async function ownerStart(req,purpose) {
  if (!SECURITY_ENV.RESEND_API_KEY || !SECURITY_ENV.SECURITY_EMAIL_FROM) throw ownerError("ইমেইল পাঠানোর সংযোগ এখনো চালু হয়নি। তথ্য মোছা বন্ধ আছে।",503);
  if (!smsOn()) throw ownerError("SMS সার্ভিস চালু নেই। যাচাই শুরু করা যায়নি।",503);
  const now=Date.now(), bound=ownerBound(req,purpose);
  if (!bound) throw ownerError("আবার লগইন করুন",401);
  ownerSecurity.sent=(ownerSecurity.sent||[]).filter(t=>now-t<3600000);
  if(ownerSecurity.sent.length>=5 || ownerSecurity.sent.some(t=>now-t<60000)) throw ownerError("কিছুক্ষণ পরে চেষ্টা করুন। এক মিনিটে একবার, ঘণ্টায় সর্বোচ্চ ৫ বার কোড নেওয়া যাবে।",429);
  for(const [id,c] of Object.entries(ownerSecurity.challenges)) if(c.exp<=now || (c.bound===bound && c.purpose===purpose)) delete ownerSecurity.challenges[id];
  const ticket=crypto.randomBytes(32).toString("hex"), code=String(crypto.randomInt(100000,1000000)), salt=crypto.randomBytes(16).toString("hex");
  ownerSecurity.sent.push(now); saveOwnerSecurity();
  const label=purpose==="delete"?"DELETE ALL STUDENT DATA":purpose==="activate"?"ENABLE ADMIN LOGIN SECURITY":"ADMIN LOGIN";
  let r;
  try { r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+SECURITY_ENV.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":ticket},body:JSON.stringify({from:SECURITY_ENV.SECURITY_EMAIL_FROM,to:[OWNER_EMAIL],subject:"Shahin ICT Care: "+label+" verification",text:label+" verification code: "+code+". Valid for 10 minutes. Do not share. If you did not request this, ignore this message."}),signal:AbortSignal.timeout(15000)}); } catch { throw ownerError("ইমেইল পাঠানো নিশ্চিত হয়নি। একটু পরে নতুন করে চেষ্টা করুন।",502); }
  if(!r.ok) throw ownerError("ইমেইল পাঠানো যায়নি। ইমেইল সার্ভিসের সংযোগ পরীক্ষা করুন।",502);
  ownerSecurity.challenges[tokenKey(ticket)]={purpose,bound,stage:"email",salt,hash:tokenKey(salt+code),tries:0,exp:now+600000}; saveOwnerSecurity();
  return {challenge:ticket,stage:"email",destination:"sh***@gmail.com"};
}
async function ownerVerify(req,body) {
  const id=tokenKey(str(body.challenge,100)), c=ownerSecurity.challenges[id];
  if(!c || c.exp<=Date.now()) throw ownerError("কোডের সময় শেষ। বাতিল চেপে আবার লগইন করুন, নতুন কোড যাবে।",401);
  if(c.bound!==ownerBound(req,c.purpose)) throw ownerError("যে ব্রাউজার বা অ্যাপ থেকে লগইন শুরু করেছেন, সেখানেই কোড দিন।",401);
  if(c.stage==="sending") throw ownerError("মোবাইলে SMS পাঠানো হচ্ছে। একটু পরে আবার চাপুন।",409);
  if(!["email","sms"].includes(c.stage)) throw ownerError("এই যাচাই শেষ হয়ে গেছে। নতুন করে শুরু করুন।",401);
  const code=enDigits(str(body.code,10));
  // আগের উত্তর ফোনে না পৌঁছালে একই ইমেইলের কোড আবার দিলেও দ্বিতীয় ধাপেই থাকে (নতুন SMS যায় না)
  if(c.stage==="sms" && c.emailHash && sameHash(tokenKey(c.salt+code),c.emailHash)) return {stage:"sms",destination:"017****5902"};
  c.tries++; saveOwnerSecurity();
  if(!/^\d{6}$/.test(code) || !sameHash(tokenKey(c.salt+code),c.hash)) {
    if(c.tries>=5) delete ownerSecurity.challenges[id]; saveOwnerSecurity();
    throw ownerError(c.tries>=5?"৫ বার ভুল হয়েছে। নতুন করে শুরু করুন।":"কোড মেলেনি। আবার লিখুন।",400);
  }
  if(c.stage==="email") {
    c.stage="sending"; saveOwnerSecurity();
    const next=String(crypto.randomInt(100000,1000000));
    try { await sendSms(OWNER_PHONE,"Shahin ICT Care "+(c.purpose==="delete"?"DELETE DATA":c.purpose==="activate"?"ENABLE LOGIN SECURITY":"ADMIN LOGIN")+" OTP: "+next+". Valid 5 minutes. Do not share.","Owner security OTP [hidden]","SECURITY"); }
    catch { if(c.tries>=5) delete ownerSecurity.challenges[id]; else c.stage="email"; saveOwnerSecurity(); saveDb(); throw ownerError(c.tries>=5?"SMS পাঠানো যায়নি। নতুন করে শুরু করুন।":"ইমেইলের কোড ঠিক আছে, কিন্তু মোবাইলে SMS পাঠানো যায়নি। একটু পরে আবার চাপুন।",502); }
    saveDb(); c.stage="sms"; c.emailHash=c.hash; c.hash=tokenKey(c.salt+next); c.tries=0; c.exp=Date.now()+300000; saveOwnerSecurity();
    return {stage:"sms",destination:"017****5902"};
  }
  if(c.purpose==="delete") { c.stage="verified"; c.exp=Date.now()+60000; delete c.hash; saveOwnerSecurity(); return {stage:"done"}; }
  delete ownerSecurity.challenges[id];
  if(c.purpose==="activate") ownerSecurity.enabled=true;
  saveOwnerSecurity(); return {stage:"done",login:c.purpose==="login"};
}
function consumeDeleteVerification(req,ticket) {
  const id=tokenKey(str(ticket,100)), c=ownerSecurity.challenges[id];
  if(!c || c.purpose!=="delete" || c.stage!=="verified" || c.exp<=Date.now() || c.bound!==ownerBound(req,"delete")) throw ownerError("তথ্য মুছতে আগে ইমেইল ও মোবাইলের কোড যাচাই করুন।",403);
  delete ownerSecurity.challenges[id]; saveOwnerSecurity();
}

const normEmail = (e) => str(e, 120).toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const validPin = (p) => /^\d{6}$/.test(p);
// যেটা দেওয়া হয় শুধু সেটাই বদলায় (pin / email / password)
function setCreds({ pin, email, password }) {
  const next = { ...(auth || {}) };
  if (password) { next.salt = crypto.randomBytes(16).toString("hex"); next.hash = hashPassword(password, next.salt); }
  if (pin) { next.pinSalt = crypto.randomBytes(16).toString("hex"); next.pinHash = hashPassword(pin, next.pinSalt); }
  if (email) next.email = email;
  auth = next;
  writeJsonAtomic(AUTH_FILE, auth);
  // পাসওয়ার্ড বদলালে আগের সব অ্যাডমিন লগইন বাতিল
  for (const [k, v] of logins) if (v.role === "admin") logins.delete(k);
  saveLogins();
}
function newLogin(res, role, sid) {
  const token = crypto.randomBytes(32).toString("hex");
  logins.set(tokenKey(token), { role, sid, at: Date.now(), exp: Date.now() + SESSION_MS });
  saveLogins();
  setLoginCookie(res, role, token);
}
function getLogin(req, role, res) {
  const m = (req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)sic_${role}=([a-f0-9]+)`));
  if (!m) return null;
  const key = tokenKey(m[1]);
  const s = logins.get(key);
  if (!s || s.exp < Date.now() || s.role !== role) return null;
  // ব্যবহার হলে মেয়াদ আবার পুরো হয় (দিনে একবারের বেশি না)
  if (s.exp - Date.now() < SESSION_MS - 24 * 3600e3) { s.exp = Date.now() + SESSION_MS; loginsDirty = true; if (res && !res.headersSent) setLoginCookie(res, role, m[1]); }
  return { ...s, key };
}
function clearLogin(req, res, role) {
  const s = getLogin(req, role);
  if (s) { logins.delete(s.key); saveLogins(); }
  res.setHeader("Set-Cookie", `sic_${role}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${res.secureCookie ? "; Secure" : ""}`);
}
// অ্যাডমিন কোন কোন ডিভাইসে লগইন আছে: প্রতিটা লগইনের সঙ্গে শেষ ব্যবহার, ব্রাউজার, IP আর ফোনের মডেল রাখা হয়। টোকেন বা পুরো হ্যাশ কখনো পাঠানো হয় না
function noteAdminDevice(req, extra = null) {
  const s = getLogin(req, "admin"), x = s && logins.get(s.key); if (!x) return null;
  const now = Date.now(), ua = str(req.headers["user-agent"], 300), ip = clientIp(req);
  if (extra || x.ua !== ua || x.ip !== ip || now - (x.seen || 0) > 2 * 60e3) { Object.assign(x, { ua, ip, seen: now }, extra || {}); loginsDirty = true; }
  return s.key;
}
async function adminDevices(req, res, action) {
  const mine = getLogin(req, "admin")?.key || "", m = req.method, idOf = (key) => key.slice(0, 16), all = () => [...logins].filter(([, v]) => v.role === "admin" && v.exp > Date.now());
  if (!action && m === "GET") return send(res, 200, { list: all().map(([key, v]) => ({ id: idOf(key), current: key === mine, app: !!v.appAt, model: v.model || "", platform: v.platform || "", ua: v.ua || "", ip: v.ip || "", at: v.at || 0, seen: v.seen || 0 })).sort((a, b) => b.current - a.current || b.seen - a.seen) });
  if (m !== "POST") return send(res, 405, { error: "এই কাজটি করা যাবে না" });
  const b = await readBody(req, 2000);
  if (action === "here") { noteAdminDevice(req, { model: str(b.model, 60), platform: str(b.platform, 40), ...(b.app === true ? { appAt: Date.now() } : {}) }); return send(res, 200, { ok: true }); }
  if (action !== "logout") return send(res, 404, { error: "পাওয়া যায়নি" });
  const id = str(b.id, 20), gone = all().filter(([key]) => (b.others === true ? key !== mine : id.length === 16 && idOf(key) === id));
  if (!gone.length && b.others !== true) return send(res, 404, { error: "এই ডিভাইস আগেই লগআউট হয়েছে" });
  for (const [key] of gone) logins.delete(key);
  saveLogins();
  return send(res, 200, { ok: true, removed: gone.length });
}
function tooManyFails(ip) {
  const f = loginFails.get(ip);
  return f && f.until > Date.now();
}
function noteFail(ip) {
  const f = loginFails.get(ip) || { count: 0, until: 0 };
  f.count++;
  if (f.count >= 5) { f.until = Date.now() + 5 * 60e3; f.count = 0;try{monitorEvent({id:'security:blocked',title:'অতিরিক্ত ভুল লগইনের কারণে সাময়িক ব্লক',category:'security',severity:'warning',count:1},'detected');persistMonitor();}catch{} }
  loginFails.set(ip, f);
}

// ---------- সাহায্যকারী ----------
const uid = (p) => p + "_" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
const str = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// পরীক্ষার নম্বর পরিষ্কার: { sid: [ {"বিষয়|cq": n} | null ×(১ বা ৩) ] } — শুধু এই পরীক্ষার ঘর, ০ থেকে পূর্ণমান, খালি ঘর বাদ
function cleanMarks(ex, raw) {
  const ps = EC.parts(ex), n = EC.attemptsOf(ex), out = {};
  for (const [sid, arr] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    if (!db.students.some((s) => s.id === sid)) continue;
    const list = [];
    for (let a = 0; a < n; a++) {
      const src = Array.isArray(arr) ? arr[a] : null, cell = {};
      // অনুপস্থিত হিসেবে চিহ্নিত — নম্বর থাকে না ("এখনো দেওয়া হয়নি" থেকে আলাদা)
      if (src && typeof src === "object" && src._absent) { list.push({ _absent: true }); continue; }
      if (src && typeof src === "object") for (const p of ps) { const v = EC.num(src[p.key]); if (v !== null) cell[p.key] = Math.max(EC.allowsNegative(ex) ? -1000 : 0, Math.min(p.full, Math.round(v * 100) / 100)); }
      list.push(Object.keys(cell).length ? cell : null);
    }
    if (list.some(Boolean)) out[sid] = list;
  }
  return out;
}
const youtubeId = (u) => (String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/) || [])[1] || "";
// ডকুমেন্ট ফাইল: শুধু নিরাপদ ধরনের ফাইল রাখা হয়
const DOC_TYPES = {
  ".pdf": ["application/pdf", "pdf"], ".jpg": ["image/jpeg", "image"], ".jpeg": ["image/jpeg", "image"], ".png": ["image/png", "image"], ".webp": ["image/webp", "image"], ".gif": ["image/gif", "image"],
  ".mp4": ["video/mp4", "video"], ".webm": ["video/webm", "video"], ".mp3": ["audio/mpeg", "audio"], ".m4a": ["audio/mp4", "audio"],
  ".doc": ["application/msword", "file"], ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "file"],
  ".ppt": ["application/vnd.ms-powerpoint", "file"], ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "file"],
  ".xls": ["application/vnd.ms-excel", "file"], ".xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "file"],
};
const docPath = (d) => path.join(DOCS, `${String(d.id).replace(/[^\w-]/g, "")}${path.extname(d.file.name).toLowerCase()}`);
async function admissionAttachmentAction(req, res, url, sid, fileId) {
  if (!db.students.some(student => student.id === sid)) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
  let items = db.admissionAttachments || [];
  if (req.method === "GET" && !fileId) return send(res, 200, { items: items.filter(item => item.studentId === sid) });
  if (req.method === "GET" && fileId) {
    const item = items.find(item => item.studentId === sid && item.id === fileId);
    if (!item) return send(res, 404, { error: "ফাইল পাওয়া যায়নি" });
    const file = path.join(ADMISSION_FILES, item.id + item.ext);
    if (!fs.existsSync(file)) return send(res, 404, { error: "ফাইল পাওয়া যায়নি" });
    const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline";
    res.writeHead(200, { "Content-Type": item.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": disposition + '; filename="admission-' + item.id + item.ext + '"; filename*=UTF-8\'\'' + encodeURIComponent(item.name) });
    return fs.createReadStream(file).pipe(res);
  }
  if (req.method !== "POST" || fileId) return send(res, 405, { error: "এই কাজটি করা যাবে না" });
  const name = str(url.searchParams.get("name"), 180).replace(/[\r\n]/g, " ");
  const ext = path.extname(name).toLowerCase();
  const types = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
  if (!types[ext]) return send(res, 400, { error: "PDF, JPG, PNG বা WEBP ফাইল দিন" });
  let data;
  try { data = await readRaw(req, 10 * 1024 * 1024); } catch { return send(res, 413, { error: "প্রতি ফাইল সর্বোচ্চ ১০ MB দিন" }); }
  const valid = ext === ".pdf" ? data.subarray(0, 5).toString() === "%PDF-" : ext === ".png" ? data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : ext === ".webp" ? data.subarray(0,4).toString() === "RIFF" && data.subarray(8,12).toString() === "WEBP" : data[0] === 255 && data[1] === 216 && data[2] === 255;
  if (!valid) return send(res, 400, { error: "ফাইলের ধরন ঠিক নেই। আসল PDF বা ছবি দিন।" });
  items = db.admissionAttachments || [];
  const item = { id: uid("adf"), studentId: sid, name, ext, type: types[ext], size: data.length, createdAt: new Date().toISOString() };
  const file = path.join(ADMISSION_FILES, item.id + ext);
  try {
    fs.writeFileSync(file, data);
    db.admissionAttachments = [...items, item]; saveDb();
  } catch (error) {
    db.admissionAttachments = items;
    try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch {}
    return send(res, 500, { error: "ফাইল সংরক্ষণ হয়নি। আবার চেষ্টা করুন।" });
  }
  return send(res, 200, { ok: true, item });
}

// একজন ছাত্রের সব ভর্তি-সংযুক্তি (রেকর্ড + ফাইল) মোছে। saveDb কলকারীর কাজ।
function dropAdmissionFiles(studentId) {
  const all = db.admissionAttachments || [];
  const mine = all.filter((item) => item.studentId === studentId);
  if (!mine.length) return 0;
  for (const item of mine) { try { fs.unlinkSync(path.join(ADMISSION_FILES, item.id + item.ext)); } catch {} }
  db.admissionAttachments = all.filter((item) => item.studentId !== studentId);
  return mine.length;
}

// শিক্ষার্থীকে আজ থেকে বন্ধ ধরে সাময়িক হিসাব; সাথে সাথে আসল রেকর্ড ফিরিয়ে রাখা হয়
function pausePreview(i) {
  const real = db.students[i], before = feeSummary(real).balance;
  if (real.status === "inactive") return { before, after: before };
  const trial = { ...real, status: "inactive", pauses: [...(real.pauses || []).filter((p) => !p.startPending), { from: today(), to: "" }] };
  db.students[i] = trial;
  try { return { before, after: feeSummary(trial).balance }; }
  finally { db.students[i] = real; }
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); return; } chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
function sendDoc(req, res, d, url) {
  const f = d && d.file ? docPath(d) : "";
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const [type, kind] = DOC_TYPES[path.extname(d.file.name).toLowerCase()] || ["application/octet-stream", "file"];
  const inline = ["pdf", "image", "video", "audio"].includes(kind) && url.searchParams.get("download") !== "1";
  res.writeHead(200, {
    "Content-Type": type, "Content-Length": fs.statSync(f).size, "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.file.name)}`,
  });
  fs.createReadStream(f).pipe(res);
}
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD (local)
// Cloudflare Tunnel (বা অন্য প্রক্সি) দিয়ে এলে আসল ভিজিটরের IP আর https কিনা হেডারে আসে।
// সার্ভার শুধু 127.0.0.1-এ শোনে, তাই এই হেডার বাইরের কেউ সরাসরি পাঠাতে পারে না — শুধু টানেল / প্রক্সি।
const clientIp = (req) => str(req.headers["cf-connecting-ip"], 60) || str(String(req.headers["x-forwarded-for"] || "").split(",")[0], 60) || req.socket.remoteAddress;
const isHttps = (req) => String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https" || /"scheme":\s*"https"/.test(String(req.headers["cf-visitor"] || ""));
const phoneOf = (v) => str(v, 20).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/\D/g, "").replace(/^88/, "");

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
function readBody(req, limit = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); }
      catch { reject(new Error("bad json")); }
    });
    req.on("error", reject);
  });
}

// আইডি সেশন অনুযায়ী: HSC-27 → 270001, 270002 … ; HSC-28 → 280001 …
const sessionYY = (session) => (String(session || "").match(/(\d{2})\s*$/) || [, String(new Date().getFullYear()).slice(2)])[1];
function nextStudentId(session) {
  const yy = sessionYY(session);
  const max = db.students
    .filter((s) => new RegExp(`^${yy}\\d{4,}$`).test(s.id))
    .reduce((m, s) => Math.max(m, parseInt(s.id.slice(2), 10) || 0), 0);
  return yy + String(max + 1).padStart(4, "0");
}
const newPin = () => String(crypto.randomInt(1000, 10000));
function nextAppNo() {
  const prefix = "AP" + String(new Date().getFullYear()).slice(2);
  const max = db.applications
    .filter((a) => (a.appNo || "").startsWith(prefix))
    .reduce((m, a) => Math.max(m, parseInt(a.appNo.slice(prefix.length), 10) || 0), 0);
  return prefix + String(max + 1).padStart(4, "0");
}
// ---------- অনলাইন পেমেন্ট ----------
// গেটওয়ে (SSLCommerz — বিকাশ, নগদ, রকেট, কার্ড, ইন্টারনেট ব্যাংকিং এক জায়গায়): Store ID/পাসওয়ার্ড data/payment.json-এ, ওয়েবসাইটে কখনো যায় না
// হাতে পাঠানো (সেন্ড মানি / ব্যাংকে জমা): নম্বর ও অ্যাকাউন্ট সেটিংসে (payBkash …), শিক্ষার্থী TrxID দেয়, অ্যাডমিন মিলিয়ে নিশ্চিত করে
const PAY_FILE = path.join(DATA, "payment.json");
let payCfg = readJson(PAY_FILE, null) || { sslStoreId: "", sslStorePass: "", sslSandbox: true, sslEnabled: false };
const PAY_METHODS = { bkash: "বিকাশ", nagad: "নগদ", rocket: "রকেট", upay: "উপায়", bank: "ব্যাংক", gateway: "অনলাইন গেটওয়ে" };
const gatewayOn = () => !!(payCfg.sslEnabled && payCfg.sslStoreId && payCfg.sslStorePass);
const sslBase = () => (payCfg.sslSandbox ? "https://sandbox.sslcommerz.com" : "https://securepay.sslcommerz.com");
const siteBase = (req) => `${String(req.headers["x-forwarded-proto"] || "http").split(",")[0]}://${req.headers.host}`;
// গেটওয়ে থেকে ফেরা পেমেন্ট যাচাই: SSLCommerz-এর validation API-তে val_id মিলিয়ে, টাকা ও tran_id ঠিক থাকলে "পরিশোধিত"
async function sslConfirm(f) {
  const a = db.onlineApps.find((x) => x.pay && x.pay.tranId && x.pay.tranId === str(f.tran_id, 80));
  if (!a || !f.val_id) return a;
  if (a.pay.status === "paid") return a;
  try {
    const q = new URLSearchParams({ val_id: str(f.val_id, 100), store_id: payCfg.sslStoreId, store_passwd: payCfg.sslStorePass, format: "json" });
    const v = await (await fetch(`${sslBase()}/validator/api/validationserverAPI.php?${q}`)).json();
    const ok = ["VALID", "VALIDATED"].includes(v.status) && v.tran_id === a.pay.tranId && v.currency_type === "BDT" && Number(v.currency_amount) >= Number(a.pay.amount);
    if (ok) {
      a.pay = { ...a.pay, status: "paid", channel: str(v.card_type, 60), bankTranId: str(v.bank_tran_id, 80), valId: str(v.val_id, 100), paidAt: new Date().toISOString() };
      const had = a.studentId, st = admitOnline(a);
      if (st && !had && autoSmsOn("admission")) await smsStudentLogin(st,true);
      saveDb();
    }
  } catch (e) { console.error("SSLCommerz যাচাই হয়নি:", e.message); }
  return a;
}
// অনলাইন মডিউলে ভর্তি নিশ্চিত হলে (অফিস "ভর্তি সম্পন্ন" করলে বা গেটওয়েতে টাকা দিলে): শিক্ষার্থী আইডি + PIN, মডিউলে ভর্তি, টাকা পেলে তার হিসাব
// শিক্ষার্থী প্যানেলে নোটিশ, পরীক্ষা, ফলাফল আর মডিউলের রেকর্ড ক্লাস দেখে; ক্লাস ব্যাচ নেই (batchId ফাঁকা), সেশন = এইচএসসি ব্যাচ
function admitOnline(a) {
  if (a.studentId && db.students.some((s) => s.id === a.studentId)) return db.students.find((s) => s.id === a.studentId);
  const v = validateEnrollment({ courseId: a.courseId, chapters: a.chapters }, a.hscBatch); // অধ্যায়ভিত্তিক হলে আবেদনের অধ্যায়গুলোই
  if (v.error) return null;
  const s = { id: nextStudentId(a.hscBatch), serial: nextSerial(), status: "active", note: "", mode: "online", name: a.nameEn, nameEn: a.nameEn, gender: "",
    phone: a.phone, guardianPhone: a.guardianPhone, college: a.college, group: a.group, session: a.hscBatch, batchId: "", admissionDate: today(),
    appNo: a.appNo, pin: newPin(), photo: false, createdAt: new Date().toISOString() };
  db.students.push(s);
  const enr = createEnrollment(s.id, v, today(), "");
  if (a.pay && a.pay.status === "paid") createPayment(s.id, enr.id, { amount: a.pay.amount, method: { bkash: "বিকাশ", nagad: "নগদ", rocket: "রকেট", upay: "উপায়", bank: "ব্যাংক", gateway: "অনলাইন গেটওয়ে" }[a.pay.method] || "অনলাইন" }, `অনলাইন ভর্তি — ${a.appNo}${a.pay.trxId ? " · TrxID " + a.pay.trxId : a.pay.bankTranId ? " · " + a.pay.bankTranId : ""}`);
  Object.assign(a, { studentId: s.id, status: "approved", updatedAt: new Date().toISOString() });
  return s;
}
const payView = (a) => (a.pay ? { status: a.pay.status, method: a.pay.method, amount: a.pay.amount } : { status: "unpaid" });
// ⭐ ওয়েবসাইটের "শিক্ষার্থীদের মতামত": মন্তব্য আছে আর অ্যাডমিন লুকায়নি এমন রেটিং
const publicReviewHits = new Map();
function publicReviews() {
  return db.ratings.filter((r) => !r.hidden && str(r.comment, 300)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 60).map((r) => {
    if (r.publicSubmission) return {
      id: r.id, name: r.name, course: [r.affiliation === "alumni" ? "সাবেক শিক্ষার্থী" : "বর্তমান শিক্ষার্থী", r.batch].filter(Boolean).join(" · "),
      stars: r.stars, text: r.comment, at: r.at,
    };
    const s = db.students.find((x) => x.id === r.studentId) || {};
    const course = db.enrollments.filter((e) => e.studentId === s.id).map((e) => (db.courses.find((c) => c.id === e.courseId) || {}).name).filter(Boolean)[0] || "";
    return { id: r.id, name: s.nameEn || s.name || "শিক্ষার্থী", course: [course, s.session].filter(Boolean).join(" · "), stars: r.stars, text: r.comment, at: r.at };
  });
}
// অনলাইন মডিউলে ভর্তির আবেদন নম্বর: OA + সাল + ক্রমিক (যেমন OA260001)
// এইচএসসি ব্যাচ: চলতি সাল থেকে ৫টা (২০২৬ → HSC-26 … HSC-30)
const hscBatches = () => { const y = new Date().getFullYear() % 100; return [0, 1, 2, 3, 4].map((i) => `HSC-${String(y + i).padStart(2, "0")}`); };
const ONLINE_GROUPS = ["বিজ্ঞান", "ব্যবসায় শিক্ষা", "মানবিক"];
function nextOnlineAppNo() {
  const prefix = "OA" + String(new Date().getFullYear()).slice(2);
  const max = db.onlineApps.filter((a) => (a.appNo || "").startsWith(prefix)).reduce((m, a) => Math.max(m, parseInt(a.appNo.slice(prefix.length), 10) || 0), 0);
  return prefix + String(max + 1).padStart(4, "0");
}
// ভর্তি ফর্মের ক্রমিক নম্বর (SL NO.) — ১০০০০১ থেকে
// ফর্মের সিরিয়াল: 1001, 1002 …
const nextSerial = () => db.students.reduce((m, s) => Math.max(m, s.serial || 0), 1000) + 1;
function nextReceiptNo() {
  return db.payments.reduce((m, p) => Math.max(m, p.receiptNo || 0), 1000) + 1;
}
const activeSessions = () => db.sessions.filter((s) => s.active !== false).map((s) => s.name);

// ---------- ছবি ----------
// Uncompressed ZIP keeps original image bytes; archive parts are capped at 16 MB.
function photoBackupZip(files) {
  const local = [], central = []; let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name), data = file.data;
    let crc = 0xffffffff;
    for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
    crc = (crc ^ 0xffffffff) >>> 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x21, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
    local.push(h, name, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x21, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, name); offset += h.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

const photoFile = (kind, id) => path.join(PHOTOS, `${kind}-${String(id).replace(/[^\w-]/g, "")}.jpg`);
function savePhoto(dataUrl, kind, id) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return false;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length < 100 || buf.length > 400 * 1024) return false;
  fs.writeFileSync(photoFile(kind, id), buf);
  return true;
}
// opts.fallback: এই ধরনের ছবি না থাকলে অন্য ধরনেরটা (পুরোনো ছবির মূল কপি নেই — ক্রপ করা ছবিই দেখায়); opts.download: ফাইলের নামসহ নামানোর জন্য
function sendPhoto(res, kind, id, opts = {}) {
  let f = photoFile(kind, id);
  if (!fs.existsSync(f) && opts.fallback) f = photoFile(opts.fallback, id);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store", ...(opts.download ? { "Content-Disposition": `attachment; filename="${String(opts.download).replace(/[^\w.-]/g, "_")}"` } : {}) });
  fs.createReadStream(f).pipe(res);
}
// মূল ছবি (ক্রপের আগের বড় কপি): শুধু JPEG, ১.৫ MB পর্যন্ত; ঠিক না থাকলে null
function originalBytes(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  const buf = m && Buffer.from(m[1], "base64");
  return buf && buf.length >= 100 && buf.length <= 1536 * 1024 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255 ? buf : null;
}
const removePhoto = (kind, id) => { try { fs.unlinkSync(photoFile(kind, id)); } catch {} };
// হিরোর মেন্টরের ছবি — data/photos/mentor.<ext>; না থাকলে ওয়েবসাইট public/images/teachers/shahin-hero.webp দেখায়
const mentorFile = () => { const m = db.settings.mentorPhoto; return m ? path.join(PHOTOS, `mentor${m.ext}`) : ""; };
const mentorUrl = () => (db.settings.mentorPhoto ? `/api/mentor-photo?v=${db.settings.mentorPhoto.v}` : "");

// ---------- ফি ----------
// মডিউলের ফি: মাসিক → মাসের ফি; এককালীন → পুরো ফি; অধ্যায়ভিত্তিক → বাছাই করা অধ্যায়গুলোর যোগফল
function moduleFee(course, chapters, session = "") {
  if (!course) return 0;
  if (course.feeType === "chapter") return (course.chapters || []).filter((c) => chapters.includes(c.id)).reduce((t, c) => t + num(c.fee), 0);
  return num(["once", "monthly"].includes(course.feeType) ? (course.sessionFees?.[session] ?? course.fee) : course.fee);
}
const monthsBetween = (from, to) => {
  const a = new Date((from || today()) + "T00:00:00"), b = new Date((to || today()) + "T00:00:00");
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1);
};
// ---------- প্রথম মাসের আংশিক ফি (রেগুলার/মাসিক ব্যাচ) ----------
// ব্যাচের দিন ("শনি, সোম, বুধ") → সপ্তাহের দিন নম্বর (রবি=0 … শনি=6)
const WEEKDAYS = [[0, /রবি|sun/i], [1, /সোম|mon/i], [2, /মঙ্গল|tue/i], [3, /বুধ|wed/i], [4, /বৃহস্পতি|thu/i], [5, /শুক্র|fri/i], [6, /শনি|sat/i]];
const classWeekdays = (days) => WEEKDAYS.filter(([, re]) => re.test(String(days || ""))).map(([d]) => d);
// বন্ধের নোটিশ শিক্ষার্থী এখন দেখবে কি না: তারিখ এলে, আর সময় দেওয়া থাকলে সেই সময় হলে
const closureNoticeLive = (c) => !c.noticeFrom || c.noticeFrom < today() || (c.noticeFrom === today() && (!c.noticeTime || c.noticeTime <= nowLocal().slice(11)));
function studentBatchClosures(student){
  const batch=db.batches.find(b=>b.id===student.batchId),weekdays=classWeekdays(batch?.days);
  if(!weekdays.length)return [];
  return db.closures.filter(c=>(c.batchIds||[]).includes(student.batchId)&&closureNoticeLive(c)).flatMap(c=>{
    const dates=[];const end=new Date(c.to+"T12:00:00"),day=new Date(c.from+"T12:00:00");
    if(!Number.isFinite(+end)||!Number.isFinite(+day))return [];
    for(;day<=end;day.setDate(day.getDate()+1))if(weekdays.includes(day.getDay()))dates.push(day.toLocaleDateString("en-CA"));
    return dates.length?[{from:dates[0],to:dates[dates.length-1],dates,reason:c.reason}]:[];
  }).sort((a,b)=>a.from.localeCompare(b.from));
}
// ভর্তির মাসে ব্যাচের মোট ক্লাস কয়টা, আর শুরুর তারিখ থেকে মাস শেষ পর্যন্ত কয়টা পাবে
function firstMonthClasses(days, startDate) {
  const wd = classWeekdays(days);
  const start = new Date((startDate || today()) + "T00:00:00");
  if (!wd.length || isNaN(start)) return null;
  const y = start.getFullYear(), m = start.getMonth(), last = new Date(y, m + 1, 0).getDate();
  let total = 0, left = 0;
  for (let d = 1; d <= last; d++) {
    if (!wd.includes(new Date(y, m, d).getDay())) continue;
    total++;
    if (d >= start.getDate()) left++;
  }
  // ১–৬ তারিখের মধ্যে শুরু হলে পুরো মাসের ফি (firstGrace)
  return total ? { firstClasses: left, firstTotal: total, firstGrace: start.getDate() <= FULL_FEE_UNTIL_DAY } : null;
}
const FULL_FEE_UNTIL_DAY = 6;
// ---------- মাসের ফি (common.js-এর U.monthFee-এর সাথে একই নিয়ম) ----------
// পুরো মাস ক্লাস পেলে পুরো ফি। কম পেলে (৬ তারিখের পরে ভর্তি, বা "টাকা কমবে" এমন ব্যাচ বন্ধ):
// পাওয়া ক্লাস × ক্লাস প্রতি টাকা (৮৩ = ১০০০ ÷ ১২; মাসে ১২-র বেশি ক্লাস হলে ১০০০ ÷ মোট ক্লাস),
// ৫০ টাকার রাউন্ড ফিগারে (৪৯৩ → ৫০০), তবে মাসিক ফি-র বেশি না।
const STD_CLASSES = 12;
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
function monthFee(net, wd, y, m, fromDay, closed, throughDay = Infinity) {
  const last = new Date(y, m + 1, 0).getDate();
  let total = 0, got = 0, shut = 0;
  for (let d = 1; d <= last; d++) {
    if (!wd.includes(new Date(y, m, d).getDay())) continue;
    total++;
    if (d < fromDay || d > throughDay) continue;
    if (closed.has(`${y}-${pad2(m + 1)}-${pad2(d)}`)) shut++; else got++;
  }
  if (!total || got >= total) return { fee: net, total, got, shut };
  const perClass = Math.min(Math.floor(net / STD_CLASSES), net / total);
  return { fee: Math.min(net, Math.round((perClass * got) / 50) * 50), total, got, shut };
}
// এই ব্যাচের যে বন্ধগুলোতে "টাকা কমবে" — তার সব তারিখ ও কারণ।
// অল্প দিনের বন্ধে (MIN_CLOSURE_DAYS-এর কম) টাকা কমে না।
const MIN_CLOSURE_DAYS = 7;
const closureDays = (c) => Math.round((new Date(c.to + "T00:00:00") - new Date(c.from + "T00:00:00")) / 864e5) + 1;
function feeClosures(batchId) {
  const dates = new Set(), list = [];
  for (const c of db.closures) {
    if (!c.reduceFee || !(c.batchIds || []).includes(batchId) || !c.from || !c.to || closureDays(c) < MIN_CLOSURE_DAYS) continue;
    list.push(c);
    const end = new Date(c.to + "T00:00:00");
    for (let d = new Date(c.from + "T00:00:00"), n = 0; d <= end && n < 400; d.setDate(d.getDate() + 1), n++) dates.add(ymd(d));
  }
  return { dates, list };
}

// বন্ধের মাসে হাজিরা অনুযায়ী ফি; পরের মাস থেকে আবার চালুর আগের মাস পর্যন্ত ফি নেই।
// সামনের তারিখে বন্ধ / চালু: তারিখ এলে তবেই অবস্থা বদলায় (startPending / endPending — পুরনো রেকর্ডে নেই, মানে আগেই কার্যকর)
function syncPauses() {
  const t = today(); let changed = false;
  for (const s of db.students) for (const p of s.pauses || []) {
    if (p.startPending && p.from <= t) { delete p.startPending; if (!p.to || p.to > t) s.status = "inactive"; changed = true; }
    if (p.endPending && p.to && p.to <= t) { delete p.endPending; s.status = "active"; changed = true; }
  }
  if (changed) saveDb();
}
// একক হাজিরায় নিষ্ক্রিয় শিক্ষার্থীকে "উপস্থিত" দিলে হাজিরার দিন থেকে আবার সক্রিয় (খোলা বন্ধটা ঐ দিনে শেষ হয়)
function resumeForAttendance(s, date) {
  if (!s || s.status !== "inactive") return false;
  s.pauses ||= [];
  const open = s.pauses.find((x) => !x.to) || s.pauses.find((x) => x.endPending);
  let d = date > today() ? today() : date;
  if (open) {
    if (d < open.from) d = open.from;
    open.to = d;
    delete open.endPending;
    delete open.startPending;
  }
  s.status = "active";
  s.updatedAt = new Date().toISOString();
  return true;
}
function pausedMonths(s) {
  const out = new Set(), mk = (d) => d.slice(0, 7), next = (k) => { const [y, m] = k.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad2(m + 1)}`; };
  for (const p of (s && s.pauses) || []) {
    if (!p.from || p.startPending) continue;
    const stop = p.to ? mk(p.to) : next(mk(today())); // খোলা থাকলে চলতি মাসসহ
    const start = mk(p.from);
    for (let k = next(start), n = 0; k < stop && n < 240; k = next(k), n++) out.add(k);
  }
  return out;
}
// একটি ভর্তির (enrollment) মোট দেনা — মাসিক কোর্সে মাস ধরে ধরে
function cleanMonthlyFees(rows) {
  if (rows == null) return [];
  if (!Array.isArray(rows) || rows.length > 60) throw new Error("মাসভিত্তিক ফি সর্বোচ্চ ৬০টি সারি দিন");
  const valid = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  const out = rows.map(r => {
    if (!r || !valid(r.from) || (r.to && (!valid(r.to) || r.from > r.to)) || !Number.isFinite(Number(r.fee)) || r.fee === "" || Number(r.fee) < 0) throw new Error("মাসভিত্তিক ফির শুরুর মাস, শেষের মাস ও টাকা সঠিকভাবে দিন");
    return { from: r.from, to: r.to || "", fee: Number(r.fee) };
  }).sort((a,b) => a.from.localeCompare(b.from));
  for (let i=1;i<out.length;i++) if (out[i].from <= (out[i-1].to || "9999-12")) throw new Error("একই মাস একাধিক ফি তালিকায় রাখা যাবে না");
  return out;
}
function monthlyFeeFor(course, enrollment, month) {
  const sessionFee = course.sessionFees?.[db.students.find(s => s.id === enrollment.studentId)?.session];
  const rule = enrollment.feeLocked ? null : sessionFee != null ? { fee: sessionFee } : (course.monthlyFees || []).find(r => r.from <= month && (!r.to || r.to >= month)); // feeLocked = এই শিক্ষার্থীর নির্ধারিত ফি: ভর্তির তারিখ থেকে সব মাসে এটাই
  const base = num(rule ? rule.fee : enrollment.fee), pct = Math.min(100, Math.max(0, num(enrollment.discountPct)));
  return Math.max(0, base - (pct > 0 ? Math.round(base * pct / 100) : num(enrollment.discount)));
}
// The stopping month's fee is based on unique saved present days, not elapsed classes.
function stoppedMonthFee(monthlyRate, presentDates, stopDate, totalClasses) {
  const dates = [...new Set(presentDates)].filter(date => date.slice(0, 7) === stopDate.slice(0, 7) && date <= stopDate).sort();
  const stopDay = Number(stopDate.slice(8)), got = dates.length;
  let pauseRule, fee;
  if (stopDay > 25 && dates.some(date => Number(date.slice(8)) > 22)) { pauseRule = "full"; fee = monthlyRate; }
  else if (stopDay >= 20 && dates.some(date => Number(date.slice(8)) >= 13)) { pauseRule = "half"; fee = Math.round(monthlyRate / 2); }
  else if (got <= 3) { pauseRule = "free"; fee = 0; }
  else { pauseRule = "attendance"; fee = Math.min(monthlyRate, Math.round(monthlyRate * got / (totalClasses || STD_CLASSES))); }
  return { fee, got, total: totalClasses || STD_CLASSES, shut: 0, monthlyRate, pauseRule, stopDate, paused: false, late: false, reasons: ["পড়া বন্ধ"] };
}
function activeMonthFee(monthlyRate, presentDates, cutoff) {
  const dates = [...new Set(presentDates.filter(date => date.slice(0, 7) === cutoff.slice(0, 7) && date <= cutoff))];
  const got = dates.length;
  const spansHalves = dates.some(date => Number(date.slice(8)) <= 15) && dates.some(date => Number(date.slice(8)) >= 16);
  const total = STD_CLASSES;
  const attendanceRule = got === 0 ? "free" : got <= 3 ? "classes" : got === 4 && !spansHalves ? "half" : "full";
  const fee = attendanceRule === "free" ? 0 : attendanceRule === "classes" ? Math.min(monthlyRate, Math.round((monthlyRate * got / total) / 50) * 50) : attendanceRule === "half" ? Math.round(monthlyRate / 2) : monthlyRate;
  return { fee, got, total, monthlyRate, attendanceRule, shut: 0, late: false, paused: false, reasons: ["উপস্থিতি অনুযায়ী ফি"] };
}
const ADMISSION_ATTENDANCE_FROM = "2026-12"; // এই মাস থেকে ভর্তির মাসেও উপস্থিতি অনুযায়ী ফি
// এই মাস থেকে "টাকা কমবে" এমন ব্যাচ বন্ধে খোলা ক্লাসের ফি-ই সর্বোচ্চ — চলতি মাসেও, মাস শেষের হিসাবেও (আগের মাসের হিসাব বদলায় না)
const CLOSURE_CAP_FROM = "2027-01";
// বন্ধের দিনেও উপস্থিতি থাকলে সেদিন ক্লাস হয়েছে ধরা হয়। বন্ধে কোনো ক্লাস বাদ না গেলে null
function closureCap(rate, wd, month, closed, presentDates) {
  if (month < CLOSURE_CAP_FROM || !wd.length || !closed.size) return null;
  const shutDates = new Set([...closed].filter((d) => !presentDates.includes(d)));
  const [y, m] = month.split("-").map(Number), r = monthFee(rate, wd, y, m - 1, 1, shutDates);
  return r.shut && r.fee < rate ? { fee: r.fee, openClasses: r.got, classTotal: r.total, shutClasses: r.shut } : null;
}
// শিক্ষার্থী → উপস্থিত থাকার তারিখগুলো। সবার ফি একসাথে হিসাবের সময় একবার বানিয়ে context.present-এ দেওয়া হয়, নইলে প্রতিজনের প্রতি মাসে পুরো হাজিরা ঘাঁটতে হয়
function presentIndex() {
  const out = new Map();
  for (const [key, marks] of Object.entries(db.attendance || {})) for (const sid in marks) if (marks[sid] === "P") { const l = out.get(sid); if (l) l.push(key.slice(0, 10)); else out.set(sid, [key.slice(0, 10)]); }
  return out;
}
const dayNames = new Map(); // "2027-01-06" → "৬ জানুয়ারি" (তারিখ বাংলায় লেখা ধীর কাজ, তাই একবারই)
const dayBn = (d) => { let t = dayNames.get(d); if (t === undefined) dayNames.set(d, t = new Date(d + "T00:00:00").toLocaleDateString("bn-BD", { day: "numeric", month: "long" })); return t; };
function enrollmentDue(e, context = {}) {
  const c = context.course || db.courses.find((x) => x.id === e.courseId) || {};
  const net = Math.max(0, num(e.fee) - num(e.discount));
  if (c.feeType !== "monthly") return { due: net, months: 0, monthly: false, net };
  const end = e.status === "ended" && e.endDate ? e.endDate : today();
  const months = monthsBetween(e.startDate, end);
  const s = context.student || db.students.find((x) => x.id === e.studentId);
  const b = context.batch || (s && db.batches.find((x) => x.id === s.batchId));
  const wd = classWeekdays(b && b.days);
  const fc = b ? feeClosures(b.id) : { dates: new Set(), list: [] };
  const start = new Date((e.startDate || today()) + "T00:00:00");
  let due = 0, firstNet = net, firstClasses, firstTotal;
  const adjust = [], breakdown = []; // প্রতিটি মাসের স্পষ্ট হিসাব, এবং কমানো ফি
  const pz = pausedMonths(s);
  let mine; // এই শিক্ষার্থীর উপস্থিতির তারিখ (দরকার হলে তবেই)
  const presentDays = () => (mine ||= context.present ? context.present.get(s.id) || [] : Object.entries(db.attendance || {}).filter(([, marks]) => marks[s.id] === "P").map(([key]) => key.slice(0, 10)));
  const pauseDates = (s?.pauses || []).filter(p => p.from && !p.startPending && !(p.to && !p.endPending && p.to <= today() && p.to.slice(0, 7) === p.from.slice(0, 7))).map(p => p.from).sort();
  for (let i = 0; i < months; i++) {
    const md = new Date(start.getFullYear(), start.getMonth() + i, 1), Y = md.getFullYear(), M = md.getMonth();
    const month = `${Y}-${pad2(M + 1)}`;
    const pause = pauseDates.find(date => date.startsWith(month + "-"));
    if (pz.has(month) && !pause) { const row = { month, fee: 0, got: 0, total: 0, shut: 0, late: false, paused: true, reasons: ["পড়া বন্ধ"] }; adjust.push(row); breakdown.push(row); if (i === 0) firstNet = 0; continue; }
    if (pause) {
      const presentDates = presentDays().filter((date) => date.startsWith(month + "-") && date >= e.startDate && date <= pause);
      const monthlyRate = monthlyFeeFor(c, e, month);
      const total = wd.length ? monthFee(monthlyRate, wd, Y, M, 1, new Set()).total : STD_CLASSES;
      const row = { month, ...stoppedMonthFee(monthlyRate, presentDates, pause, total) };
      const cap = closureCap(monthlyRate, wd, month, fc.dates, presentDates);
      if (cap && cap.fee < row.fee) Object.assign(row, cap, { pauseRule: "closure" });
      due += row.fee; breakdown.push(row); adjust.push(row);
      if (i === 0) { firstNet = row.fee; firstClasses = row.got; firstTotal = row.total; }
      continue;
    }
    if (i > 0 && month >= "2026-11" && s && (s.status !== "inactive" || pauseDates.some(date => date.slice(0, 7) > month)) && b && wd.length) {
      const monthEnd = ymd(new Date(Y, M + 1, 0));
      const cutoff = [monthEnd, end, today()].sort()[0];
      const dates = presentDays().filter((date) => date.slice(0, 7) === month && date >= e.startDate && date <= cutoff);
      const monthlyRate = monthlyFeeFor(c, e, month);
      const settled = activeMonthFee(monthlyRate, dates, monthEnd);
      const cap = closureCap(monthlyRate, wd, month, fc.dates, dates);
      const capped = cap && { ...cap, attendanceRule: cap.fee ? "closure" : "free" };
      if (cap && cap.fee < settled.fee) Object.assign(settled, capped);
      const currentMonth = month === today().slice(0, 7);
      // পুরো মাস ব্যাচ বন্ধ ("টাকা কমবে") আর একদিনও উপস্থিতি নেই → চলতি মাসেই ফি নেই (মাস শেষ হওয়ার অপেক্ষা নয়)
      const shutAll = !dates.length && Array.from({ length: Number(monthEnd.slice(8)) }, (_, k) => `${month}-${pad2(k + 1)}`).every((d) => fc.dates.has(d));
      const row = { month, ...settled, ...(currentMonth ? { ...(shutAll ? {} : capped || { fee: monthlyRate, attendanceRule: "full" }), currentMonth: true, settlementFee: settled.fee, settlementRule: settled.attendanceRule } : {}) };
      due += row.fee; breakdown.push(row); adjust.push(row);
      if (i === 0) { firstNet = row.fee; firstClasses = row.got; firstTotal = row.total; }
      continue;
    }
    // ভর্তির মাস: ১–৬ তারিখে শুরু হলে পুরো মাস ধরা হয়, পরে হলে শুরুর দিন থেকে (পুরনো ভর্তিতে পুরো মাস)
    const fromDay = i === 0 && start.getDate() > FULL_FEE_UNTIL_DAY ? start.getDate() : 1;
    const monthNet = monthlyFeeFor(c, e, `${Y}-${pad2(M + 1)}`);
    const r = wd.length ? monthFee(monthNet, wd, Y, M, fromDay, fc.dates, pause ? Number(pause.slice(8)) : Infinity) : { fee: monthNet };
    // ভর্তির মাস শেষ হলে (ডিসেম্বর ২০২৬ থেকে) উপস্থিতির হিসাবও দেখা হয়; ভর্তির তারিখের হিসাব আর উপস্থিতির হিসাবের মধ্যে যেটা কম সেটাই ফি
    if (i === 0 && month >= ADMISSION_ATTENDANCE_FROM && month < today().slice(0, 7) && s && (s.status !== "inactive" || pauseDates.some(date => date.slice(0, 7) > month)) && b && wd.length) {
      const monthEnd = ymd(new Date(Y, M + 1, 0)), cutoff = end < monthEnd ? end : monthEnd;
      const dates = presentDays().filter((date) => date.slice(0, 7) === month && date >= e.startDate && date <= cutoff);
      const settled = activeMonthFee(monthNet, dates, monthEnd);
      if (settled.fee < r.fee) {
        const row = { month, ...settled };
        due += row.fee; breakdown.push(row); adjust.push(row);
        firstNet = row.fee; firstClasses = row.got; firstTotal = row.total;
        continue;
      }
    }
    due += r.fee;
    breakdown.push({ month: `${Y}-${pad2(M + 1)}`, monthlyRate: monthNet, fee: r.fee, got: r.got, total: r.total, shut: r.shut, late: fromDay > 1, fromDay, paused: false });
    if (i === 0) { firstNet = r.fee; firstClasses = r.got; firstTotal = r.total; }
    if (r.fee < net || monthNet !== net) {
      const mk = `${Y}-${pad2(M + 1)}`;
      const reasons = fc.list.filter((x) => x.from.slice(0, 7) <= mk && x.to.slice(0, 7) >= mk).map((x) => x.reason || "ব্যাচ বন্ধ");
      if (pause) reasons.push("পড়া বন্ধ");
      adjust.push({ month: mk, fee: r.fee, got: r.got, total: r.total, shut: r.shut, late: fromDay > 1, monthlyRate: monthNet, scheduled: monthNet !== net, reasons: [...new Set(reasons)] });
    }
  }
  for (const row of breakdown) {
    const override = e.monthFeeOverrides?.[row.month];
    if (!override || !Number.isSafeInteger(override.fee) || override.fee < 0) continue;
    const originalFee = row.fee;
    due += override.fee - originalFee;
    Object.assign(row, { fee:override.fee, originalFee, manualFee:true, manualReason:override.reason });
    const existing = adjust.findIndex(a => a.month === row.month);
    if (existing >= 0) adjust[existing] = {...row}; else adjust.push({...row});
    if (row.month === breakdown[0]?.month) firstNet = row.fee;
  }
  // পড়া বন্ধের তথ্য: বন্ধের সময় যে মাসে পড়ে, সেই মাসের সারিতে লেখা থাকে (ফি-র হিসাব বদলায় না)
  const stopNoteOf = (row) => {
    const [y, m] = row.month.split("-").map(Number), first = row.month + "-01", last = row.month + "-" + String(new Date(y, m, 0).getDate()).padStart(2, "0");
    // ব্যাচ বন্ধ (পরীক্ষা, ছুটি ইত্যাদি)
    const shut = ((b && db.closures) || []).filter((c) => (c.batchIds || []).includes(b.id) && c.from && c.to && c.from <= last && c.to >= first).sort((x, z) => x.from.localeCompare(z.from));
    if (shut.some((c) => c.from <= first && c.to >= last)) row.closedAll = true;
    const batchNotes = shut.map((c) => {
      const why = c.reason ? ` (${c.reason})` : ""; // শেষ দিন পার হলে তবেই "ছিল"
      if (c.from <= first && c.to >= last) return `পুরো মাস পড়া বন্ধ ${last < today() ? "ছিল" : "থাকবে"}${why}`;
      const from = c.from > first ? c.from : first, to = c.to < last ? c.to : last;
      return `${from === to ? dayBn(from) : `${dayBn(from)} – ${dayBn(to)}`} পড়া বন্ধ ${to < today() ? "ছিল" : "থাকবে"}${why}`;
    });
    // শিক্ষার্থীর নিজের পড়া বন্ধ
    const own = ((s && s.pauses) || []).filter((p) => p.from && !p.startPending && p.from <= last && (!p.to || p.endPending || p.to > first)).sort((x, z) => x.from.localeCompare(z.from)).map((p) => {
      const startsHere = p.from >= first, resumesHere = !!p.to && !p.endPending && p.to <= last;
      if (startsHere && resumesHere) return `${dayBn(p.from)} পড়া বন্ধ, ${dayBn(p.to)} আবার চালু`;
      if (startsHere) return `${dayBn(p.from)} থেকে পড়া বন্ধ`;
      if (resumesHere) return `পড়া বন্ধ ছিল, ${dayBn(p.to)} আবার চালু`;
      return "পুরো মাস পড়া বন্ধ";
    });
    const notes = [...batchNotes, ...own];
    return notes.length ? notes.join(" · ") : row.attendanceRule === "free" ? "বন্ধের রেকর্ড নেই" : "";
  };
  for (const row of [...breakdown, ...adjust]) { const note = stopNoteOf(row); if (note) row.stopNote = note; }
  return { due, months, monthly: true, net, firstNet, firstClasses, firstTotal, adjust, breakdown };
}
function feeSummary(s, context = {}) {
  const items = db.enrollments.filter((e) => e.studentId === s.id).map((e) => {
    const c = db.courses.find((x) => x.id === e.courseId) || {};
    return { enrollmentId: e.id, courseId: e.courseId, course: e.kind === "previous_due" ? "পূর্বের বকেয়া" : c.name || "", kind: e.kind, note: e.note || "", status: e.status, chapters: e.chapters || [], fee: e.fee, feeLocked: !!e.feeLocked, discount: e.discount, discountPct: num(e.discountPct) || 0, startDate: e.startDate, ...enrollmentDue(e, { present: context.present }) };
  });
  const totalDue = items.reduce((t, i) => t + i.due, 0);
  const mine = db.payments.filter((p) => p.studentId === s.id); // ছাড় (discount) নগদ জমা নয়, কিন্তু বকেয়া কমায়
  const paid = mine.reduce((t, p) => t + num(p.amount), 0), discounts = mine.reduce((t, p) => t + num(p.discount), 0);
  return { items, totalDue, paid, discounts, balance: totalDue - paid - discounts };
}

// ব্যাচ বদলালেও আগের হাজিরা ও পরীক্ষা থাকে — শিক্ষার্থীর আইডি ধরে খোঁজা হয়
function batchPublicTag(batch, date = today()) {
  const opened = String(batch.createdAt || "").slice(0, 10);
  const days = opened ? Math.floor((Date.parse(date + "T00:00:00Z") - Date.parse(opened + "T00:00:00Z")) / 86400000) : NaN;
  if (days >= 0 && days < 45) return "নতুন ব্যাচ";
  return /নতুন/.test(batch.tag || "") ? "" : batch.tag || "";
}
function unattendedRegularStudents(session,courseId,cutoff){
 const course=db.courses.find(c=>c.id===courseId);
 if(!course || course.feeType!=="monthly" || !/রেগুলার/.test(course.name||""))throw Error("রেগুলার ব্যাচ মডিউল বেছে নিন");
 if(!db.sessions.some(s=>s.name===session))throw Error("সেশন বেছে নিন");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)||cutoff>=today())throw Error("গতকাল বা আগের তারিখ দিন");
 const present=new Set(Object.values(db.attendance||{}).flatMap(m=>Object.entries(m).filter(([,v])=>v==="P").map(([id])=>id)));
 const enrolled=new Set(db.enrollments.filter(e=>e.courseId===courseId&&e.status==="active"&&(!e.endDate||e.endDate>=today())&&(!e.startDate||e.startDate<=cutoff)).map(e=>e.studentId));
 return db.students.filter(s=>s.session===session&&s.status!=="inactive"&&enrolled.has(s.id)&&!present.has(s.id)&&!(s.pauses||[]).some(p=>!p.to));
}
function attendanceFor(sid) {
  const days=new Map(),student=db.students.find(s=>s.id===sid);
  for(const [key,marks] of Object.entries(db.attendance||{})){
    if(!marks[sid])continue;
    const [date,batchId]=key.split('|'),previous=days.get(date);
    // One calendar day is one class; the current batch wins conflicting copies.
    if(!previous||batchId===student?.batchId||previous.batchId!==student?.batchId)days.set(date,{date,status:marks[sid],batchId});
  }
  return [...days.values()].map(({date,status})=>({date,status})).sort((a,b)=>a.date.localeCompare(b.date));
}
// শিক্ষার্থীর নিজের পরীক্ষা: সময়সূচি, নিজের প্রতিবারের নম্বর, গড়, পাস-ফেল, মেধাক্রম, প্রশ্ন/উত্তরপত্র/নিজের খাতা
// (অন্যদের নম্বর পাঠানো হয় না — শুধু সর্বোচ্চ, গড় আর কতজন অংশ নিয়েছে)
// ---------- অনলাইন কুইজ ----------
// সময়: "YYYY-MM-DDTHH:MM" (এই কম্পিউটারের সময়)। সঠিক উত্তর জমা দেওয়ার আগে কখনো শিক্ষার্থীর কাছে যায় না; নম্বর সার্ভারে গোনা হয়।
const QUIZ_GRACE_MS = 2 * 60 * 1000; // সময় শেষে জমা দেওয়ার জন্য ২ মিনিট বাড়তি
const nowLocal = () => { const d = new Date(); return `${ymd(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const quizFor = (q, s) => !!s && q.live && (!q.session || q.session === s.session) && (!(q.batchIds || []).length || q.batchIds.includes(s.batchId));
const quizState = (q) => { const n = nowLocal(); return q.opensAt && n < q.opensAt ? "upcoming" : q.closesAt && n >= q.closesAt ? "closed" : "open"; };
function scoreQuiz(q, answers) {
  let correct = 0, wrong = 0, skipped = 0;
  for (const qq of q.questions) {
    const a = answers ? answers[qq.id] : undefined;
    if (a === undefined || a === null || a === "") skipped++; else if (Number(a) === qq.correct) correct++; else wrong++;
  }
  const raw = correct * q.mark - (q.negative ? wrong * q.negValue : 0);
  return { correct, wrong, skipped, score: Math.max(0, Math.round(raw * 100) / 100), full: q.questions.length * q.mark };
}
const openAttempt = (q, sid) => [...((q.attempts || {})[sid] || [])].reverse().find((a) => !a.submittedAt && Date.now() < a.startedMs + q.duration * 60000 + QUIZ_GRACE_MS);
// তালিকায় দেখানোর তথ্য (প্রশ্ন ছাড়া) — sid = ব্যাচের শিক্ষার্থী বা অনলাইন শিক্ষার্থীর আইডি (না থাকলে "")
function quizCard(q, sid) {
  const mine = sid ? ((q.attempts || {})[sid] || []) : [], done = mine.filter((a) => a.submittedAt), st = q.live ? quizState(q) : "upcoming", going = sid ? openAttempt(q, sid) : null;
  // অবস্থান: প্রত্যেকের সেরা নম্বর ধরে (সমান নম্বরে একই অবস্থান); সাথে গড় আর সর্বোচ্চ
  const bests = Object.values(q.attempts || {}).map((l) => l.filter((a) => a.submittedAt)).filter((l) => l.length).map((l) => Math.max(...l.map((a) => a.score))).sort((a, b) => b - a);
  const myBest = done.length ? Math.max(...done.map((a) => a.score)) : null;
  return {
    rank: myBest === null ? null : bests.indexOf(myBest) + 1, of: bests.length, avg: bests.length ? bests.reduce((a, x) => a + x, 0) / bests.length : null, high: bests.length ? bests[0] : null,
    id: q.id, title: q.title, subject: q.subject, chapter: q.chapter, session: q.session, duration: q.duration, opensAt: q.opensAt, closesAt: q.closesAt, mark: q.mark, negative: q.negative, negValue: q.negValue,
    attemptsAllowed: q.attemptsAllowed, count: q.live ? q.questions.length : 0, full: q.questions.length * q.mark, state: st, showAnswers: q.showAnswers,
    myAttempts: done.map(({ no, score, full, correct, wrong, skipped, submittedAt, late }) => ({ no, score, full, correct, wrong, skipped, submittedAt, late })),
    inProgress: !!going, canStart: st === "open" && (mine.length < q.attemptsAllowed || !!going),
  };
}
const byOpens = (a, b) => (b.opensAt || "").localeCompare(a.opensAt || "");
function quizzesFor(s) {
  return db.quizzes.filter((q) => quizFor(q, s) || quizAnnouncedFor(q, s)).map((q) => quizCard(q, s.id)).sort(byOpens);
}
// ঘোষণা: খোলার সময় দেওয়া থাকলে, সেশন / ব্যাচের সব শিক্ষার্থী আগেই জানে কবে কোন বিষয়ের কুইজ
const quizAnnouncedFor = (q, s) => !!s && !q.live && q.announce && !!q.opensAt && (!q.session || q.session === s.session) && (!(q.batchIds || []).length || q.batchIds.includes(s.batchId)) && nowLocal() < (q.closesAt || q.opensAt.slice(0, 10) + "T23:59");
// ফলাফল প্রকাশ → শিক্ষার্থী প্যানেলের নোটিশ বোর্ডে নোটিশ (শুধু প্রকাশিত ব্যাচ দেখে, ১৪ দিন থাকে); সব ব্যাচ প্রত্যাহার করলে / পরীক্ষা মুছলে নোটিশও যায়
function syncResultNotice(ex, gone) {
  const i = db.notices.findIndex((n) => n.resultExamId === ex.id), batchIds = gone ? [] : Object.keys(ex.published || {});
  if (!batchIds.length) { if (i >= 0) db.notices.splice(i, 1); return; }
  const names = batchIds.map((id) => (db.batches.find((b) => b.id === id) || {}).name || id).join(", ");
  const until = new Date(Date.parse(today() + "T00:00:00Z") + 14 * 864e5).toISOString().slice(0, 10);
  const n = { title: `${ex.title}-এর ফলাফল প্রকাশিত হয়েছে`, body: `ব্যাচ ${names}: "${ex.title}"-এর ফলাফল প্রকাশিত হয়েছে। "ফলাফল" ট্যাবে নিজের নম্বর, পাস-ফেল আর মেধাক্রম দেখো।`, date: today(), until, public: false, tag: "ফলাফল", resultExamId: ex.id, batchIds };
  // স্বয়ংক্রিয় নোটিশ "জরুরি" (📌) নয় — জরুরি করা শুধু অ্যাডমিনের হাতে; বানানোর সময় false, পরে হালনাগাদে অ্যাডমিনের টিক বদলায় না
  if (i >= 0) Object.assign(db.notices[i], n, { updatedAt: new Date().toISOString() });
  else db.notices.push({ id: uid("not"), important: false, ...n, createdAt: new Date().toISOString() });
}
// কুইজের ঘোষণা → নোটিশ বোর্ডে একটা নোটিশ (কুইজ বদলালে নোটিশও বদলায়, ঘোষণা তুলে নিলে / কুইজ মুছলে নোটিশও মুছে যায়)
function syncQuizNotice(q, gone) {
  const i = db.notices.findIndex((n) => n.quizId === (q && q.id));
  if (gone || !q.announce || !q.opensAt) { if (i >= 0) db.notices.splice(i, 1); return; }
  const bnD = (x) => String(x).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
  // যেমন: ৩০ অক্টোবর ২০২৬ (শুক্রবার) সন্ধ্যা ৬:০০টা
  const when = (v) => { const d = new Date(v), h = d.getHours(), part = h < 4 ? "রাত" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
    return `${d.toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })} (${d.toLocaleDateString("bn-BD", { weekday: "long" })}) ${part} ${bnD(h % 12 || 12)}:${bnD(String(d.getMinutes()).padStart(2, "0"))}টা`; };
  const who = (q.batchIds || []).length ? "ব্যাচ " + q.batchIds.map((id) => (db.batches.find((b) => b.id === id) || {}).name || id).join(", ") : `${q.session || "উভয় সেশন"}-এর সব শিক্ষার্থী`;
  const subj = [q.subject, q.chapter].filter(Boolean).join(" — ");
  const n = {
    title: `অনলাইন কুইজ: ${subj || q.title} — ${new Date(q.opensAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long" })}`,
    body: `${when(q.opensAt)} থেকে "${q.title}" অনলাইন কুইজ।${subj ? ` বিষয়: ${subj}।` : ""} সময় ${bnD(q.duration)} মিনিট${q.closesAt ? `, ${when(q.closesAt)}-এর মধ্যে দিতে হবে` : ""}।${q.negative ? ` প্রতি ভুলে −${bnD(q.negValue)} নম্বর কাটা যাবে।` : ""} কারা দেবে: ${who}${q.open ? " ও অনলাইন শিক্ষার্থীরা (ওয়েবসাইটের অনলাইন কুইজ পেজ)" : ""}। শিক্ষার্থী প্যানেলের "অনলাইন কুইজ" ট্যাব থেকে দিতে হবে।`,
    until: (q.closesAt || q.opensAt).slice(0, 10), public: !!q.open, tag: "কুইজ", quizId: q.id,
  };
  if (i >= 0) Object.assign(db.notices[i], n, { updatedAt: new Date().toISOString() });
  else db.notices.push({ id: uid("not"), date: today(), important: false, ...n, createdAt: new Date().toISOString() });
}
// ---- অনলাইন (ব্যাচের বাইরের) শিক্ষার্থী ----
// ছোট ফর্ম (নাম, মোবাইল, এইচএসসি ব্যাচ, গ্রুপ, কলেজ) পূরণ করে "সবার জন্য খোলা" কুইজ দেয়। মোবাইল দিয়ে চেনা হয়, আইডি G0001…
const QUIZ_GROUPS = ["বিজ্ঞান", "মানবিক", "ব্যবসায় শিক্ষা"];
// গেস্ট / কুইজ অ্যাকাউন্টের "HSC batch": HSC-05 (২০০৫) থেকে HSC-30 পর্যন্ত; তার বাইরের কোনো সেশন থাকলে সেটাও যোগ হয়
const HSC_FROM = 5, HSC_TO = 30;
const hscOptions = () => [...new Set(Array.from({ length: HSC_TO - HSC_FROM + 1 }, (_, i) => `HSC-${String(HSC_FROM + i).padStart(2, "0")}`).concat(db.sessions.map((s) => s.name).filter((n) => /^HSC-\d{2}$/.test(n))))].sort();
const quizForGuest = (q) => !!(q.live && q.open);
const guestOf = (req) => { const g = getLogin(req, "guest"); return g && db.quizGuests.find((x) => x.id === g.sid); };
const nextGuestId = () => "G" + String(db.quizGuests.reduce((n, g) => Math.max(n, Number(g.id.slice(1)) || 0), 0) + 1).padStart(4, "0");

// ---------- সম্ভাব্য শিক্ষার্থী (Leads) — শুধু অ্যাডমিন ----------
// সব উৎস (অনলাইন কুইজ, ভর্তির আগ্রহ ফর্ম, Talent Hunt, অফলাইন মার্কেটিং, হাতে যোগ) এক তালিকায়।
// একই মোবাইল একবারই থাকে — আবার এলে আগের রেকর্ডে নতুন উৎস যোগ হয়, খালি ঘরগুলো পূরণ হয়।
const LEAD_STATUS = ["new", "contacted", "interested", "followup", "admitted", "notinterested", "wrong", "dnc"];
const LEAD_SOURCES = ["quiz", "qna", "guest", "enquiry", "talent", "course", "offline", "manual"];
const LEAD_FIELDS = ["name", "guardianPhone", "batch", "institution", "location", "course"];
const nextLeadNo = () => "L" + String(db.leads.reduce((n, l) => Math.max(n, Number(String(l.leadNo).slice(1)) || 0), 0) + 1).padStart(4, "0");
const cleanSource = (s = {}) => ({
  type: LEAD_SOURCES.includes(s.type) ? s.type : "manual", ref: str(s.ref, 60), campaign: str(s.campaign, 120), place: str(s.place, 120),
  collectedBy: str(s.collectedBy, 80), note: str(s.note, 500), at: str(s.at, 30) || new Date().toISOString(),
});
// info: নাম, মোবাইল ইত্যাদি; source: কোথা থেকে এল। ফেরত দেয় { lead, created } — মোবাইল ঠিক না হলে null
function upsertLead(info, source, extra = {}) {
  const phone = phoneOf(info.phone);
  if (!/^01\d{9}$/.test(phone)) return null;
  const src = cleanSource(source);
  let lead = db.leads.find((l) => l.phone === phone), created = false;
  if (!lead) {
    lead = { id: uid("lea"), leadNo: nextLeadNo(), phone, name: "", guardianPhone: "", batch: "", institution: "", location: "", course: "", status: "new", followUp: "", remarks: "", smsConsent: true, sources: [], createdAt: new Date().toISOString() };
    db.leads.push(lead); created = true;
  }
  for (const k of LEAD_FIELDS) { const v = k === "guardianPhone" ? phoneOf(info[k]) : str(info[k], 150); if (v && !lead[k]) lead[k] = v; }
  if (created) Object.assign(lead, extra);
  // একই উৎস (একই ধরন + একই রেফারেন্স) দুবার জমা হয় না
  if (!lead.sources.some((x) => x.type === src.type && (src.ref ? x.ref === src.ref : !x.ref && x.campaign === src.campaign))) lead.sources.push(src);
  lead.updatedAt = new Date().toISOString();
  return { lead, created };
}
// আগে থেকে জমা থাকা কুইজের অনলাইন শিক্ষার্থী আর ভর্তির খোঁজ — প্রতিবার চালুর সময় মিলিয়ে নেওয়া (একই জিনিস দুবার যোগ হয় না)
(function syncLeads() {
  const ENQ = { called: "contacted", admitted: "admitted", closed: "notinterested" };
  const before = JSON.stringify(db.leads);
  for (const g of db.quizGuests.filter(g => !g.pinHash || db.quizzes.some(q => (q.attempts?.[g.id] || []).length))) upsertLead({ name: g.name, phone: g.phone, batch: g.hsc, institution: g.college }, { type: "quiz", ref: g.id, note: g.group, at: g.createdAt });
  for (const q of db.qna) {
    const person = db.quizGuests.find(g => g.id === q.guestId) || db.students.find(s => s.id === q.studentId) || q;
    upsertLead({ name: person.name, phone: person.phone, batch: person.hsc || person.session, institution: person.college }, { type: "qna", ref: q.guestId || q.studentId || q.id, at: q.createdAt });
  }
  for (const g of db.quizGuests.filter(g => g.qnaJoinedAt)) upsertLead({ name:g.name, phone:g.phone, batch:g.hsc, institution:g.college }, { type:"qna", ref:g.id, at:g.qnaJoinedAt });
  for (const e of db.enquiries) upsertLead({ name: e.name, phone: e.phone, course: e.course, institution: e.college, batch: e.klass }, { type: "enquiry", ref: e.id, note: e.message, at: e.createdAt }, { status: ENQ[e.status] || "new", remarks: e.note || "" });
  for (const s of db.students) { const l = db.leads.find((x) => x.phone === s.phone); if (l && l.status !== "admitted") { l.status = "admitted"; l.studentId = s.id; } }
  if (JSON.stringify(db.leads) !== before) saveDb();
})();

// ---------- 🏆 ট্যালেন্ট হান্ট ----------
// প্রতিবার আলাদা ট্যালেন্ট হান্ট (নাম, কোড, তারিখ, বিষয় ও পূর্ণমান)। অফলাইনে কাগজে MCQ — পরে অ্যাডমিন রোল ধরে নম্বর তোলে।
// live = রেজিস্ট্রেশন চালু (অ্যাডমিন যখন খুশি চালু / বন্ধ); resultPublished = ফলাফল ওয়েবসাইটে। ফলাফল অন্য কোনো পরীক্ষার সাথে মেশে না।
const huntById = (id) => db.talentHunts.find((h) => h.id === id);
const regsOf = (huntId) => db.thRegs.filter((r) => r.huntId === huntId);
const talentSessions = h => Array.isArray(h?.sessions)?h.sessions:[];
const talentSessionAllowed = (h,session) => !talentSessions(h).length || talentSessions(h).includes(session);
const talentOwnStudent = (h,info) => {const phone=phoneOf(info.phone),name=str(info.name,120).toLocaleLowerCase();const matches=db.students.filter(student=>student.status!=='inactive'&&talentSessionAllowed(h,student.session)&&phone&&(phoneOf(student.phone)===phone||phoneOf(student.guardianPhone)===phone)&&str(student.name,120).toLocaleLowerCase()===name);return matches.length===1?matches[0]:null;};
const nextRoll = (h) => {
  const prefix=String(h.code||'');
  if(!/^\d{2}$/.test(prefix))return prefix+'-'+String(regsOf(h.id).reduce((n,r)=>Math.max(n,Number(String(r.roll).split('-').pop())||0),0)+1).padStart(4,'0');
  const base=Number(prefix)*10000,existing=db.thRegs.filter(r=>!r.studentId&&new RegExp('^'+prefix+'\\d{4}$').test(String(r.roll))).map(r=>Number(r.roll)-base);
  const last=existing.reduce((max,value)=>Math.max(max,value),Math.max(1000,Number(db.meta?.talentRollCounters?.[prefix])||0));
  const used=new Set([...db.thRegs.map(r=>String(r.roll)),...db.students.map(student=>String(student.id))]);
  let serial=last+1;while(serial<=9999&&used.has(prefix+String(serial).padStart(4,'0')))serial++;
  if(serial>9999)throw Error(prefix+' কোডের ৬ সংখ্যার রোল শেষ হয়ে গেছে। অন্য কোড দিন।');
  db.meta ||= {};db.meta.talentRollCounters ||= {};db.meta.talentRollCounters[prefix]=serial;
  return prefix+String(serial).padStart(4,'0');
};
const huntFull = (h) => (h.subjects || []).reduce((t, s) => t + (Number(s.full) || 0), 0);
// নম্বরের ঘর: বিষয়ে CQ আর MCQ দুটোই থাকলে আলাদা দুই ঘর ("ICT CQ", "ICT MCQ"); একটা থাকলে বিষয়ের নামেই (পুরনো {name, full} = শুধু MCQ)
const huntCols = (h) => (h.subjects || []).flatMap((s) => {
  const legacy = s.cq === undefined && s.mcq === undefined, cq = legacy ? 0 : Number(s.cq) || 0, mcq = legacy ? Number(s.full) || 0 : Number(s.mcq) || 0;
  return cq && mcq ? [{ key: `${s.name} CQ`, label: `${s.name} CQ`, full: cq, part: "cq" }, { key: `${s.name} MCQ`, label: `${s.name} MCQ`, full: mcq, part: "mcq" }] : [{ key: s.name, label: `${s.name} (${cq ? "CQ" : "MCQ"})`, full: cq || mcq, part: cq ? "cq" : "mcq" }];
});
// পাসের নম্বর: CQ আর MCQ-তে আলাদা (সেটিংসে দেওয়া %, না থাকলে ৪০%)
const huntPassOf = (h, c) => Math.ceil((c.full * (Number(c.part === "cq" ? h.passCq : h.passMcq) || 40)) / 100 - 1e-9);
// মেধাক্রম: উপস্থিতদের মোট নম্বর বেশি থেকে কম; সমান হলে একই মেধা
function huntMerit(h) {
  const rows = regsOf(h.id).filter((r) => !r.absent && r.marks && Object.keys(r.marks).length)
    .map((r) => ({ r, total: huntCols(h).reduce((t, c) => t + (Number(r.marks[c.key]) || 0), 0), pass: huntCols(h).every((c) => (Number(r.marks[c.key]) || 0) >= huntPassOf(h, c)) }))
    .sort((a, b) => Number(b.pass) - Number(a.pass) || b.total - a.total || String(a.r.roll).localeCompare(String(b.r.roll)));
  // পাস করা আগে (মেধাক্রমসহ), ফেল করলে মেধাক্রম নেই
  let rank = 0, prev = null;
  rows.forEach((x, i) => { if (!x.pass) { x.rank = null; return; } if (x.total !== prev) { rank = i + 1; prev = x.total; } x.rank = rank; });
  return rows;
}
// ওয়েবসাইটে কোনটা দেখাবে: রেজিস্ট্রেশন চালু বা ফলাফল প্রকাশিত — সবচেয়ে নতুনটা
const publicHunt = () => db.talentHunts.filter((h) => h.live || h.resultPublished).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
const huntInfo = (h) => ({ id: h.id, title: h.title, code: h.code, sessions:talentSessions(h), examDate: h.examDate, examTime: h.examTime, venue: h.venue, details: h.details, subjects: (h.subjects || []).map((s) => ({ name: s.name, full: s.full, cq: Number(s.cq) || 0, mcq: s.cq === undefined && s.mcq === undefined ? Number(s.full) || 0 : Number(s.mcq) || 0 })), full: huntFull(h), live: !!h.live, resultPublished: !!h.resultPublished });
const talentTimeFor = (h,r) => h?.timeMode==='batch' ? (db.batches.find(b=>b.id===db.students.find(s=>s.id===r?.studentId)?.batchId)?.time || 'সময়ের জন্য অফিসে যোগাযোগ করুন') : h?.examTime || '';
const regPublic = (r) => ({ examTime:talentTimeFor(db.talentHunts.find(h=>h.id===r.huntId),r), roll: r.roll, name: r.name, klass: r.klass, college: r.college, course: r.course });
// ---------- SMS (BulkSMSBD) — অতিথি অ্যাকাউন্টের OTP ----------
// API key আলাদা ফাইলে (data/sms.json) — ওয়েবসাইটে কখনো যায় না, জিপ / ব্যাকআপেও বাদ রাখতে হবে
const SMS_FILE = path.join(DATA, "sms.json");
let smsCfg = readJson(SMS_FILE, null) || { apiKey: "", senderId: "", enabled: false };
const smsOn = () => !!(smsCfg.enabled && smsCfg.apiKey && smsCfg.senderId);
const AUTO_SMS_KEYS = ["admission", "onlineLogin", "payment", "bookOrder", "bookBooking", "bookDelivery", "birthday", "absence", "progress", "dues"];
const AUTO_SMS_DEFS = {
 admission:{title:"ভর্তির ID ও PIN",event:"ভর্তি নিশ্চিত হলে",scoped:true,to:"original",tags:["প্রতিষ্ঠান","নাম","আইডি","PIN"],template:"{প্রতিষ্ঠান}: Admission complete. Student ID: {আইডি}, PIN: {PIN}. Use these to log in to the Student Panel. Do not share.",filter:"ID/PIN"},
 onlineLogin:{title:"অনলাইন কোর্সের লগইন",event:"নতুন অনলাইন লগইন PIN তৈরি হলে",scoped:false,to:"student",tags:["প্রতিষ্ঠান","নাম","মোবাইল","PIN"],template:"{প্রতিষ্ঠান}: Online course login - Mobile: {মোবাইল}, PIN: {PIN}. Do not share.",filter:"ID/PIN"},
 payment:{title:"পেমেন্টের রসিদ",event:"পেমেন্ট সেভ হলে",scoped:true,to:"both",tags:["প্রতিষ্ঠান","নাম","আইডি","টাকা","রসিদ","লিংক"],template:"{প্রতিষ্ঠান}\nWe received Tk {টাকা} for {নাম}'s fees.\nReceipt No. {রসিদ}\nDownload your receipt: {লিংক}",filter:"Payment"},
 bookOrder:{title:"বইয়ের অর্ডার",event:"ওয়েবসাইটে অর্ডার জমা হলে",scoped:false,to:"student",tags:["প্রতিষ্ঠান","নাম","অর্ডার","টাকা","অর্ডারধরন"],template:"{প্রতিষ্ঠান}: {অর্ডারধরন} #{অর্ডার} received. Total Tk {টাকা}. We will call you to confirm.",filter:"Book"},
 bookBooking:{title:"বই প্রি-বুকিং নিশ্চিতকরণ",event:"অ্যাডমিন প্রি-বুকিং সেভ করলে",scoped:false,to:"student",tags:["প্রতিষ্ঠান","নাম","আইডি","বুকিং","বই","পরিমাণ","মোট","জমা","বাকি","তারিখ"],template:"{প্রতিষ্ঠান}: {নাম}, book booking {বুকিং} confirmed. Books: {বই}. Total Tk {মোট}, paid Tk {জমা}, due Tk {বাকি}.",filter:"BookBooking"},
 bookDelivery:{title:"বুকিংয়ের বই ডেলিভারি",event:"বুকিংয়ের বই দেওয়া / বিক্রি সম্পন্ন হলে",scoped:false,to:"student",tags:["প্রতিষ্ঠান","নাম","আইডি","বুকিং","বই","পরিমাণ","মোট","জমা","বাকি","তারিখ"],template:"{প্রতিষ্ঠান}: {নাম}, books for booking {বুকিং} delivered. Books: {বই}. Total Tk {মোট}, paid Tk {জমা}, due Tk {বাকি}.",filter:"BookDelivery"},
 birthday:{title:"জন্মদিনের শুভেচ্ছা",event:"জন্মদিনে একবার",scoped:true,to:"original",from:0,until:24,tags:["প্রতিষ্ঠান","নাম","আইডি"],template:"Happy Birthday, {নাম}!\n\nWishing you happiness, success, and a wonderful year ahead. Keep learning, keep smiling, and keep moving toward your dreams.\n\nBest wishes,\nMd Shahin Miah (Mentor-ICT)",filter:"Birthday"},
 absence:{title:"অনুপস্থিতির বার্তা",event:"হাজিরায় অনুপস্থিত থাকলে, প্রতিদিন",scoped:true,to:"guardian",from:19,until:22,tags:["প্রতিষ্ঠান","নাম","আইডি","তারিখ"],template:"সম্মানিত অভিভাবক, {নাম} আজ {তারিখ} ক্লাসে অনুপস্থিত ছিল। — Shahin Sir",filter:"Absent"},
 progress:{title:"মাসের অগ্রগতি",event:"মাসের শেষ দিন",scoped:true,to:"guardian",from:20,until:22,tags:["প্রতিষ্ঠান","নাম","আইডি","মোটক্লাস","উপস্থিত","অনুপস্থিত","মোটপড়া","পেরেছে","মোটকাজ","কাজকরেছে"],hiddenTags:["বাড়িরকাজ"],template:"সম্মানিত অভিভাবক, {নাম} এ মাসে মোট {মোটক্লাস}টি ক্লাসের মধ্যে {উপস্থিত}টিতে উপস্থিত ছিল, {মোটপড়া} দিনের মধ্যে {পেরেছে} দিন পড়া পেরেছে এবং {মোটকাজ}টি বাড়ির কাজের মধ্যে {কাজকরেছে}টি সম্পন্ন করেছে। — Shahin Sir",filter:"Monthly"},
 dues:{title:"বকেয়া পরিশোধের বার্তা",event:"মাসের নির্ধারিত দিন",scoped:true,to:"both",from:10,until:22,day:1,tags:["প্রতিষ্ঠান","নাম","আইডি","বকেয়া"],template:"সম্মানিত অভিভাবক, {নাম}-এর বেতন বাবদ মোট {বকেয়া} টাকা বকেয়া রয়েছে। অনুগ্রহ করে ৩টি ক্লাসের মধ্যে পরিশোধ করবেন। — Shahin Sir",filter:"Fee"}
};
const autoSmsOn = key => smsCfg.automation?.enabled !== false && smsCfg.automation?.[key] !== false;
const autoSmsRule = key => ({...AUTO_SMS_DEFS[key],scope:key === "absence" ? smsCfg.automation?.absenceScope || {sessions:{},batches:{}} : {sessions:{},batches:{}},...(smsCfg.automation?.rules?.[key] || {})});
const autoSmsAllowed = (key,student) => {const rule=autoSmsRule(key);return autoSmsOn(key) && (!rule.scoped || (!!student && rule.scope.sessions?.[student.session] !== false && rule.scope.batches?.[student.batchId] !== false));};
const autoSmsConfig = () => ({enabled:smsCfg.automation?.enabled !== false,...Object.fromEntries(AUTO_SMS_KEYS.map(key=>[key,smsCfg.automation?.[key] !== false])),absenceScope:smsCfg.automation?.absenceScope || {sessions:{},batches:{}},rules:Object.fromEntries(AUTO_SMS_KEYS.map(key=>[key,autoSmsRule(key)]))});
const autoAbsenceAllowed = student => autoSmsAllowed("absence",student);
const autoSmsWindow = (key,hour) => {const r=autoSmsRule(key);return hour >= r.from && hour < r.until;};
// মাসের অগ্রগতির SMS: পড়া বা বাড়ির কাজ ০ হলে বাক্যের ঐ অংশটুকু বাদ (কমা / "এবং" ঠিক রেখে)।
// যে অংশে নাম বা ক্লাসের হিসাবও আছে সেটা রাখা হয়, নইলে দরকারি তথ্য হারাত
const dropZeroParts = (template, vars) => {
  const key = (t) => t.normalize("NFC"), zero = (t) => /^[0০]$/.test(String(Object.entries(vars).find(([k]) => key(k) === key(t))?.[1] ?? ""));
  const gone = new Set([["মোটপড়া", "পেরেছে"], ["মোটকাজ", "কাজকরেছে"]].filter(([total]) => zero(total)).flat().map(key));
  if (!gone.size) return template;
  const tags = (t) => [...t.matchAll(/\{([^{}]+)\}/g)].map((m) => key(m[1]));
  const drop = (t) => { const l = tags(t); return l.length > 0 && l.every((x) => gone.has(x)); };
  return template.split(/(?<=[।\n])/).map((sentence) => {
    const [, body, end] = /^([\s\S]*?)([।\n]?)$/.exec(sentence), bits = body.split(/(\s*[,;]\s*|\s+(?:এবং|আর)\s+)/);
    const parts = bits.filter((_, i) => i % 2 === 0).map((text, i) => ({ text, sep: i ? bits[i * 2 - 1] : "" })), keep = parts.filter((p) => !drop(p.text));
    if (keep.length === parts.length) return sentence;
    if (!keep.some((p) => p.text.trim())) return "";
    keep[0] = { ...keep[0], sep: "" };
    const last = keep.length - 1;
    if (last > 0 && parts.at(-1) !== keep[last] && /এবং|আর/.test(parts.at(-1).sep) && tags(keep[last - 1].text).length) keep[last] = { ...keep[last], sep: parts.at(-1).sep };
    return keep.map((p) => p.sep + p.text).join("") + end;
  }).join("").trim();
};
const autoSmsText = (key,student,extra={}) => {const vars={"প্রতিষ্ঠান":smsBrand(),"নাম":student?.name || "","আইডি":student?.id || "","মোবাইল":student?.phone || "","PIN":student?.pin || "",...extra};const template=autoSmsRule(key).template;return (key==="progress"?dropZeroParts(template,vars):template).replace(/\{([^{}]+)\}/g,(tag,k)=>Object.hasOwn(vars,k)?String(vars[k]):tag);};
const autoSmsPhones = (key,student,original=[]) => {const to=autoSmsRule(key).to, guardian=[student?.guardianPhone,student?.fatherPhone,student?.motherPhone].map(phoneOf).find(n=>/^01\d{9}$/.test(n));const phones=[...new Set((to === "original" ? original : to === "student" ? [student?.phone] : to === "guardian" ? [guardian] : [student?.phone,student?.guardianPhone]).map(phoneOf).filter(n=>/^01\d{9}$/.test(n)))];return to === "original" ? phones.slice(0,1) : phones;};
const SMS_BASE = process.env.SMS_BASE || "https://bulksmsbd.net/api"; // পরীক্ষার সময় নকল সার্ভারে পাঠাতে
const SMS_CODES = { 1001: "নম্বর ঠিক নেই", 1002: "Sender ID ঠিক নেই বা চালু হয়নি", 1003: "সব তথ্য দেওয়া হয়নি", 1005: "BulkSMSBD-এর ভেতরের সমস্যা", 1006: "ব্যালেন্সের মেয়াদ শেষ", 1007: "ব্যালেন্স নেই — রিচার্জ করুন", 1011: "API key ঠিক নেই", 1031: "অ্যাকাউন্ট এখনো যাচাই হয়নি", 1032: "এই কম্পিউটারের IP BulkSMSBD-তে whitelist করা নেই" };
// SMS-এর ভাগ (যে ভাগ ধরে BulkSMSBD ব্যালেন্স কাটে): বাংলা ৭০ অক্ষরে ১টা, বড় হলে ৬৭-তে ১টা; শুধু ইংরেজি ১৬০ / ১৫৩
const smsParts = (t) => { const n = [...String(t || "")].length, uni = /[^\x00-\x7f]/.test(t || ""); return !n ? 1 : uni ? (n <= 70 ? 1 : Math.ceil(n / 67)) : n <= 160 ? 1 : Math.ceil(n / 153); };
async function sendSms(phone, message, logText, filter = "OTP", canSend = () => true) {
  if (!smsOn()) throw new Error("SMS সার্ভিস চালু নেই");
  const q = new URLSearchParams({ api_key: smsCfg.apiKey, type: "text", number: "88" + phone, senderid: smsCfg.senderId, message });
  // POST avoids cached GET acknowledgements; never put API keys or login PINs in URLs.
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (!canSend()) return { status: "skipped" };
    const log = { id: uid("sms"), date: today(), at: new Date().toISOString(), text: logText || message.replace(/\d{6}/, "••••••"), filter, leadIds: [], count: 1, segments: smsParts(message), phone, attempt, ok: false, status: "unknown", code: null };
    let r, j;
    try {
      r = await fetch(`${SMS_BASE}/smsapi`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-store" }, body: q.toString(), cache: "no-store", signal: AbortSignal.timeout(15000) });
      j = await r.json();
    } catch {
      if(!["OTP","SECURITY","ID/PIN"].includes(filter))log.retryMessage=message;
      db.smsLog.push(log);
      const error = new Error("SMS গেটওয়ের উত্তর নিশ্চিত পাওয়া যায়নি। ফোনে না এলে আবার পাঠান");
      error.smsStatus = "unknown"; throw error;
    }
    const code = j?.response_code != null && String(j.response_code).trim() !== "" ? Number(j.response_code) : NaN;
    log.code = Number.isFinite(code) ? code : null;
    log.ok = r.ok && code === 202;
    log.status = log.ok ? "submitted" : Number.isFinite(code) && code !== 202 ? "rejected" : "unknown";
    const reference = j?.message_id ?? j?.sms_id ?? j?.request_id;
    if ((typeof reference === "string" || typeof reference === "number") && String(reference).length <= 160) log.messageId = String(reference);
    if(!["OTP","SECURITY","ID/PIN"].includes(filter))log.retryMessage=message;
    db.smsLog.push(log);
    if (log.ok) return { status: "submitted", attempts: attempt, ...(log.messageId ? { messageId: log.messageId } : {}) };
    // Retry only an explicit Internal Error rejection, never an accepted SMS or an
    // ambiguous timeout: those could otherwise create duplicate, chargeable messages.
    if (code === 1005 && attempt === 1) { await new Promise(resolve => setTimeout(resolve, 1000)); continue; }
    const error = new Error("SMS গেটওয়ে গ্রহণ করেনি: " + (SMS_CODES[code] || (log.status === "unknown" ? "পাঠানোর ফল নিশ্চিত নয়" : `ত্রুটি কোড ${code}`)));
    error.smsStatus = log.status; throw error;
  }
}
// Retry only explicit gateway rejections; uncertain acknowledgements never qualify.
const smsRetryKey = l => JSON.stringify([l.phone,l.filter,l.text]);
function smsRetryMessage(log){
 if(log.retryMessage&&!['Monthly','Absent'].includes(log.filter))return {message:log.retryMessage,rebuilt:false};
 const match=String(log.text||'').match(/—\s*([\w-]+),\s*(\d{4}-\d{2}(?:-\d{2})?)/),student=match&&db.students.find(s=>s.id===match[1]);
 if(!student)return null;
 if(log.filter==='Monthly'&&/^\d{4}-\d{2}$/.test(match[2])){const p=monthProgress(student,match[2]);const work=p.homework.total?` এবং ${bnNum(p.homework.total)}টি বাড়ির কাজের মধ্যে ${bnNum(p.homework.done)}টি সম্পন্ন করেছে`:'';return {message:autoSmsText('progress',student,{'মোটক্লাস':bnNum(p.classes),'উপস্থিত':bnNum(p.present),'অনুপস্থিত':bnNum(p.absent),'মোটপড়া':bnNum(p.lesson.total),'পেরেছে':bnNum(p.lesson.done),'মোটকাজ':bnNum(p.homework.total),'কাজকরেছে':bnNum(p.homework.done),'বাড়িরকাজ':work}),rebuilt:true};}
 if(log.filter==='Absent'&&/^\d{4}-\d{2}-\d{2}$/.test(match[2]))return {message:autoSmsText('absence',student,{'তারিখ':new Date(match[2]+'T00:00').toLocaleDateString('bn-BD',{day:'numeric',month:'long',year:'numeric'})}),rebuilt:true};
 return null;
}
function smsRetryRows(includeMessage=true){const logs=db.smsLog||[];return logs.filter(log=>log.status==='rejected'&&!log.ok&&!['OTP','SECURITY','ID/PIN'].includes(log.filter)&&/^01\d{9}$/.test(log.phone||'')&&!log.retryAttemptedAt&&!log.retryOf&&!logs.some(other=>other.id!==log.id&&smsRetryKey(other)===smsRetryKey(log)&&((other.ok)||(String(other.at||other.date)>String(log.at||log.date)||String(other.at||other.date)===String(log.at||log.date)&&logs.indexOf(other)>logs.indexOf(log))))).map(log=>{const payload=includeMessage?smsRetryMessage(log):null;return {id:log.id,date:log.date,phone:log.phone,kind:log.filter,text:log.text,message:payload?.message||'',rebuilt:!!payload?.rebuilt,reason:SMS_CODES[log.code]||'গেটওয়ে প্রত্যাখ্যান করেছে',available:!!payload};});}
const smsRetryBusy=new Set();
// OTP: ৬ সংখ্যা, ৫ মিনিট, ৫ বার ভুল পর্যন্ত; একই নম্বরে ১ মিনিটে একবার, ঘণ্টায় ৫ বার; একই জায়গা থেকে ঘণ্টায় ১০ বার
const otps = new Map(), otpSent = new Map();
// SMS ইংরেজিতে (বাংলা অক্ষর থাকলে এক SMS-এ কম অক্ষর ধরে, খরচ বাড়ে) — প্রতিষ্ঠানের নাম ইংরেজি না হলে ডিফল্ট নাম
const smsBrand = () => [db.settings.name, db.settings.shortName].map((x) => str(x, 40)).find((x) => x && /^[ -~]+$/.test(x)) || "Shahin's ICT Care";
// ভর্তি হলেই লগইনের তথ্য SMS-এ (লগে PIN থাকে না); না গেলে কারণ রেখে দেওয়া হয়, অ্যাডমিন থেকে আবার পাঠানো যায়
const loginSmsInFlight = new WeakMap();
async function smsLogin(x, message, log, phones) {
  if (loginSmsInFlight.has(x)) return loginSmsInFlight.get(x);
  const phone = phones.map(phoneOf).find((n) => /^01\d{9}$/.test(n)), at = new Date().toISOString();
  if (!phone) return (x.loginSms = { ok: false, at, error: "সঠিক মোবাইল নম্বর নেই" });
  const task = (async () => {
    try { const result = await sendSms(phone, message, log, "ID/PIN"); return (x.loginSms = { ok: true, at: new Date().toISOString(), phone, ...result }); }
    catch (e) { return (x.loginSms = { ok: false, at, phone, status: e.smsStatus || "failed", error: e.message }); }
  })();
  loginSmsInFlight.set(x, task);
  try { return await task; } finally { loginSmsInFlight.delete(x); }
}
const receiptToken = () => crypto.randomBytes(18).toString("base64url");
const paymentCode = (p) => "SIC" + p.date.replace(/-/g, "").slice(2) + String(p.receiptNo).padStart(4, "0");

// SMS-এর মতো ধীর কাজ: হিসাব সেভ হয়ে গেছে, তাই পর্দাকে অপেক্ষা না করিয়ে পেছনে চলে (Cloudflare-এ worker.mjs শেষ পর্যন্ত ধরে রাখে)
const backgroundTasks = new Set();
function inBackground(task, label) {
  const t = Promise.resolve(task).catch((e) => console.error(label + ":", e.message)).finally(() => backgroundTasks.delete(t));
  backgroundTasks.add(t);
}
async function notifyPaymentReceipts(items) {
  if (!smsOn() || !autoSmsOn("payment")) return;
  const deliveries = [];
  for (const p of items) {
    if (!p.receiptToken) continue;
    const student = db.students.find((s) => s.id === p.studentId);
    if (!student || !autoSmsAllowed("payment",student)) continue;
    const name = str(student.nameEn, 100).replace(/[^ -~]/g, "").trim() || "student " + student.id;
    const code = paymentCode(p);
    const link = "https://shahinictcare.com/api/r/" + p.receiptToken;
    const message = autoSmsText("payment",student,{"নাম":name,"টাকা":p.amount,"রসিদ":code,"লিংক":link});
    for (const phone of autoSmsPhones("payment",student,resultPhones(student))) deliveries.push({ phone, message, code, student });
  }
  for (let i = 0; i < deliveries.length; i += 10) {
    await Promise.allSettled(deliveries.slice(i, i + 10).map(({ phone, message, code, student }) =>
      sendSms(phone, message, "Payment receipt " + code, "Payment", () => autoSmsAllowed("payment",student))));
  }
  if (deliveries.length) saveDb();
}

const receiptStudent = (id) => {
  const student = db.students.find((s) => s.id === id);
  return student && { ...student, fees: feeSummary(student) };
};
const receiptDate = (date) => new Intl.DateTimeFormat("bn-BD", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
const receiptMonth = (month) => new Intl.DateTimeFormat("bn-BD", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z"));
function feeCoverage(p) {
  const s = receiptStudent(p.studentId);
  if (!s || !s.fees) return null;
  const solo = s.fees.items.length === 1;
  const it = s.fees.items.find((i) => i.enrollmentId === p.enrollmentId) || (solo && !p.enrollmentId ? s.fees.items[0] : null);
  if (!it || !it.monthly || !it.startDate) return null;
  const pays = db.payments.filter((x) => x.studentId === s.id && (x.enrollmentId === it.enrollmentId || (solo && !x.enrollmentId)))
    .sort((a, b) => (a.date + String(a.receiptNo).padStart(8, "0")).localeCompare(b.date + String(b.receiptNo).padStart(8, "0")));
  const feeOf = (mk) => { if (Array.isArray(it.breakdown)) return it.breakdown.find(row => row.month === mk)?.fee || 0; const adj = (it.adjust || []).find((x) => x.month === mk); return adj ? adj.fee : it.net; };
  const next = (mk) => { let [Y, M] = mk.split("-").map(Number); M++; if (M > 12) { M = 1; Y++; } return `${Y}-${String(M).padStart(2, "0")}`; };
  const last = today().slice(0, 7), left = {};
  let mk = it.startDate.slice(0, 7), out = null, advance = 0;
  for (const x of pays) {
    let amt = (x.amount || 0) + (x.discount || 0); // ছাড়ও মাসের ফি শোধ করে
    const mine = x.id === p.id ? [] : null;
    while (amt > 0) {
      if (mk > last) break;
      if (!(mk in left)) left[mk] = feeOf(mk);
      const take = Math.min(amt, left[mk]);
      if (take > 0 && mine) mine.push({ mk, amt: take, fee: feeOf(mk), rest: left[mk] - take });
      left[mk] -= take; amt -= take;
      if (left[mk] <= 0) mk = next(mk);
    }
    if (mine) { out = mine; advance = amt; break; }
  }
  return out ? { list: out, advance } : null;
}
function receiptCoverage(cv) {
  if (!cv || (!cv.list.length && !cv.advance)) return "";
  const rows = cv.list.map(({ mk, amt, rest }) => `<tr>
    <td>${receiptEscape(receiptMonth(mk))}</td><td>${receiptMoney(amt)}</td>
    <td class="${rest > 0 ? "unpaid" : "paid"}">${rest > 0 ? receiptMoney(rest) : "পুরো শোধ"}</td>
  </tr>`).join("");
  return `<div class="c cov">
    ${rows ? `<table><caption>মাসভিত্তিক হিসাব</caption><thead><tr><th scope="col">মাস</th><th scope="col">এই রসিদে জমা</th><th scope="col">ওই মাসে বাকি</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
    ${cv.advance > 0 ? `<p class="cov-advance">অগ্রিম জমা <strong>${receiptMoney(cv.advance)}</strong></p>` : ""}
  </div>`;
}
function receiptHtml(p) {
  const s = receiptStudent(p.studentId) || { name: p.studentId };
  const enr = db.enrollments.find((e) => e.id === p.enrollmentId);
  const c = enr && (enr.kind === "previous_due" ? { name: "পূর্বের বকেয়া", feeType: "once" } : db.courses.find((course) => course.id === enr.courseId));
  const st = db.settings, org = st.nameBn || "শাহিন'স আইসিটি কেয়ার", logo = "/images/logo-print-hq.png?v=print-hq-151";
  const cov = feeCoverage(p, s);
  const kind = !c ? (cov ? "মাসিক ফি" : "সাধারণ ফি") : c.feeType === "monthly" ? (cov ? "মাসিক ফি" : `মাসিক ফি${p.month ? " — " + receiptMonth(p.month) : ""}`) : c.feeType === "chapter" ? "অধ্যায়ভিত্তিক ফি" : "কোর্স ফি";
  const mod = c ? c.name + (enr.chapters && enr.chapters.length ? " — " + (c.chapters || []).filter((chapter) => enr.chapters.includes(chapter.id)).map((chapter) => chapter.name).join(", ") : "") : "";
  const due = s.fees ? Math.max(0, s.fees.balance) : 0;
  const code = paymentCode(p);
  const cell = (k, v, sub) => `<div class="c"><small>${k}</small><b>${v}</b>${sub ? `<i>${sub}</i>` : ""}</div>`;
  return `<section class="r"><img class="wm" src="${logo}" alt="">
      <div class="hd"><div class="mr">Money<br>Receipt</div><div class="org"><b>${receiptEscape(org)}</b><small>${receiptEscape(st.address || "মাস্টার কলোনি, মাদারীপুর")}</small><small>${receiptEscape(st.phone || "")}</small></div><img class="lg" src="/images/logo-print-hq.png?v=print-hq-151" alt=""></div>
      <div class="bar">লেনদেনের তথ্য<span><small>রশিদ নম্বর</small>${receiptEscape(code)}</span></div>
      <div class="g">
        ${cell("শিক্ষার্থীর নাম", receiptEscape(s.name))}${cell("তারিখ", receiptDate(p.date))}
        ${cell("শিক্ষার্থী আইডি", receiptEscape(p.studentId))}${cell("ফি-এর ধরন", receiptEscape(kind), receiptEscape(mod))}
        ${cell("সেশন / ব্যাচ", receiptEscape([s.session, batchLabel(db.batches.find((batch) => batch.id === s.batchId))].filter(Boolean).join(" · ") || "—"))}${cell("পেমেন্টের মাধ্যম", receiptEscape(p.method || "নগদ"), p.note ? receiptEscape(p.note) : "")}
        <div class="c amt"><small>এই রসিদে মোট জমা${p.edited ? " (সংশোধিত রসিদ)" : ""}</small><b>${receiptMoney(p.amount)}</b>${p.discount > 0 ? `<i>এছাড়া ছাড়: ${receiptMoney(p.discount)}</i>` : ""}</div>
        <div class="c ${due ? "unpaid" : "paid"}"><small>বর্তমান মোট বকেয়া</small><b>${due ? receiptMoney(due) : "বকেয়া নেই"}</b></div>
        ${receiptCoverage(cov)}
      </div>
      <div class="sg">${s.fees && Number.isFinite(Number(s.fees.balance)) && due === 0 ? `<div class="full-paid-seal" aria-label="সম্পূর্ণ পরিশোধিত">FULL PAID<small>সম্পূর্ণ পরিশোধিত</small></div>` : ""}<span><img class="receipt-signature" src="/images/signature.png" alt="শাহিন স্যারের স্বাক্ষর">গ্রহণকারীর স্বাক্ষর</span><span>প্রদানকারীর স্বাক্ষর</span></div></section>`;
}

const receiptEscape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const receiptMoney = (amount) => "৳" + Number(amount || 0).toLocaleString("bn-BD");

function sendPaymentReceipt(res, payment, download) {
  if (!db.students.some((s) => s.id === payment.studentId)) return send(res, 404, { error: "Receipt not found" });
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  });
  const code = receiptEscape(paymentCode(payment));
  res.end('<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Money Receipt ' + code + '</title><link rel="stylesheet" href="/css/payment-receipt.css"><script defer src="/vendor/html2canvas-1.4.1.min.js"></script><script defer src="/js/payment-receipt.js"></script><div class="pb"><button type="button" id="download-receipt" data-code="' + code + '"' + (download ? ' data-auto-download' : '') + '>PDF ডাউনলোড</button> <button type="button" id="print-receipt">প্রিন্ট</button> <span role="status"></span></div><main class="receipt-view">' + receiptHtml(payment) + '</main></html>');
}

const autoLoginInFlight = new WeakMap();
async function autoLoginSms(key,student,original,log) {
 if(autoLoginInFlight.has(student)) return autoLoginInFlight.get(student);
 const task=(async()=>{
  if(!autoSmsAllowed(key,student)) return (student.loginSms={ok:false,status:"disabled",error:"এই শিক্ষার্থীর অটো SMS বন্ধ আছে"});
  const phones=autoSmsPhones(key,student,original); if(!phones.length)return (student.loginSms={ok:false,error:"সঠিক মোবাইল নম্বর নেই"});
  let result;
  for(const phone of phones){if(!autoSmsAllowed(key,student))break;const copy={};result=await smsLogin(copy,autoSmsText(key,student),log,[phone]);if(!result.ok)break;}
  return (student.loginSms=result || {ok:false,status:"disabled",error:"অটো SMS বন্ধ করা হয়েছে"});
 })();
 autoLoginInFlight.set(student,task);
 try{return await task;}finally{autoLoginInFlight.delete(student);}
}
const smsStudentLogin = (s,automatic=false) => automatic ? autoLoginSms("admission",s,[s.phone,s.guardianPhone],`ভর্তি — আইডি ${s.id}, PIN ••••`) : smsLogin(s, `${smsBrand()}: Admission complete. Student ID: ${s.id}, PIN: ${s.pin}. Use these to log in to the Student Panel. Do not share.`, `ভর্তি — আইডি ${s.id}, PIN ••••`, [s.phone,s.guardianPhone]);
// A saved contact replacement goes only to the new number, never the old recipient.
async function smsChangedStudentContact(student, previous) {
  const keys = ["phone", "guardianPhone", "fatherPhone", "motherPhone"];
  const added = [...new Set(keys.filter(key => phoneOf(student[key]) !== phoneOf(previous[key])).map(key => phoneOf(student[key])).filter(phone => /^01\d{9}$/.test(phone)))];
  if (!added.length || !autoSmsAllowed("admission", student)) return;
  for (const phone of added) {
    if (!autoSmsAllowed("admission", student)) break;
    student.loginSms = await smsLogin({}, autoSmsText("admission", student), `নম্বর পরিবর্তন — আইডি ${student.id}, PIN ••••`, [phone]);
    saveDb();
  }
}
const smsLearnerLogin = (l,automatic=false) => automatic ? autoLoginSms("onlineLogin",l,[l.phone],`অনলাইন কোর্স — ${l.phone}, PIN ••••`) : smsLogin(l, `${smsBrand()}: Online course login - Mobile: ${l.phone}, PIN: ${l.pin}. Do not share.`, `অনলাইন কোর্স — ${l.phone}, PIN ••••`, [l.phone]);
// ফলাফলের SMS: নম্বর, পাস / ফেল, মেধাক্রম। key বদলালে (নম্বর সংশোধন) আবার পাঠানো যায়; নম্বর বাকি থাকলে null
function resultSmsOf(ex, s) {
  const row = EC.results(ex).rows.find((r) => r.sid === s.id), arr = (ex.marks || {})[s.id] || [];
  const absent = (!row || row.absent) && arr.some((a) => EC.isAbsent(a));
  if (absent) return { key: "absent", text: `সম্মানিত অভিভাবক, ${s.name} ${ex.title} পরীক্ষায় অনুপস্থিত ছিল। — Shahin Sir` };
  if (!row || row.absent) return null;
  const n = (x) => (Math.round(x * 100) / 100).toLocaleString("bn-BD", { useGrouping: false });
  const res = row.pass ? `উত্তীর্ণ হয়েছে${row.rank ? `, মেধাক্রম ${n(row.rank)}` : ""}` : "অকৃতকার্য হয়েছে";
  return { key: `${row.total}|${row.pass}`, text: `সম্মানিত অভিভাবক, ${s.name} ${ex.title} পরীক্ষায় ${n(EC.fullOf(ex))}-এর মধ্যে ${n(row.total)} নম্বর পেয়ে ${res}। — Shahin Sir` };
}
const resultPhones = (s) => [...new Set([s.phone, s.guardianPhone].map(phoneOf).filter((n) => /^01\d{9}$/.test(n)))];
// SMS প্যানেল: ব্যাচ বা আইডি ধরে বাছা শিক্ষার্থীদের নিজের লেখা বার্তা, নয়তো কোনো পরীক্ষার ফলাফল।
// কোন নম্বরে: শিক্ষার্থী / অভিভাবক / দুটোতেই। লেখায় {নাম} {আইডি} {ব্যাচ} {সেশন} {প্রতিষ্ঠান} প্রত্যেকের নিজেরটা দিয়ে বদলায়।
// ফেরত: { text, phones, skip } — skip থাকলে এই শিক্ষার্থীকে পাঠানো হবে না (কারণসহ)
function smsPanelItem(b, s, batchOverride) {
  const to = ["student", "guardian"].includes(b.to) ? b.to : "both";
  const phones = [...new Set((to === "student" ? [s.phone] : to === "guardian" ? [s.guardianPhone] : [s.phone, s.guardianPhone]).map(phoneOf).filter((n) => /^01\d{9}$/.test(n)))];
  let text = "", got = false;
  if (b.mode === "result") {
    const ex = db.exams.find((e) => e.id === str(b.examId, 60));
    if (!ex) return { phones, skip: "পরীক্ষা বাছা হয়নি" };
    if (!(ex.studentIds || []).includes(s.id) && !(ex.marks || {})[s.id]) return { phones, skip: "এই পরীক্ষায় নেই" };
    if (!isPublishedFor(ex, s)) return { phones, skip: "ফলাফল প্রকাশ হয়নি" };
    const r = resultSmsOf(ex, s);
    if (!r) return { phones, skip: "নম্বর দেওয়া হয়নি" };
    text = r.text; got = ((ex.resultSms || {})[s.id] || {}).key === r.key;
    if (got && b.skipGot !== false) return { phones, text, got, skip: "আগেই পেয়েছে" };
  } else {
    const batch = batchOverride || db.batches.find((x) => x.id === s.batchId) || {};
    text = str(b.text, 1000).trim().replace(/\{নাম\}/g, s.name).replace(/\{আইডি\}/g, s.id).replace(/\{ব্যাচ\}/g, batch.name || "").replace(/\{সেশন\}/g, s.session || batch.session || "").replace(/\{প্রতিষ্ঠান\}/g, db.settings.name || smsBrand());
    if (!text) return { phones, skip: "বার্তা লেখা হয়নি" };
  }
  if (!phones.length) return { phones, text, got, skip: to === "guardian" ? "অভিভাবকের মোবাইল নেই" : to === "student" ? "শিক্ষার্থীর মোবাইল নেই" : "মোবাইল নেই" };
  return { phones, text, got, skip: "" };
}
// ---------- বই ও শিট: স্টক, বিক্রি (ছাড়, ফ্রি, বাকি), ওয়েবসাইট থেকে অনলাইন অর্ডার ----------
// স্টক বাড়ে "স্টক যোগ" থেকে (bookMoves-এ হিসাব), কমে বিক্রি থেকে; বিক্রি বাতিল হলে ফেরত আসে।
// বিক্রি: শিক্ষার্থী (আইডি) বা বাইরের ক্রেতা; ছাড় টাকায়, "ফ্রি" দিলে মোট ০; যা দেয়নি তা বাকি — পরে "টাকা জমা" দিয়ে শোধ।
const BD_GEO = {
  "ঢাকা": ["ঢাকা", "গাজীপুর", "নারায়ণগঞ্জ", "নরসিংদী", "মানিকগঞ্জ", "মুন্সিগঞ্জ", "ফরিদপুর", "গোপালগঞ্জ", "মাদারীপুর", "রাজবাড়ী", "শরীয়তপুর", "কিশোরগঞ্জ", "টাঙ্গাইল"],
  "চট্টগ্রাম": ["চট্টগ্রাম", "কক্সবাজার", "কুমিল্লা", "ব্রাহ্মণবাড়িয়া", "চাঁদপুর", "ফেনী", "লক্ষ্মীপুর", "নোয়াখালী", "খাগড়াছড়ি", "রাঙ্গামাটি", "বান্দরবান"],
  "রাজশাহী": ["রাজশাহী", "বগুড়া", "জয়পুরহাট", "নওগাঁ", "নাটোর", "চাঁপাইনবাবগঞ্জ", "পাবনা", "সিরাজগঞ্জ"],
  "খুলনা": ["খুলনা", "বাগেরহাট", "সাতক্ষীরা", "যশোর", "ঝিনাইদহ", "মাগুরা", "নড়াইল", "কুষ্টিয়া", "চুয়াডাঙ্গা", "মেহেরপুর"],
  "বরিশাল": ["বরিশাল", "বরগুনা", "ভোলা", "ঝালকাঠি", "পটুয়াখালী", "পিরোজপুর"],
  "সিলেট": ["সিলেট", "মৌলভীবাজার", "হবিগঞ্জ", "সুনামগঞ্জ"],
  "রংপুর": ["রংপুর", "দিনাজপুর", "গাইবান্ধা", "কুড়িগ্রাম", "লালমনিরহাট", "নীলফামারী", "পঞ্চগড়", "ঠাকুরগাঁও"],
  "ময়মনসিংহ": ["ময়মনসিংহ", "জামালপুর", "নেত্রকোণা", "শেরপুর"],
};
const BOOK_METHODS = ["নগদ (Cash)", "বিকাশ", "নগদ (Nagad)", "রকেট", "উপায়", "ব্যাংক", "ক্যাশ অন ডেলিভারি"];
const bookById = (id) => db.books.find((b) => b.id === id);
const salePaid = (s) => (s.payments || []).reduce((a, p) => a + num(p.amount), 0);
const saleDue = (s) => Math.max(0, num(s.total) - salePaid(s));
function studentBookAccount(studentId) {
  const items = db.bookSales.filter(s => s.studentId === studentId).map(s => ({
    id: s.id, saleNo: s.saleNo, date: s.date, free: !!s.free,
    lines: (s.lines || []).map(l => ({ title: l.title, kind: l.kind, qty: num(l.qty), price: num(l.price) })),
    subtotal: num(s.subtotal), discount: num(s.discount), delivery: num(s.delivery), total: num(s.total), paid: salePaid(s), due: saleDue(s),
    changeHeld:num(s.changeHeld),changeDue:Math.max(0,num(s.changeHeld)-(s.changeReturns||[]).reduce((n,r)=>n+num(r.amount),0)),changeReturns:(s.changeReturns||[]).map(r=>({date:r.date,amount:num(r.amount),method:r.method})),
    payments: (s.payments || []).map(p => ({ date: p.date, amount: num(p.amount), method: p.method })),
  })).sort((a,b) => String(b.date).localeCompare(String(a.date)) || num(b.saleNo)-num(a.saleNo));
  const linkedSales=new Set(db.bookSales.map(s=>s.id));
  const addPending=(b,type)=>{
    if(b.studentId!==studentId || b.status==="cancelled" || (b.saleId && linkedSales.has(b.saleId)))return;
    const paid=type==="booking"?num(b.advance):b.pay?.status==="paid"?num(b.pay.amount):0;
    const subtotal=(b.lines||[]).reduce((n,l)=>n+num(l.qty)*num(l.price),0);
    items.push({id:b.id,type,reference:(type==="booking"?"B":"#")+(b.bookingNo||b.orderNo),statusName:type==="booking"?({booked:"প্রি-বুকিং হয়েছে",ready:"বই প্রস্তুত",delivered:"ডেলিভারি হয়েছে"}[b.status]||"প্রি-বুকিং"):({new:"অর্ডার গ্রহণ হয়েছে",confirmed:"অর্ডার নিশ্চিত",shipped:"পাঠানো হয়েছে",delivered:"ডেলিভারি হয়েছে"}[b.status]||"অর্ডার"),paymentPending:type==="order"&&b.pay?.status==="submitted",date:b.date||String(b.createdAt||"").slice(0,10),free:false,lines:(b.lines||[]).map(l=>({title:l.title,kind:l.kind,qty:num(l.qty),price:num(l.price)})),subtotal,discount:0,delivery:num(b.delivery),total:num(b.total),paid,due:Math.max(0,num(b.total)-paid),payments:paid?[{date:b.date||b.pay?.date||String(b.createdAt||"").slice(0,10),amount:paid,method:b.method||({bkash:"বিকাশ",nagad:"নগদ (Nagad)",rocket:"রকেট",upay:"উপায়"}[b.pay?.method]||"বিকাশ")}]:[]});
  };
  (db.bookBookings||[]).forEach(b=>addPending(b,"booking"));
  (db.bookOrders||[]).forEach(b=>addPending(b,"order"));
  items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return { items, total: items.reduce((sum,s)=>sum+s.total,0), paid: items.reduce((sum,s)=>sum+s.paid,0), balance: items.reduce((sum,s)=>sum+s.due,0) };
}
const nextNo = (list, key, start) => list.reduce((m, x) => Math.max(m, x[key] || 0), start) + 1;
// ডেলিভারি চার্জ: নিজের জেলায় একটা, বাইরে আরেকটা; অফিস থেকে নিজে নিলে ০
const bookShip = () => { const s = db.settings.bookShip || {}; return { home: BD_GEO[s.homeDiv] && BD_GEO[s.homeDiv].includes(s.home) ? s.home : "ঢাকা", homeDiv: BD_GEO[s.homeDiv] ? s.homeDiv : "ঢাকা", inside: s.inside ?? 70, outside: s.outside ?? 130, pickup: s.pickup !== false, note: s.note || "" }; };
const shipCharge = (district, pickup) => { const s = bookShip(); return pickup && s.pickup ? 0 : district === s.home ? s.inside : s.outside; };
// জিনিসের তালিকা যাচাই: একই বই একবারই (পরিমাণ যোগ হয়), স্টকের বেশি নয়; দাম না দিলে বইয়ের দাম
function bookPaymentInput(body,preorder,total,ignoreId=""){
 const mode=["bkash","nagad","rocket","upay"].includes(body.paymentMode)?body.paymentMode:"cod";
 const label={bkash:"বিকাশ",nagad:"নগদ",rocket:"রকেট",upay:"উপায়"}[mode];
 if(preorder && mode==="cod")return {error:"প্রি-অর্ডারে সম্পূর্ণ টাকা অগ্রিম দিন"};
 if(mode==="cod")return {paymentMode:mode,pay:null};
 if(!str(db.settings[{bkash:"payBkash",nagad:"payNagad",rocket:"payRocket",upay:"payUpay"}[mode]],200))return {error:label+" পেমেন্ট এখনো চালু করা হয়নি। অফিসে যোগাযোগ করুন"};
 const sender=phoneOf(body.paymentSender),trxId=str(body.paymentTrxId,40).toUpperCase().replace(/\s+/g,"");
 if(!(mode==="rocket"?/^01\d{9,10}$/:/^01\d{9}$/).test(sender))return {error:"টাকা পাঠানোর মোবাইল নম্বরটি দিন"};
 if(!/^[A-Z0-9-]{4,40}$/.test(trxId))return {error:"সঠিক TrxID দিন"};
 if(!(total>0))return {error:"পেমেন্টের অঙ্ক সঠিক নয়"};
 if((db.bookOrders || []).some(o=>o.id!==ignoreId && o.pay?.status!=="rejected" && o.pay?.trxId===trxId)||(db.onlineApps || []).some(a=>a.pay?.trxId===trxId))return {error:"এই TrxID আগেই ব্যবহার করা হয়েছে"};
 return {paymentMode:mode,pay:{method:mode,status:"submitted",amount:total,sender,trxId,date:today(),submittedAt:new Date().toISOString()}};
}
function reviewBookOrderPayment(order,action){
 if(!["verifyPayment","rejectPayment"].includes(action)||order.pay?.status!=="submitted" || ["cancelled","delivered"].includes(order.status))return {error:"যাচাই করার মতো পেমেন্ট নেই"};
 if(Number(order.pay.amount)!==Number(order.total))return {error:"জমা ও অর্ডারের মোট টাকা মিলছে না"};
 order.pay.status=action==="verifyPayment"?"paid":"rejected";order.pay.reviewedAt=new Date().toISOString();return {ok:true};
}
function bookOffer(book){
 const regularPrice=Math.max(0,Number(book.price)||0), preorder=book.orderStage==="preorder" && Number.isFinite(Number(book.preorderPrice)) && Number(book.preorderPrice)>=0 && Number(book.preorderPrice)<regularPrice;
 return {preorder,regularPrice,price:preorder?Number(book.preorderPrice):regularPrice};
}
function bookLines(items, { listPrice = false, onlineOnly = false, allowOutOfStock = false } = {}) {
  const map = new Map();
  for (const it of Array.isArray(items) ? items.slice(0, 50) : []) {
    const b = bookById(str(it.bookId || it.id, 60)), qty = Math.floor(num(it.qty));
    if (!b || qty < 1) continue;
    if (onlineOnly && !(b.online && b.active !== false)) return { error: `"${b.title}" এখন অনলাইনে অর্ডার করা যায় না` };
    const offer=bookOffer(b);
    if(onlineOnly && it.expectedPrice!==undefined && Number(it.expectedPrice)!==offer.price)return {error:"বইয়ের দাম বদলেছে। পেজ রিফ্রেশ করে নতুন দাম দেখে আবার অর্ডার করুন"};
    const price = listPrice || it.price === undefined || it.price === "" ? offer.price : Math.max(0, Math.round(num(it.price)));
    const old = map.get(b.id);
    map.set(b.id, { bookId: b.id, title: b.title, titleEn: b.titleEn || "", kind: b.kind, preorder: onlineOnly && offer.preorder, regularPrice: offer.regularPrice, qty: (old ? old.qty : 0) + qty, price: old ? old.price : price });
  }
  const lines = [...map.values()];
  if (!lines.length) return { error: "অন্তত একটা বই / শিট আর পরিমাণ দিন" };
  for (const l of lines) { const b = bookById(l.bookId); if (!allowOutOfStock && !(onlineOnly && l.preorder) && num(b.stock) < l.qty) return { error: `"${b.title}" স্টকে আছে ${num(b.stock)}টি — ${l.qty}টি দেওয়া যাবে না` }; }
  return { lines };
}
const moveStock = (lines, sign) => lines.forEach((l) => { const b = bookById(l.bookId); if (b) b.stock = num(b.stock) + sign * l.qty; });
// নতুন বিক্রি (অফিস থেকে, বা অনলাইন অর্ডার নিশ্চিত করলে) — স্টক কমে, রসিদ নম্বর S1001…
function makeSale(b, extra = {}) {
  const buyerType = b.buyerType === "student" ? "student" : "outside";
  const st = buyerType === "student" ? db.students.find((s) => s.id === str(b.studentId, 40)) : null;
  if (buyerType === "student" && !st) return { error: "শিক্ষার্থীর আইডি ঠিক নেই" };
  const name = st ? st.name : str(b.name, 120), phone = st ? phoneOf(st.phone || st.guardianPhone) : phoneOf(b.phone);
  if (!name) return { error: "ক্রেতার নাম লিখুন" };
  if (phone && !/^01\d{9}$/.test(phone)) return { error: "মোবাইল নম্বর ঠিক নেই" };
  const L = bookLines(b.items, { listPrice: !!extra.listPrice });
  if (L.error) return L;
  const free = !!b.free, subtotal = L.lines.reduce((a, l) => a + l.qty * l.price, 0), delivery = Math.max(0, Math.round(num(b.delivery)));
  const discount = free ? subtotal : Math.min(subtotal, Math.max(0, Math.round(num(b.discount))));
  if(b.paid!==undefined && b.paid!=="" && (!Number.isFinite(Number(b.paid))||Number(b.paid)<0))return {error:"জমার পরিমাণ সঠিকভাবে দিন"};
  const total = free ? 0 : subtotal - discount + delivery, received=free?0:Math.max(0,Math.round(num(b.paid))),paid=Math.min(total,received);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today(), method = BOOK_METHODS.includes(b.method) ? b.method : BOOK_METHODS[0];
  const sale = { id: uid("bsl"), saleNo: nextNo(db.bookSales, "saleNo", 1000), date, buyerType, studentId: st ? st.id : "", name, phone, address: str(b.address, 300),
    lines: L.lines, subtotal, discount, delivery, total, free, method, note: str(b.note, 300), payments: paid ? [{ id: uid("bpy"), date, amount: paid, method }] : [], createdAt: new Date().toISOString(), ...extra.fields };
  if(received>paid){sale.changeHeld=received-paid;sale.changeReturns=[];}
  moveStock(L.lines, -1);
  db.bookSales.push(sale);
  return { sale };
}
// অনলাইন অর্ডারের কাজ (অ্যাডমিন ও মডারেটর একই নিয়মে); by = কে করলেন
function bookOrderAction(o, b, act, by = {}) {
  let sale = o.saleId && db.bookSales.find((x) => x.id === o.saleId);
  const ensureSale = () => {
    if (sale) return "";
    if((["bkash","nagad","rocket","upay"].includes(o.paymentMode) || o.preorder) && o.pay?.status!=="paid")return "পেমেন্ট আগে যাচাই করে অনুমোদন করুন";
    if(o.pay?.status==="paid" && Number(b.discount)>0)return "পরিশোধিত অর্ডারে এখন অতিরিক্ত ছাড় দেওয়া যাবে না";
    const r = makeSale({ buyerType: o.studentId ? "student" : "outside", studentId: o.studentId, name: o.name, phone: o.phone, address: o.pickup ? "অফিস থেকে নেবে" : [o.address, o.area, o.district, o.division].filter(Boolean).join(", "),
      items: o.lines.map((l) => ({ bookId: l.bookId, qty: l.qty, price: l.price })), delivery: o.delivery, discount: Math.round(num(b.discount)), method: o.pay?.status==="paid"?({bkash:"বিকাশ",nagad:"নগদ (Nagad)",rocket:"রকেট",upay:"উপায়"}[o.pay.method]||"বিকাশ"):"ক্যাশ অন ডেলিভারি", note: `অনলাইন অর্ডার #${o.orderNo}` }, { fields: { orderId: o.id, ...by } });
    if (r.error) return r.error;
    sale = r.sale;
    if(o.pay?.status==="paid")sale.payments.push({id:uid("bpy"),date:o.pay.date || o.pay.submittedAt.slice(0,10),amount:o.pay.amount,method:({bkash:"বিকাশ",nagad:"নগদ (Nagad)",rocket:"রকেট",upay:"উপায়"}[o.pay.method]||"বিকাশ"),trxId:o.pay.trxId});
    o.saleId = sale.id; return "";
  };
  if(["verifyPayment","rejectPayment"].includes(act)){const result=reviewBookOrderPayment(o,act);if(result.error)return result;}
  else if (act === "confirm" || act === "ship") { const e = ensureSale(); if (e) return { error: e }; o.status = act === "ship" ? "shipped" : "confirmed"; if(act==="ship")o.shippedAt=new Date().toISOString(); }
  else if (act === "deliver") {
    const e = ensureSale(); if (e) return { error: e };
    const due = saleDue(sale);
    if (due && b.paid !== false) sale.payments.push({ id: uid("bpy"), date: today(), amount: due, method: BOOK_METHODS.includes(b.method) ? b.method : "ক্যাশ অন ডেলিভারি" });
    if(o.status!=="delivered")o.deliveredAt=new Date().toISOString();
    o.status = "delivered";
  } else if(act==="refundPayment"){
    if(o.pay?.status!=="paid" || o.status==="delivered")return {error:"এই পেমেন্ট ফেরতের হিসাব করা যাবে না"};
    if(sale && salePaid(sale)>o.pay.amount)return {error:"বিক্রিতে আরও জমা আছে। আগে বিক্রির হিসাব মিলিয়ে নিন"};
    if(sale){dropSale(sale);o.saleId="";}
    o.pay.status="refunded";o.pay.refundAmount=o.pay.amount;o.pay.refundedAt=new Date().toISOString();o.status="cancelled";
  } else if (act === "cancel") {
    if(o.pay?.status==="paid")return {error:"অগ্রিম পেমেন্ট আছে। টাকা ফেরত দিয়ে ফেরতের বোতামে হিসাব রাখুন"};
    if (sale && salePaid(sale)) return { error: "এই অর্ডারের টাকা জমা হয়ে গেছে — আগে বিক্রির খাতা থেকে হিসাব ঠিক করুন" };
    if (sale) { dropSale(sale); o.saleId = ""; }
    o.status = "cancelled";
  } else if (act === "reopen") o.status = o.saleId ? "confirmed" : "new";
  else return { error: "কী করবেন বোঝা যায়নি" };
  if (str(b.adminNote, 300)) o.adminNote = str(b.adminNote, 300);
  o.updatedAt = new Date().toISOString();
  return { item: o };
}
// বিক্রির বাকি টাকা জমা
function payBookSale(sale, b, by = {}) {
  const amount = Math.round(num(b.amount)), due = saleDue(sale);
  if (amount <= 0) return { error: "টাকার পরিমাণ দিন" };
  if (amount > due) return { error: `বাকি আছে ৳${due} — এর বেশি জমা নেওয়া যাবে না` };
  sale.payments.push({ id: uid("bpy"), date: /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today(), amount, method: BOOK_METHODS.includes(b.method) ? b.method : BOOK_METHODS[0], ...by });
  return { item: sale };
}
function dropSale(sale) {
  moveStock(sale.lines, +1);
  db.bookSales = db.bookSales.filter((x) => x.id !== sale.id);
}

function createBookBooking(b, persist = true) {
 const student = b.studentId ? db.students.find(s => s.id === str(b.studentId,40)) : null;
 if (b.studentId && !student) return {error:"শিক্ষার্থীর আইডি ঠিক নেই"};
 const name=student ? student.name : str(b.name,120), phone=student ? phoneOf(student.phone || student.guardianPhone) : phoneOf(b.phone);
 if (!name) return {error:"ক্রেতার নাম দিন"};
 if (phone && !/^01\d{9}$/.test(phone)) return {error:"মোবাইল নম্বর ঠিক নেই"};
 for(const line of b.items || []) if(line.price!==undefined && line.price!=="" && (!Number.isFinite(Number(line.price))||Number(line.price)<0))return {error:"দাম সঠিকভাবে দিন"};
 const result=bookLines(b.items,{allowOutOfStock:true});if(result.error)return result;
 const total=result.lines.reduce((n,l)=>n+l.qty*l.price,0), advance=Number(b.advance || 0);
 if(!Number.isFinite(advance)||advance<0||advance>total)return {error:"অগ্রিম শূন্য থেকে মোট দামের মধ্যে দিন"};
 const item={id:uid("bbk"),bookingNo:nextNo(db.bookBookings,"bookingNo",1000),studentId:student?.id || "",buyerType:student?"student":"outside",name,phone,lines:result.lines,total,advance,method:BOOK_METHODS.includes(b.method)?b.method:BOOK_METHODS[0],date:today(),note:str(b.note,300),status:"booked",createdAt:new Date().toISOString()};
 if(b.date){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||Number.isNaN(Date.parse(b.date)))return {error:"সঠিক তারিখ দিন"};item.date=b.date;}
 if(persist) db.bookBookings.push(item);return {item};
}
async function smsBookBooking(item,key,sale=null, retry=false) {
 if(!smsOn() || !autoSmsAllowed(key,null))return {error:"SMS সার্ভিস বা এই অটো SMS বন্ধ আছে"};
 item.smsNotifications ||= {};
 if(item.smsNotifications[key] && !retry)return;
 const student=item.studentId && db.students.find(s=>s.id===item.studentId);
 const phone=[student?.phone,student?.guardianPhone,item.phone].map(phoneOf).find(n=>/^01\d{9}$/.test(n));
 const record={at:new Date().toISOString(),phone:phone || "",status:"sending"};
 item.smsNotifications[key]=record;
 const paid=sale?(sale.payments || []).reduce((n,p)=>n+Number(p.amount || 0),0):item.advance;
 const vars={"নাম":item.name,"আইডি":item.studentId || "","বুকিং":"B"+item.bookingNo,"বই":item.lines.map(l=>(l.titleEn || (db.books || []).find(b=>b.id===l.bookId)?.titleEn || l.title)+" x "+l.qty).join(", "),"পরিমাণ":item.lines.reduce((n,l)=>n+l.qty,0),"মোট":item.total,"জমা":paid,"বাকি":Math.max(0,item.total-paid),"তারিখ":item.date};
 try {
  saveDb();
  if(!phone){record.status="failed";record.error="সঠিক মোবাইল নম্বর নেই";}
  else {const result=await sendSms(phone,autoSmsText(key,student || item,vars),"বুকিং B"+item.bookingNo,key==="bookBooking"?"BookBooking":"BookDelivery",()=>autoSmsAllowed(key,null));record.status=result.status;record.ok=result.status==="submitted";}
 }catch(error){record.status=error.smsStatus || "failed";record.error=error.message;}
 try{saveDb();}catch(error){console.error("Booking SMS status:",error.message);}
}
function updateBookBooking(item,b) {
 const action=b.action;
 if(action==="refund") {
  if(item.status!=="cancelled"||!item.advance||item.refundedAt)return {error:"ফেরত দেওয়ার মতো অগ্রিম নেই"};
  item.refundedAt=new Date().toISOString();item.refundAmount=item.advance;return {item};
 }
 if(["delivered","cancelled"].includes(item.status))return {error:"এই বুকিং ইতিমধ্যে সম্পন্ন বা বাতিল হয়েছে"};
 if(action==="edit") {
  if(Number(b.revision)!==Number(item.revision || 0))return {error:"বুকিং বদলেছে। রিফ্রেশ করে আবার খুলুন"};
  const reason=str(b.reason,300);if(!reason)return {error:"সংশোধনের কারণ দিন"};
  const result=createBookBooking(b,false);if(result.error)return result;
  const keys=["studentId","buyerType","name","phone","lines","total","advance","method","date","note"];
  const before=Object.fromEntries(keys.map(key=>[key,item[key]])), after=Object.fromEntries(keys.map(key=>[key,result.item[key]]));
  const changed=keys.filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key]));
  if(!changed.length)return {item};
  item.editHistory=[...(item.editHistory || []),{at:new Date().toISOString(),reason,before,after,changed}];
  Object.assign(item,after,{revision:Number(item.revision || 0)+1,updatedAt:new Date().toISOString()});return {item};
 }
 if(action==="ready"){item.status="ready";return {item};}
 if(action==="cancel"){item.status="cancelled";item.cancelledAt=new Date().toISOString();return {item};}
 if(action!=="deliver")return {error:"সঠিক কাজ বেছে নিন"};
 const amount=Number(b.amount || 0),due=item.total-item.advance;
 if(!Number.isFinite(amount)||amount<0||amount>due)return {error:"বাকি টাকার চেয়ে বেশি জমা নেওয়া যাবে না"};
 const result=makeSale({buyerType:item.buyerType,studentId:item.studentId,name:item.name,phone:item.phone,items:item.lines,paid:0,date:today(),method:item.method,note:item.note},{fields:{bookingId:item.id}});
 if(result.error)return result;
 result.sale.payments=[...(item.advance?[{id:uid("bpy"),date:item.date,amount:item.advance,method:item.method,bookingAdvance:true}]:[]),...(amount?[{id:uid("bpy"),date:today(),amount,method:BOOK_METHODS.includes(b.method)?b.method:BOOK_METHODS[0]}]:[])];
 item.status="delivered";item.saleId=result.sale.id;item.deliveredAt=new Date().toISOString();return {item,sale:result.sale};
}
const BOOK_STATUS = { new: "নতুন", confirmed: "নিশ্চিত", shipped: "পাঠানো হয়েছে", delivered: "পৌঁছেছে", cancelled: "বাতিল" };
const bookHits = new Map();
const otpKey = (phone, purpose) => purpose + ":" + phone;
function otpCheck(phone, purpose, code) {
  const k = otpKey(phone, purpose), o = otps.get(k);
  if (!o || o.exp < Date.now()) return "কোডের মেয়াদ শেষ — নতুন কোড নিন";
  if (o.tries >= 5) { otps.delete(k); return "অনেকবার ভুল হয়েছে — নতুন কোড নিন"; }
  if (!sameHash(hashPassword(str(code, 10), o.salt), o.hash)) { o.tries++; return "কোড মেলেনি"; }
  otps.delete(k); return "";
}
// ---------- প্রতিদিন শিখি (Daily Learning) — সবার জন্য ফ্রি, লগইন লাগে না ----------
// প্রকাশিত আর প্রকাশের তারিখ আজ বা আগের পোস্টই শুধু দেখা যায় (সামনের তারিখ দিলে সেদিন নিজে থেকে দেখা দেয়); খসড়া কখনো না
const DAILY_CATS = ["bangla", "ict", "gk", "english", "fact", "brain"];
// ---------- সাজানো লেখা (MS Word-এর মতো) — শুধু নিরাপদ ট্যাগ ও স্টাইল রাখা হয়; বাকি সব বাদ ----------
const RICH_TAGS = { b: "b", strong: "b", i: "i", em: "i", u: "u", s: "s", strike: "s", del: "s", span: "span", font: "span", p: "p", div: "p", h1: "h2", h2: "h2", h3: "h3", h4: "h3", ul: "ul", ol: "ol", li: "li", blockquote: "blockquote", br: "br", hr: "hr" };
function richStyle(raw) {
  const out = [];
  for (const part of String(raw || "").split(";")) {
    const i = part.indexOf(":"); if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase(), v = part.slice(i + 1).trim().toLowerCase();
    if ((k === "color" || k === "background-color") && /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*[\d.]+\s*)?\)|[a-z]{3,20})$/.test(v)) out.push(k + ":" + v);
    else if (k === "font-size" && (/^\d{1,3}(\.\d+)?(px|em|rem|%)$/.test(v) || /^(x-small|small|medium|large|x-large|xx-large|xxx-large)$/.test(v))) out.push(k + ":" + (v === "xxx-large" ? "32px" : v));
    else if (k === "text-align" && /^(left|right|center|justify)$/.test(v)) out.push(k + ":" + v);
    else if (k === "font-weight" && /^(bold|normal|[1-9]00)$/.test(v)) out.push(k + ":" + v);
    else if (k === "font-style" && /^(italic|normal)$/.test(v)) out.push(k + ":" + v);
    else if ((k === "text-decoration" || k === "text-decoration-line") && /^(underline|line-through|none)( (underline|line-through))?$/.test(v)) out.push("text-decoration:" + v);
  }
  return out.join(";");
}
function cleanRichHtml(input, max = 40000) {
  let src = String(input || "").slice(0, max * 2).replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|iframe|object|embed|svg|math|template|textarea|title)\b[\s\S]*?<\/\1\s*>/gi, "");
  const out = [], stack = [], re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  const text = (t) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/&(?!(?:[a-zA-Z]{2,10}|#\d{1,6});)/g, "&amp;");
  let last = 0, m;
  while ((m = re.exec(src))) {
    out.push(text(src.slice(last, m.index))); last = re.lastIndex;
    const tag = RICH_TAGS[m[2].toLowerCase()]; if (!tag) continue;
    if (m[1]) { const k = stack.lastIndexOf(tag); if (k >= 0) while (stack.length > k) out.push("</" + stack.pop() + ">"); continue; }
    if (tag === "br" || tag === "hr") { out.push("<" + tag + ">"); continue; }
    if (stack.length >= 20) continue;
    const sm = m[3].match(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i), style = sm ? richStyle(sm[1] ?? sm[2]) : "";
    out.push("<" + tag + (style ? ' style="' + style + '"' : "") + ">"); stack.push(tag);
  }
  out.push(text(src.slice(last)));
  while (stack.length) out.push("</" + stack.pop() + ">");
  const html = out.join("").trim();
  return !html.replace(/<(?!hr)[^>]*>|&nbsp;|\s/g, "") && !/<hr/.test(html) ? "" : html.slice(0, max);
}
function richToText(html) {
  return String(html || "").replace(/<\/(p|h2|h3|li|blockquote)>|<br>|<hr>/g, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
const dailyBody = (b) => { const bodyHtml = cleanRichHtml(b.bodyHtml); return { bodyHtml, body: bodyHtml ? richToText(bodyHtml).slice(0, 20000) : str(b.body, 20000) }; };
const dailyLive = () => db.daily.filter((d) => d.status !== "draft" && d.title && (d.date || "") <= today()).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
const dailyCard = (d) => ({ id: d.id, category: d.category, title: d.title, date: d.date, excerpt: String(d.body || "").replace(/\s+/g, " ").slice(0, 180), img: d.image ? `/api/dimage/${d.id}/image?v=${d.image.v}` : "", quiz: (d.quiz || []).length });
// ---------- প্রশ্নোত্তর বক্স (মূল পাতার "প্রশ্ন ও উত্তর") ----------
// যে কেউ লেখা + ছবি + ভয়েস দিয়ে প্রশ্ন করে; শিক্ষক অ্যাডমিন থেকে লেখা / ছবি / অডিও / ভিডিও (বা YouTube) মিলিয়ে উত্তর দেন।
// প্রশ্ন আর উত্তর শুধু প্রশ্নকারী নিজের অ্যাকাউন্টে ("আমার প্রশ্ন") দেখে; সবার জন্য খোলা নয়।
const QNA_KINDS = { "q-image": "image", "q-audio": "audio", "a-image": "image", "a-audio": "audio", "a-video": "video" };
const QNA_TYPES = {
  image: { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" },
  audio: { "audio/webm": ".weba", "audio/ogg": ".ogg", "audio/mpeg": ".mp3", "audio/mp4": ".m4a", "audio/x-m4a": ".m4a", "audio/aac": ".aac", "audio/wav": ".wav", "audio/x-wav": ".wav" },
  video: { "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov" },
};
const QNA_MIME = Object.fromEntries(Object.values(QNA_TYPES).flatMap((t) => Object.entries(t).map(([mime, ext]) => [ext, mime])));
const QNA_LIMIT = { image: 8 * 1024 * 1024, audio: 15 * 1024 * 1024, video: 300 * 1024 * 1024 };
const qnaFile = (q, kind) => (q.files && q.files[kind] ? path.join(QNA, `${String(q.id).replace(/[^\w-]/g, "")}-${kind}${q.files[kind].ext}`) : "");
const qnaUrl = (base, q, kind) => (q.files && q.files[kind] ? `${base}/${q.id}/${kind}?v=${q.files[kind].v}` : "");
const qnaPublic = (q) => ({
  id: q.id, name: q.name || "", text: q.text, date: q.date, img: qnaUrl("/api/qna", q, "q-image"), audio: qnaUrl("/api/qna", q, "q-audio"),
  answer: { text: q.answer || "", img: qnaUrl("/api/qna", q, "a-image"), audio: qnaUrl("/api/qna", q, "a-audio"), video: qnaUrl("/api/qna", q, "a-video"), yt: q.yt || "", by: q.answeredBy || "", at: q.answeredAt || "" },
});
// প্রশ্ন আর উত্তর শুধু প্রশ্নকারী নিজে দেখে (অতিথি অ্যাকাউন্ট বা শিক্ষার্থী লগইন মিলিয়ে) — ওয়েবসাইটে সবার জন্য দেখানো হয় না
const qnaAsker = (req) => { const g = guestOf(req); if (g) return { guestId: g.id }; const s = getLogin(req, "student"); return s ? { studentId: s.sid } : null; };
const qnaOwns = (who, q) => !!(who && q && ((who.guestId && q.guestId === who.guestId) || (who.studentId && q.studentId === who.studentId)));
const ytId = (v) => { const s = str(v, 300); const m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : /^[\w-]{11}$/.test(s) ? s : ""; };
// ফাইল জমা: Content-Type দেখে ধরন ঠিক করা, আগের ফাইল থাকলে বদলে দেওয়া
async function qnaSaveFile(req, q, kind) {
  const group = QNA_KINDS[kind], mime = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase(), ext = QNA_TYPES[group][mime];
  if (!ext) throw Object.assign(new Error(group === "image" ? "শুধু JPG, PNG, WEBP বা GIF ছবি দিন" : group === "audio" ? "এই ধরনের অডিও চলবে না — MP3, M4A, WEBM বা OGG দিন" : "শুধু MP4, WEBM বা MOV ভিডিও দিন"), { code: 400 });
  const old = qnaFile(q, kind), file = path.join(QNA, `${String(q.id).replace(/[^\w-]/g, "")}-${kind}${ext}`);
  const size = await saveUpload(req, file, QNA_LIMIT[group]).catch((e) => { throw Object.assign(new Error(e.message === "too large" ? `ফাইল অনেক বড় — ${QNA_LIMIT[group] / 1024 / 1024} MB-এর মধ্যে দিন` : "ফাইল জমা হয়নি, আবার চেষ্টা করুন"), { code: 400 }); });
  if (old && old !== file) dropFile(old);
  q.files = { ...(q.files || {}), [kind]: { ext, size, v: Date.now() } };
}
function qnaSendFile(req, res, q, kind) {
  const f = q && qnaFile(q, kind);
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const type = QNA_MIME[q.files[kind].ext] || "application/octet-stream";
  if (QNA_KINDS[kind] !== "image") return sendVideo(req, res, f, type); // অডিও / ভিডিও — সামনে-পিছনে টানা যায়
  res.writeHead(200, { "Content-Type": type, "Content-Length": fs.statSync(f).size, "Cache-Control": "private, max-age=3600" });
  fs.createReadStream(f).pipe(res);
}
const qnaHits = new Map(); // একই জায়গা থেকে ঘণ্টায় ৬টার বেশি প্রশ্ন নয়
// ---------- 🎬 ফ্রি ক্লাস ও অনলাইন কোর্স ----------
// প্রতিটা ভিডিও: YouTube লিংক (source "youtube", yt = ভিডিও আইডি) অথবা আপলোড করা ফাইল (source "file", file = { ext, size, v })।
// কোর্স: access "free" = ভর্তির ফর্ম দিলেই ক্লাস খোলে; "approval" = অ্যাডমিন অনুমোদন দিলে খোলে (টাকার কোর্স)।
// শিক্ষার্থী (learner) মোবাইল + ৪ সংখ্যার PIN দিয়ে ঢোকে; এক অ্যাকাউন্টে যত কোর্স।
const VIDEO_TYPES = { ".mp4": "video/mp4", ".webm": "video/webm", ".m4v": "video/mp4", ".mov": "video/quicktime" };
const videoPath = (key, f) => (f ? path.join(VIDEOS, `${String(key).replace(/[^\w-]/g, "")}${f.ext}`) : "");
const fcVideoKey = (c) => `fc-${c.id}`, lessonKey = (c, l) => `oc-${c.id}-${l.id}`, modLessonKey = (c, l) => `cm-${c.id}-${l.id}`; // cm = কোর্স মডিউলের রেকর্ড ক্লাস
const dropFile = (f) => { if (f) try { fs.unlinkSync(f); } catch {} };
// বড় ভিডিও মেমোরিতে না রেখে সরাসরি ফাইলে লেখা; limit পার হলে থামিয়ে মুছে দেয়
function saveUpload(req, file, limit) {
  return new Promise((resolve, reject) => {
    const tmp = file + ".part", out = fs.createWriteStream(tmp); let size = 0, bad = false;
    req.on("data", (c) => { size += c.length; if (size > limit && !bad) { bad = true; req.unpipe(out); out.destroy(); dropFile(tmp); reject(new Error("too large")); } });
    req.pipe(out);
    out.on("finish", () => { if (bad) return; try { fs.renameSync(tmp, file); resolve(size); } catch (e) { dropFile(tmp); reject(e); } });
    out.on("error", (e) => { dropFile(tmp); reject(e); });
    req.on("error", (e) => { bad = true; req.unpipe(out); out.destroy(); dropFile(tmp); reject(e); });
  });
}
// ভিডিও পাঠানো (Range সহ — সামনে-পিছনে টানা যায়)
function sendVideo(req, res, file, type) {
  if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size, rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (rg) {
    const start = rg[1] ? Number(rg[1]) : Math.max(0, size - Number(rg[2])), end = rg[1] && rg[2] ? Math.min(Number(rg[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { "Content-Range": `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Cache-Control": "private, max-age=3600" });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": size, "Cache-Control": "private, max-age=3600" });
  fs.createReadStream(file).pipe(res);
}
const videoOf = (x, src) => (x.source === "file" ? (x.file ? { type: "file", src } : null) : x.yt ? { type: "youtube", yt: x.yt } : null);
const thumbOf = (col, x) => (x.image ? `/api/${IMG_COLS[col].url}/${x.id}/image?v=${x.image.v}` : x.source !== "file" && x.yt ? `https://i.ytimg.com/vi/${x.yt}/hqdefault.jpg` : "");
const liveFree = () => db.freeClasses.filter((c) => c.active && (c.yt || c.file)).sort(byOrder)
  .map((c) => ({ id: c.id, title: c.title, subject: c.subject, thumb: thumbOf("freeClasses", c), video: videoOf(c, `/api/freeclass/${c.id}/video?v=${c.file && c.file.v}`) }));
const courseCard = (c) => ({
  id: c.id, title: c.title, subtitle: c.subtitle, duration: c.duration, price: c.price, salePrice: c.salePrice, access: c.access, features: c.features || [],
  cover: c.image ? `/api/ocourse/${c.id}/image?v=${c.image.v}` : "", lessons: (c.lessons || []).length, enrolled: db.ocEnrolls.filter((e) => e.courseId === c.id).length,
});
const liveCourses = () => db.onlineCourses.filter((c) => c.active).sort(byOrder).map(courseCard);
const learnerOf = (req, res) => { const s = getLogin(req, "learner", res); return s && db.learners.find((x) => x.id === s.sid); };
const enrollOf = (learner, courseId) => learner && db.ocEnrolls.find((e) => e.learnerId === learner.id && e.courseId === courseId);
function addReg(h, info, source, studentId) {
  const student=studentId?db.students.find(s=>s.id===studentId):talentOwnStudent(h,info);
  if(student&&!talentSessionAllowed(h,student.session))throw Error('এই সেশনের শিক্ষার্থী এই ট্যালেন্ট হান্টে অংশ নিতে পারবে না');
  const session=student?.session||str(info.session,20);
  if(talentSessions(h).length&&!talentSessionAllowed(h,session))throw Error('ট্যালেন্ট হান্টের নির্ধারিত সেশন বেছে নিন');
  if(student&&regsOf(h.id).some(r=>String(r.roll)===String(student.id)))throw Error('এই শিক্ষার্থীর আইডিতে আগেই রেজিস্ট্রেশন আছে');
  const roll=student?String(student.id):nextRoll(h);
  const r = { id: uid("thr"), huntId: h.id, roll, session, name: str(info.name, 120), phone: phoneOf(info.phone), klass: str(info.klass, 60), college: str(info.college, 150), course: str(info.course, 120), source, studentId: student?.id || "", marks: {}, absent: false, createdAt: new Date().toISOString() };
  db.thRegs.push(r);
  return r;
}
// কুইজ শুরু / জমা / উত্তর দেখা — ব্যাচের শিক্ষার্থী আর অনলাইন শিক্ষার্থী দুজনের জন্য একই নিয়ম
async function quizAction(req, res, act, m, url, sid, allowed) {
  const b = m === "POST" ? await readBody(req) : { id: url.searchParams.get("id") };
  const q = db.quizzes.find((x) => x.id === str(b.id, 60));
  if (!q || !allowed(q)) return send(res, 404, { error: "কুইজ পাওয়া যায়নি" });
  q.attempts ||= {};
  const mine = (q.attempts[sid] ||= []);
  if (act === "start" && m === "POST") {
    let at = openAttempt(q, sid);
    if (!at) {
      const st = quizState(q);
      if (st === "upcoming") return send(res, 400, { error: `কুইজ এখনো শুরু হয়নি — খুলবে ${q.opensAt.replace("T", " ")}` });
      if (st === "closed") return send(res, 400, { error: "কুইজের সময় শেষ" });
      if (mine.length >= q.attemptsAllowed) return send(res, 400, { error: "এই কুইজ যতবার দেওয়া যায়, দেওয়া হয়ে গেছে" });
      const order = q.questions.map((x) => x.id);
      if (q.shuffle) for (let i = order.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
      at = { no: mine.length + 1, startedMs: Date.now(), startedAt: new Date().toISOString(), order };
      mine.push(at);
      saveDb();
    }
    const byId = new Map(q.questions.map((x) => [x.id, x]));
    return send(res, 200, {
      title: q.title, duration: q.duration, mark: q.mark, negative: q.negative, negValue: q.negValue, attemptNo: at.no, endsAt: at.startedMs + q.duration * 60000, now: Date.now(),
      questions: at.order.map((id) => byId.get(id)).filter(Boolean).map(({ id, text, options }) => ({ id, text, options })),
    });
  }
  const review = (ans) => q.questions.map(({ id, text, options, correct, explain }) => ({ id, text, options, correct, explain, your: ans && ans[id] !== undefined ? Number(ans[id]) : null }));
  if (act === "submit" && m === "POST") {
    const at = mine.find((a) => a.no === b.attemptNo);
    if (!at || at.submittedAt) return send(res, 409, { error: "এই চেষ্টা চলমান নেই — কুইজের তালিকা আবার খুলুন" });
    if (Date.now() >= at.startedMs + q.duration * 60000 + QUIZ_GRACE_MS) return send(res, 410, { error: "উত্তর জমা দেওয়ার সময় শেষ — এই চেষ্টা গণনা করা হয়েছে" });
    const answers = {};
    for (const [k, v] of Object.entries(b.answers && typeof b.answers === "object" ? b.answers : {})) if (q.questions.some((x) => x.id === k) && v !== null && v !== "") answers[k] = Math.floor(num(v));
    const late = false; // সময়সীমার বাইরের জমা উপরে প্রত্যাখ্যান করা হয়েছে
    Object.assign(at, { answers, submittedAt: new Date().toISOString(), late, ...scoreQuiz(q, answers) });
    saveDb();
    const { no, score, full, correct, wrong, skipped } = at;
    return send(res, 200, { ok: true, result: { no, score, full, correct, wrong, skipped, late }, review: q.showAnswers ? review(answers) : null });
  }
  if (act === "review" && m === "GET") {
    const last = [...mine].reverse().find((a) => a.submittedAt);
    if (!last) return send(res, 400, { error: "আগে কুইজটা দাও" });
    if (!q.showAnswers) return send(res, 403, { error: "এই কুইজের উত্তর দেখানো বন্ধ রাখা হয়েছে" });
    return send(res, 200, { title: q.title, result: (({ no, score, full, correct, wrong, skipped }) => ({ no, score, full, correct, wrong, skipped }))(last), review: review(last.answers) });
  }
  return send(res, 404, { error: "পাওয়া যায়নি" });
}

// পরীক্ষার রুটিন: তারিখ দেওয়া সব পরীক্ষা, ব্যাচ ধরে (পরে ভর্তি হলেও দেখে); নম্বর থাকে না। Chapter Final-এর প্রতিবারের তারিখ আলাদা সারি
function scheduleFor(s) {
  const mine = (e) => (e.studentIds || []).includes(s.id) || (e.marks && e.marks[s.id]) || ((!e.session || e.session === s.session) && ((e.batchIds || []).length ? e.batchIds.includes(s.batchId) : !(e.studentIds || []).length));
  return db.exams.filter(mine).flatMap((e) => {
    const dates = e.type === "chapter" && (e.attemptDates || []).some(Boolean) ? e.attemptDates.map((date, i) => i === 0 ? e.batchDates?.[s.batchId] || date : date) : [e.batchDates?.[s.batchId] || e.date];
    return dates.map((date, i) => ({ date, attempt: dates.length > 1 ? i : -1 })).filter((x) => x.date)
      .map((x) => ({ id: e.id, type: e.type, title: e.title, date: x.date, attempt: x.attempt, time: e.batchTimes?.[s.batchId] || e.time, chapter: e.chapter, syllabus: e.syllabus, full: EC.fullOf(e), cq: EC.parts(e).filter(p => p.part === "cq").reduce((n, p) => n + p.full, 0), mcq: EC.parts(e).filter(p => p.part === "mcq").reduce((n, p) => n + p.full, 0) }));
  }).sort((a, b) => a.date.localeCompare(b.date));
}
const routineForStudent = (r, s) => !!r.pdf && (!r.session || r.session === s.session) && (!(r.batchIds || []).length || r.batchIds.includes(s.batchId));
function sendExamRoutine(res, r, url) {
  const f = r && r.pdf ? examRoutineFile(r) : "";
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": fs.statSync(f).size, "Cache-Control": "private, max-age=3600", "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(r.pdf.name)}` });
  fs.createReadStream(f).pipe(res);
}
// ফলাফল প্রকাশ না হওয়া পর্যন্ত নম্বর, মেধাক্রম আর খাতা পাঠানো হয় না — শুধু সময়সূচি আর প্রশ্ন / উত্তরপত্র
function resultsFor(s) {
  return db.exams
    .filter((e) => (e.studentIds || []).includes(s.id) || (e.marks && e.marks[s.id]))
    .map((e) => {
      if (!isPublishedFor(e, s)) {
        const docs = db.docs.filter((d) => d.examId === e.id && d.category !== "script")
          .map(({ id, category, title, note, kind, url, file, attempt, createdAt }) => ({ id, category, title, note, kind, url: kind === "link" || kind === "youtube" ? url : "", fileName: file ? file.name : "", size: file ? file.size : 0, attempt, createdAt }));
        return { id: e.id, type: e.type, title: e.title, date: e.batchDates?.[s.batchId] || e.date, attemptDates: (e.attemptDates || []).map((date, i) => i === 0 ? e.batchDates?.[s.batchId] || date : date), time: e.batchTimes?.[s.batchId] || e.time, chapter: e.chapter, syllabus: e.syllabus, mode: e.mode, subjects: e.subjects, full: EC.fullOf(e), attempts: EC.attemptsOf(e), published: false, myMarks: [], me: { absent: true, pending: true }, docs };
      }
      const R = EC.results(e), me = R.rows.find((r) => r.sid === s.id) || EC.studentResult(e, s.id);
      // ব্যাচের ভেতরে অবস্থান: একই ব্যাচের পাস করা শিক্ষার্থীদের মধ্যে মোট নম্বর ধরে (সমান হলে একই)
      const bRows = R.rows.filter((r) => !r.absent && r.pass && (db.students.find((x) => x.id === r.sid) || {}).batchId === s.batchId).sort((a, b) => b.total - a.total);
      const bi = bRows.findIndex((r) => r.sid === s.id), batchRank = bi < 0 ? null : bRows.findIndex((r) => r.total === bRows[bi].total) + 1;
      const docs = db.docs.filter((d) => d.examId === e.id && (d.category !== "script" || d.studentId === s.id))
        .map(({ id, category, title, note, kind, url, file, attempt, createdAt }) => ({ id, category, title, note, kind, url: kind === "link" || kind === "youtube" ? url : "", fileName: file ? file.name : "", size: file ? file.size : 0, attempt, createdAt }));
      return {
        id: e.id, type: e.type, title: e.title, date: e.batchDates?.[s.batchId] || e.date, attemptDates: (e.attemptDates || []).map((date, i) => i === 0 ? e.batchDates?.[s.batchId] || date : date), time: e.batchTimes?.[s.batchId] || e.time, chapter: e.chapter, syllabus: e.syllabus,
        mode: e.mode, subjects: e.subjects, full: EC.fullOf(e), attempts: EC.attemptsOf(e), published: true, myMarks: (e.marks || {})[s.id] || [],
        me, batchRank, batchOf: bRows.length, of: R.stats.ranked, sat: R.stats.sat, high: R.stats.high, avg: R.stats.avg, docs, // of = মেধাক্রমে কতজন (শুধু পাস)
      };
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}
const activeNotices = (onlyPublic) =>
  db.notices
    .filter((n) => (!n.until || n.until >= today()) && (!onlyPublic || n.public))
    // জরুরি (📌) আগে; তারপর নতুন তারিখ আগে; একই তারিখে যেটা পরে দেওয়া হয়েছে সেটা আগে
    .sort((a, b) => (b.important ? 1 : 0) - (a.important ? 1 : 0) || (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));
function parseBatchTime(value) {
  const text = String(value || "").replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d));
  const match = text.match(/(\d{1,2})(?:[:ঃ.](\d{2}))?/);
  if (!match) return null;
  let hour = Number(match[1]), minute = Number(match[2] || 0);
  if (hour > 23 || minute > 59) return null;
  let period = /সকাল/.test(text) ? "সকাল" : /দুপুর/.test(text) ? "দুপুর" : /বিক[াে]ল/.test(text) ? "বিকাল" : /সন্ধ্যা/.test(text) ? "সন্ধ্যা" : /রাত/.test(text) ? "রাত" : /ভোর/.test(text) ? "ভোর" : "";
  if (period && (hour < 1 || hour > 12)) return null;
  if (!period) period = hour < 6 ? "রাত" : hour < 12 ? "সকাল" : hour < 16 ? "দুপুর" : hour < 18 ? "বিকাল" : "রাত";
  let h24 = hour;
  if (hour <= 12) {
    if (["দুপুর", "বিকাল", "সন্ধ্যা"].includes(period)) h24 = hour % 12 + 12;
    else if (period === "রাত") h24 = hour >= 6 && hour < 12 ? hour + 12 : hour % 12;
  }
  return { period, hour: String(hour % 12 || 12), minute: String(minute).padStart(2, "0"), minutes: h24 * 60 + minute };
}
function batchDayGroup(value) {
  const text = String(value || "").trim();
  const days = [/শনি|sat/i, /রবি|sun/i, /সোম|mon/i, /মঙ্গল|tue/i, /বুধ|wed/i, /বৃহস্পতি|thu/i, /শুক্র|fri/i];
  const key = days.map((pattern, i) => pattern.test(text) ? String(i) : "").join("");
  return key || "9" + text;
}
function compareBatchSchedule(a, b) {
  return String(a.session || "").localeCompare(String(b.session || ""), "en", { numeric: true }) ||
    batchDayGroup(a.days).localeCompare(batchDayGroup(b.days), "en") ||
    ((parseBatchTime(a.time)?.minutes ?? 9999) - (parseBatchTime(b.time)?.minutes ?? 9999)) ||
    String(a.name || "").localeCompare(String(b.name || ""), "en", { numeric: true }) || String(a.id || "").localeCompare(String(b.id || ""));
}

const batchLabel = (b) => (b ? `${b.name}${[b.days, b.time].filter(Boolean).length ? " (" + [b.days, b.time].filter(Boolean).join(" · ") + ")" : ""}` : "");
// ---------- মূল পাতার ব্যানার স্লাইডার ----------
const IMG_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
// ছবিওয়ালা কালেকশন: কোন ফোল্ডারে ছবি থাকে, আর ওয়েবসাইটের ঠিকানা কী
const IMG_COLS = {
  banners: { dir: BANNERS, url: "banner", name: "ব্যানার" }, achievers: { dir: ACHIEVERS, url: "achiever", name: "শিক্ষার্থী" },
  freeClasses: { dir: LEARN_IMG, url: "freeclass", name: "ফ্রি ক্লাস" }, onlineCourses: { dir: LEARN_IMG, url: "ocourse", name: "কোর্স" },
  gallery: { dir: GALLERY, url: "gphoto", name: "ছবি" },
  courses: { dir: COURSE_IMG, url: "cimage", name: "মডিউল" },
  teachers: { dir: TEACHER_IMG, url: "tphoto", name: "শিক্ষক" },
  ebooks: { dir: EBOOK_IMG, url: "ebook", name: "ই-বুক" },
  books: { dir: BOOK_IMG, url: "bookimg", name: "বই" },
  daily: { dir: DAILY_IMG, url: "dimage", name: "পোস্ট" },
};
const IMG_URL2COL = Object.fromEntries(Object.entries(IMG_COLS).map(([col, v]) => [v.url, col]));
const imgFile = (col, x) => (x && x.image ? path.join(IMG_COLS[col].dir, `${x.id.replace(/[^\w-]/g, "")}${x.image.ext}`) : "");
const dropImg = (col, x) => { const f = imgFile(col, x); if (f) try { fs.unlinkSync(f); } catch {} };
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || String(a.createdAt).localeCompare(String(b.createdAt));
const liveBanners = () => db.banners.filter((b) => b.active && b.image && (!b.startsAt || Date.parse(b.startsAt)<=Date.now()) && (!b.expiresAt || Date.parse(b.expiresAt)>Date.now())).sort(byOrder)
  .map((b) => ({ id: b.id, title: b.title, link: b.link, startsAt: b.startsAt || "", expiresAt: b.expiresAt || "", img: `/api/banner/${b.id}/image?v=${b.image.v}` }));
// ---------- সফল শিক্ষার্থী (বিশ্ববিদ্যালয় / পেশা) — মূল পাতায় দুই কলামে পালা করে ----------
// ---------- ফটো গ্যালারি — পাবলিক সাইটে অ্যালবাম অনুযায়ী ----------
const liveGallery = (classMomentsOnly = false) => db.gallery.filter((g) => g.active && g.image && (classMomentsOnly ? ["student", "both"].includes(g.displayTarget || (g.studentOnly ? "both" : "website")) : (g.displayTarget || "website") !== "student")).sort(byOrder)
  .map((g) => ({ id: g.id, title: g.title, description: g.description || "", album: g.album, date: g.date, img: `/api/gphoto/${g.id}/image?v=${g.image.v}` }));
const liveAchievers = () => db.achievers.filter((a) => a.active && a.image).sort(byOrder)
  .map((a) => ({ id: a.id, group: a.group, name: a.name, detail: a.detail, subject: a.subject || "", careerUniversity: a.careerUniversity || "", careerSubject: a.careerSubject || "", batch: a.batch, img: `/api/achiever/${a.id}/image?v=${a.image.v}` }));

// ---------- যাচাই (কালেকশন অনুযায়ী) ----------
const lines = (v) => (Array.isArray(v) ? v : String(v || "").split("\n"));
const enDigits = (s) => String(s || "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));
const STUDENT_KEYS = (b) => ({
  name: str(b.name, 120), nameEn: str(b.nameEn, 120), gender: ["M", "F", "O"].includes(b.gender) ? b.gender : "", dob: str(b.dob, 10),
  bloodGroup: str(b.bloodGroup, 12), religion: str(b.religion, 30), nationality: str(b.nationality, 40),
  phone2: str(b.phone2, 40).replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d)), whatsapp: phoneOf(b.whatsapp),
  // শিক্ষাগত যোগ্যতা (SSC) ও একাডেমিক
  sscExam: str(b.sscExam, 30), sscSchool: str(b.sscSchool, 150), sscGroup: str(b.sscGroup, 40), collegeRoll: str(b.collegeRoll, 20),
  groupSubjects: str(b.groupSubjects, 300), fourthSubject: str(b.fourthSubject, 80),
  // HSC: বিভাগ অনুযায়ী ৩টি গ্রুপ সাবজেক্ট (subject1–3) ও ৪র্থ বিষয় (subject4)
  subject1: str(b.subject1, 60), subject2: str(b.subject2, 60), subject3: str(b.subject3, 60), subject4: str(b.subject4, 60),
  // ভর্তির উৎস ও রেফারেন্স
  source: str(b.source, 60), refName: str(b.refName, 120), refPhone: phoneOf(b.refPhone), refOccupation: str(b.refOccupation, 60),
  phone: phoneOf(b.phone), email: str(b.email, 120), college: str(b.college, 150), klass: str(b.klass, 60), group: str(b.group, 40),
  sscRoll: str(b.sscRoll, 20), sscReg: str(b.sscReg, 30), sscBoard: str(b.sscBoard, 40), sscGpa: str(b.sscGpa, 10), sscYear: str(b.sscYear, 4),
  fatherName: str(b.fatherName, 120), fatherOccupation: str(b.fatherOccupation, 60), fatherPhone: phoneOf(b.fatherPhone),
  motherName: str(b.motherName, 120), motherOccupation: str(b.motherOccupation, 60), motherPhone: phoneOf(b.motherPhone),
  guardianName: str(b.guardianName, 120),
  guardianRelation: str(b.guardianRelation, 40), guardianOccupation: str(b.guardianOccupation, 60), guardianPhone: phoneOf(b.guardianPhone), address: str(b.address, 300),
  // "বর্তমান ঠিকানাই স্থায়ী ঠিকানা" টিক দিলে দুটো একই থাকে
  sameAddress: b.sameAddress === true || b.sameAddress === "true" || b.sameAddress === "on",
  permanentAddress: b.sameAddress === true || b.sameAddress === "true" || b.sameAddress === "on" ? str(b.address, 300) : str(b.permanentAddress, 300),
});
const CLEAN = {
  smsRecharges: b => { const amount=Number(String(b.amount??'').replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)));const date=str(b.date,10);if(!Number.isFinite(amount)||amount<=0||amount>10000000)throw Error('সঠিক রিচার্জের টাকা লিখুন');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>today())throw Error('সঠিক রিচার্জের তারিখ দিন');return {date,amount:Math.round(amount*100)/100,method:str(b.method,60),note:str(b.note,500)}; },
  sessions: (b) => ({ name: str(b.name, 20).toUpperCase().replace(/\s+/g, ""), note: str(b.note, 60), active: b.active !== false }),
  courses: (b) => ({
    code: str(b.code, 4), name: str(b.name, 120), short: str(b.short, 300), desc: str(b.desc, 3000), icon: str(b.icon, 8),
    features: lines(b.features).map((f) => str(f, 200)).filter(Boolean).slice(0, 20),
    feeType: ["monthly", "once", "chapter"].includes(b.feeType) ? b.feeType : "once", fee: num(b.fee), monthlyFees: cleanMonthlyFees(b.monthlyFees),
    // অধ্যায়: [{id,name,fee}] অথবা লেখা "৩.১ | সংখ্যা পদ্ধতি | 800" প্রতি লাইনে
    chapters: (Array.isArray(b.chapters) ? b.chapters : lines(b.chapters).map((l) => { const [id, name, fee] = l.split("|").map((x) => x.trim()); return { id, name, fee }; }))
      .map((c) => ({ id: str(c.id, 10).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)), name: str(c.name, 150), fee: num(String(c.fee ?? "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[^\d.]/g, "")) }))
      .filter((c) => c.id && c.name).slice(0, 30),
    duration: str(b.duration, 60), popular: !!b.popular, active: b.active !== false,
    validityDays: Math.max(0, Math.min(3650, Math.floor(num(b.validityDays)) || 0)), // রেকর্ড ক্লাসের মেয়াদ (দিন), ভর্তির দিন থেকে; ০ = আজীবন
    mode: b.mode === "online" ? "online" : "offline", // অফলাইন (কোচিংয়ে ক্লাস) নাকি অনলাইন মডিউল
    teacherId: str(b.teacherId, 40), // বিস্তারিত পাতার "কোর্স ইন্সট্রাক্টর"
  }),
  batches: (b) => ({ session: str(b.session, 20), name: str(b.name, 40), days: str(b.days, 120), time: str(b.time, 80), capacity: num(b.capacity) || 15, tag: str(b.tag, 40), active: b.active !== false }), // tag: ওয়েবসাইটে কার্ডের নিচের লাল ট্যাগ (যেমন "নতুন ব্যাচে ভর্তি চলছে")
  students: (b) => ({
    ...STUDENT_KEYS(b), session: str(b.session, 20), batchId: str(b.batchId, 60), admissionDate: str(b.admissionDate, 10) || today(),
    ...("status" in b ? { status: b.status === "inactive" ? "inactive" : "active" } : {}), // না পাঠালে আগের অবস্থা থাকে
    ...("note" in b ? { note: str(b.note, 1000) } : {}), // ফর্মে নোট ঘর নেই — পুরনো নোট মুছবে না
  }),
  enrollments: (b) => ({ status: b.status === "ended" ? "ended" : "active", endDate: str(b.endDate, 10), discount: num(b.discount), startDate: str(b.startDate, 10), planEnd: str(b.planEnd, 10) }),
  // আবেদন অ্যাডমিন থেকে শুধু অবস্থা ও নোট বদলানো যায়; তৈরি হয় /api/apply দিয়ে
  applications: (b) => ({ status: ["pending", "contacted", "approved", "rejected"].includes(b.status) ? b.status : "pending", note: str(b.note, 500) }),
  ratings: (b) => ({ hidden: !!b.hidden }), // শিক্ষার্থীদের মতামত — ওয়েবসাইটে দেখাবে কিনা
  onlineApps: (b) => ({ status: ["pending", "contacted", "approved", "rejected"].includes(b.status) ? b.status : "pending", note: str(b.note, 500) }),
  payments: (b) => ({ studentId: str(b.studentId, 40), enrollmentId: str(b.enrollmentId, 60), amount: num(b.amount), discount: Math.max(0, num(b.discount)), month: str(b.month, 7), method: str(b.method, 30) || "নগদ", note: str(b.note, 300), date: str(b.date, 10) || today() }),
  // পরীক্ষা: ধরন (Weekly / Monthly / Chapter Final / Model), প্রশ্নের ধরন (CQ / MCQ / দুটোই), বিষয় ও পূর্ণমান, পরীক্ষার্থী, নম্বর
  examRoutines: (b) => ({ title: str(b.title, 150), type: EC.TYPES.some(([k]) => k === b.type) ? b.type : "", session: str(b.session, 20), batchIds: (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x)) }),
  exams: (b) => {
    const type = EC.TYPES.some(([k]) => k === b.type) ? b.type : "weekly";
    const mode = EC.MODES.some(([k]) => k === b.mode) ? b.mode : "both";
    const subjects = (Array.isArray(b.subjects) ? b.subjects : []).slice(0, 20).map((s) => ({
      name: str(s.name, 80).replace(/\|/g, "/"), cq: mode === "mcq" ? 0 : Math.max(0, num(s.cq)), mcq: mode === "cq" ? 0 : Math.max(0, num(s.mcq)),
    })).filter((s) => s.name && s.cq + s.mcq > 0);
    const timeSlots=(Array.isArray(b.timeSlots)?b.timeSlots:[]).map(value=>str(value,40));
    if(timeSlots.length && (timeSlots.length<2||timeSlots.length>10||timeSlots.some(value=>!value)||new Set(timeSlots).size!==timeSlots.length))throw Error("২ থেকে ১০টি আলাদা সময় পূরণ করুন");
    const ex = {
      type, mode, subjects, title: str(b.title, 150), session: str(b.session, 20), date: str(b.date, 10), time: timeSlots.length ? timeSlots.join(" / ") : str(b.time, 40), timeSlots,
      batchIds: (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x)),
      studentIds: [...new Set((Array.isArray(b.studentIds) ? b.studentIds : []).map((x) => str(x, 40)))].filter((x) => db.students.some((s) => s.id === x)),
      chapter: str(b.chapter, 120), syllabus: str(b.syllabus, 5000), passCq: Math.max(0, Math.min(100, num(b.passCq))), passMcq: Math.max(0, Math.min(100, num(b.passMcq))),
    };
    // Chapter Final: ৩ বারের তারিখ (১ম বার = পরীক্ষার তারিখ)
    ex.attemptDates = type === "chapter" ? [ex.date, str((b.attemptDates || [])[1], 10), str((b.attemptDates || [])[2], 10)] : [];
    ex.participantMode = b.participantMode === "batch" ? "batch" : "manual";
    ex.excludedStudentIds = (Array.isArray(b.excludedStudentIds) ? b.excludedStudentIds : []).filter(id => db.students.some(s => s.id === id));
    ex.batchTimes = timeSlots.length ? {} : Object.fromEntries(ex.batchIds.filter(id => str(b.batchTimes?.[id], 40)).map(id => [id, str(b.batchTimes[id], 40)]));
    ex.batchDates = Object.fromEntries(ex.batchIds.filter(id => /^\d{4}-\d{2}-\d{2}$/.test(b.batchDates?.[id] || "")).map(id => [id, b.batchDates[id]]));
    ex.marks = cleanMarks(ex, b.marks);
    return ex;
  },
  // বাড়ির কাজ / পড়া: পুরো সেশনের সব ব্যাচ (batchIds খালি) বা নির্দিষ্ট ব্যাচ; checks আলাদা এন্ডপয়েন্টে
  homework: (b) => {
    const session = str(b.session, 20);
    return {
      kind: b.kind === "lesson" ? "lesson" : "homework", title: str(b.title, 200), details: str(b.details, 2000), subject: str(b.subject, 80), chapter: str(b.chapter, 120),
      session, batchIds: (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x && bt.session === session)),
      givenDate: str(b.givenDate, 10) || today(), dueDate: str(b.dueDate, 10),
    };
  },
  // অনলাইন কুইজ: প্রশ্ন (৪টা অপশন, একটা সঠিক), সময়, খোলা-বন্ধের সময়, নেগেটিভ মার্কিং রাখা / না রাখা
  // ট্যালেন্ট হান্ট: কোড দিয়ে রোল বানানো হয় (যেমন TH26 → TH26-0001); বিষয় আর প্রতিটার পূর্ণমান
  talentHunts: (b) => {
    const timeMode=['common','batch','multiple'].includes(b.timeMode)?b.timeMode:'common';
    const timeSlots=timeMode==='multiple'?(Array.isArray(b.timeSlots)?b.timeSlots:[]).map(v=>str(v,40)):[];
    if(timeMode==='multiple'&&(timeSlots.length<2||timeSlots.length>10||timeSlots.some(v=>!v)||new Set(timeSlots).size!==timeSlots.length))throw Error('২ থেকে ১০টি আলাদা সময় পূরণ করুন');
    return {
    title: str(b.title, 150), sessions:[...new Set((Array.isArray(b.sessions)?b.sessions:[]).map(v=>str(v,20)).filter(v=>db.sessions.some(session=>session.name===v)))],
    code: enDigits(str(b.code,12)).toUpperCase().replace(/[^A-Z0-9]/g, "") || "TH", examDate: /^\d{4}-\d{2}-\d{2}$/.test(str(b.examDate, 10)) ? str(b.examDate, 10) : "",
    timeMode,timeSlots,examTime: timeMode==='multiple'?timeSlots.join(' / '):timeMode==='batch'?'নিজ নিজ ব্যাচের সময়':str(b.examTime, 60), venue: str(b.venue, 200), details: str(b.details, 2000), live: !!b.live, resultPublished: !!b.resultPublished,
    meritShow: Math.max(0, Math.min(5000, Math.floor(num(b.meritShow)))), passCq: Math.max(0, Math.min(100, num(b.passCq))), passMcq: Math.max(0, Math.min(100, num(b.passMcq))),
    // বিষয়: CQ আর MCQ-এর পূর্ণমান আলাদা (একটা ০ হলে শুধু অন্যটা); পুরনো {name, full} এলে সেটা MCQ
    subjects: (Array.isArray(b.subjects) ? b.subjects : []).slice(0, 20).map((s) => {
      const m = (v) => Math.max(0, Math.min(1000, Math.floor(num(v)) || 0)), legacy = s && s.cq === undefined && s.mcq === undefined;
      const cq = legacy ? 0 : m(s && s.cq), mcq = legacy ? m(s && s.full) : m(s && s.mcq);
      return { name: str(s && s.name, 80), cq, mcq, full: cq + mcq };
    }).filter((s) => s.name && s.full > 0),
  }; },
  // ফ্রি ক্লাস: YouTube লিংক বা আপলোড করা ভিডিও (ফাইল আসে আলাদা আপলোডে)
  freeClasses: (b) => ({ title: str(b.title, 200), subject: str(b.subject, 40), source: b.source === "file" ? "file" : "youtube", yt: youtubeId(b.ytUrl || "") || str(b.yt, 11), active: b.active !== false, order: Math.floor(num(b.order)) || 0 }),
  // অনলাইন কোর্স: ভেতরের ক্লাসগুলো (lessons) ক্রম অনুযায়ী; আপলোড করা ফাইলের তথ্য সার্ভার আগের থেকে ধরে রাখে
  onlineCourses: (b) => ({
    title: str(b.title, 150), subtitle: str(b.subtitle, 200), duration: str(b.duration, 60), price: Math.max(0, Math.floor(num(b.price))), salePrice: Math.max(0, Math.floor(num(b.salePrice))),
    access: b.access === "approval" ? "approval" : "free", description: str(b.description, 5000), features: lines(b.features).map((x) => str(x, 200)).filter(Boolean).slice(0, 20),
    active: b.active !== false, order: Math.floor(num(b.order)) || 0,
    lessons: (Array.isArray(b.lessons) ? b.lessons : []).slice(0, 500).map((l) => ({ id: str(l && l.id, 40) || uid("les"), title: str(l && l.title, 200), source: l && l.source === "file" ? "file" : "youtube", yt: youtubeId((l && l.ytUrl) || "") || str(l && l.yt, 11), preview: !!(l && l.preview) })).filter((l) => l.title),
  }),
  // অনলাইন কোর্সের শিক্ষার্থী — অ্যাডমিন নাম / PIN ঠিক করতে পারে
  learners: (b) => ({ name: str(b.name, 120), phone: phoneOf(b.phone), klass: str(b.klass, 60), college: str(b.college, 150), pin: /^\d{4}$/.test(enDigits(str(b.pin, 4))) ? enDigits(str(b.pin, 4)) : undefined }),
  ocEnrolls: (b) => ({ status: b.status === "active" ? "active" : "pending" }),
  // ট্যালেন্ট হান্টের রেজিস্ট্রেশন (রোল আর নম্বর আলাদা নিয়মে বসে)
  thRegs: (b) => ({ name: str(b.name, 120), phone: phoneOf(b.phone), klass: str(b.klass, 60), college: str(b.college, 150), course: str(b.course, 120), session:str(b.session,20) }),
  // সম্ভাব্য শিক্ষার্থী — উৎসগুলো (sources) আলাদা নিয়মে যোগ হয়, এখানে নয়
  leads: (b) => ({
    name: str(b.name, 120), phone: phoneOf(b.phone), guardianPhone: phoneOf(b.guardianPhone), batch: str(b.batch, 40), institution: str(b.institution, 150),
    location: str(b.location, 120), course: str(b.course, 120), status: LEAD_STATUS.includes(b.status) ? b.status : "new",
    followUp: /^\d{4}-\d{2}-\d{2}$/.test(str(b.followUp, 10)) ? str(b.followUp, 10) : "", remarks: str(b.remarks, 1000), smsConsent: b.smsConsent !== false,
  }),
  // SMS খাতা: কবে, কী লেখা, কতজনকে (সত্যি SMS পাঠানো হয় বাইরের SMS সার্ভিস দিয়ে — এখানে শুধু হিসাব)
  smsLog: (b) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today(), text: str(b.text, 1000), filter: str(b.filter, 300), leadIds: (Array.isArray(b.leadIds) ? b.leadIds : []).slice(0, 5000).map((x) => str(x, 40)), count: Math.max(0, Math.floor(num(b.count))), via: str(b.via, 80) }),
  quizzes: (b) => {
    const session = str(b.session, 20);
    const questions = (Array.isArray(b.questions) ? b.questions : []).slice(0, 300).map((q) => {
      const options = (Array.isArray(q.options) ? q.options : []).slice(0, 6).map((o) => str(o, 500));
      return { id: str(q.id, 40) || "q_" + crypto.randomBytes(4).toString("hex"), text: str(q.text, 2000), options, correct: Math.floor(num(q.correct)), explain: str(q.explain, 1000) };
    }).filter((q) => q.text && q.options.filter(Boolean).length >= 2 && q.correct >= 0 && q.correct < q.options.length && q.options[q.correct]);
    return {
      title: str(b.title, 150), subject: str(b.subject, 80), chapter: str(b.chapter, 120), session,
      batchIds: (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x && (!session || bt.session === session))),
      duration: Math.max(1, Math.min(300, Math.floor(num(b.duration)) || 20)), opensAt: str(b.opensAt, 16), closesAt: str(b.closesAt, 16),
      mark: Math.max(0.25, Math.min(10, num(b.mark) || 1)), negative: !!b.negative, negValue: Math.max(0, Math.min(10, num(b.negValue) || 0.25)),
      shuffle: !!b.shuffle, attemptsAllowed: Math.max(1, Math.min(10, Math.floor(num(b.attemptsAllowed)) || 1)), showAnswers: b.showAnswers !== false, live: !!b.live,
      open: !!b.open, // ব্যাচের বাইরের (অনলাইন) শিক্ষার্থীরাও /quiz পেজ থেকে দিতে পারবে
      announce: !!b.announce, // শিক্ষার্থীর প্যানেল আর নোটিশ বোর্ডে আগাম ঘোষণা (প্রশ্ন তৈরির আগেও)
      questions,
    };
  },
  // ডকুমেন্টের লিংক (YouTube / Google Drive); ফাইল আসে আলাদা আপলোডে
  docs: (b) => {
    const url = str(b.url, 500), yt = youtubeId(url);
    return {
      examId: str(b.examId, 60), category: ["question", "answer", "qa", "script"].includes(b.category) ? b.category : "question", studentId: str(b.studentId, 40),
      attempt: Math.max(0, Math.min(2, Math.floor(num(b.attempt)))), title: str(b.title, 150), note: str(b.note, 300),
      ...(url ? { url: /^https?:\/\//i.test(url) ? url : "", kind: yt ? "youtube" : "link", youtube: yt } : {}),
    };
  },
  enquiries: (b) => ({ name: str(b.name, 120), phone: phoneOf(b.phone), course: str(b.course, 120), klass: str(b.klass, 60), college: str(b.college, 150), message: str(b.message, 1000), status: ["new", "called", "admitted", "closed"].includes(b.status) ? b.status : "new", note: str(b.note, 500) }),
  daily: (b) => ({
    category: DAILY_CATS.includes(b.category) ? b.category : "ict", title: str(b.title, 200), ...dailyBody(b),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today(), status: b.status === "draft" ? "draft" : "published",
    quiz: (Array.isArray(b.quiz) ? b.quiz : []).slice(0, 50).map((q) => {
      const options = (Array.isArray(q && q.options) ? q.options : []).map((o) => str(o, 300)).filter(Boolean).slice(0, 6);
      return { q: str(q && q.q, 600), options, correct: Math.min(Math.max(0, Math.floor(num(q && q.correct))), Math.max(0, options.length - 1)), explain: str(q && q.explain, 1500) };
    }).filter((q) => q.q && q.options.length >= 2),
  }),
  // ছাপা বই / শিট — স্টক এখানে বদলায় না (শুধু "স্টক যোগ" আর বিক্রি থেকে)
  books: (b) => ({ kind: b.kind === "sheet" ? "sheet" : "book", title: str(b.title, 200), titleEn: str(b.titleEn, 200), orderStage: b.orderStage === "preorder" ? "preorder" : "regular", preorderPrice: Math.max(0, Math.round(num(b.preorderPrice))), author: str(b.author, 120), short: str(b.short, 600),
    price: Math.max(0, Math.round(num(b.price))), oldPrice: Math.max(0, Math.round(num(b.oldPrice))), cost: Math.max(0, Math.round(num(b.cost))),
    lowStock: Math.max(0, Math.floor(num(b.lowStock))), online: !!b.online, active: b.active !== false, order: Math.floor(num(b.order)) || 0 }),
  ebooks: (b) => ({ validityDays: Math.max(0, Math.min(3650, Math.floor(num(b.validityDays)) || 0)), title: str(b.title, 200), short: str(b.short, 600), category: str(b.category, 40), pinned: !!b.pinned, kind: ["premium", "students"].includes(b.kind) ? b.kind : "free", price: Math.max(0, Math.round(num(b.price))), oldPrice: Math.max(0, Math.round(num(b.oldPrice))), active: b.active !== false, order: Math.floor(num(b.order)) || 0,
    buyers: [...new Set((Array.isArray(b.buyers) ? b.buyers : String(b.buyers || "").split(/[\s,]+/)).map((x) => phoneOf(x)).filter((x) => /^01\d{9}$/.test(x)))].slice(0, 5000) }),
  faqs: (b) => ({ q: str(b.q, 300), a: str(b.a, 3000), active: b.active !== false, order: Math.floor(num(b.order)) || 0 }),
  // নোটিশ: batchIds / sessions খালি থাকলে সব শিক্ষার্থী দেখে; কিছু বাছা থাকলে শুধু সেই ব্যাচ / সেশনের শিক্ষার্থী (আর তখন ওয়েবসাইটে যায় না)
  notices: (b) => {
    const batchIds = [...new Set((Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x)))];
    const sessions = [...new Set((Array.isArray(b.sessions) ? b.sessions : []).map((x) => str(x, 60)).filter((x) => db.sessions.some((se) => se.name === x)))];
    return { title: str(b.title, 200), body: str(b.body, 3000), date: str(b.date, 10) || today(), until: str(b.until, 10), public: !!b.public && !batchIds.length && !sessions.length, important: !!b.important, ...(b.tag === undefined ? {} : { tag: str(b.tag, 20) }), batchIds, sessions };
  },
  teachers: (b) => ({ name: str(b.name, 120), subject: str(b.subject, 120), bio: str(b.bio, 600), photo: str(b.photo, 300) }),
  // ব্যানার: ছবি আসে আলাদা আপলোডে; লিংক — /apply, #batches বা http(s)://… (খালি = চাপ দিলে কিছু হয় না)
  // সফল শিক্ষার্থী: group — university (বিশ্ববিদ্যালয়ে পড়ছে) বা career (পেশায় প্রতিষ্ঠিত)
  gallery: (b) => ({ title: str(b.title, 150), description: str(b.description, 3000), album: str(b.album, 60) || "অন্যান্য", date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : "", active: b.active !== false, studentOnly: b.displayTarget ? ["student", "both"].includes(b.displayTarget) : b.studentOnly === true, displayTarget: ["website", "student", "both"].includes(b.displayTarget) ? b.displayTarget : (b.studentOnly ? "both" : "website"), order: Math.floor(num(b.order)) || 0 }),
  achievers: (b) => {
    const phone = phoneOf(b.phone);
    if (str(b.phone, 20) && !/^01\d{9}$/.test(phone)) throw Error("সঠিক মোবাইল নম্বর দিন।");
    return { ...(b.phone === undefined ? {} : { phone }), group: b.group === "career" ? "career" : "university", name: str(b.name, 120), detail: str(b.detail, 200), subject: str(b.subject, 120), ...(b.careerSubject === undefined ? {} : { careerSubject: str(b.careerSubject, 120) }), ...(b.careerUniversity === undefined ? {} : { careerUniversity: str(b.careerUniversity, 200) }), batch: str(b.batch, 40), active: b.active !== false, order: Math.floor(num(b.order)) || 0 };
  },
  banners: (b) => { const link=str(b.link,300); const dateOnly=v=>{const d=str(v,10);if(d && (!/^\d{4}-\d{2}-\d{2}$/.test(d)||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d))throw Error("সঠিক তারিখ দিন");return d;};const startDate=dateOnly(b.startDate),endDate=dateOnly(b.endDate);if(startDate&&endDate&&endDate<startDate)throw Error("শেষ তারিখ শুরুর তারিখের আগে হতে পারবে না");const startsAt=startDate?new Date(startDate+'T00:00:00+06:00').toISOString():"";const expiresAt=endDate?new Date(Date.parse(endDate+'T00:00:00+06:00')+86400000).toISOString():b.endDate===undefined&&b.expiresAt?new Date(b.expiresAt).toISOString():"";return {title:str(b.title,120),link:/^(https?:\/\/|\/|#)/i.test(link)?link:"",active:b.active!==false,startDate,endDate,startsAt,expiresAt,order:Math.floor(num(b.order))||0}; },
  // ব্যাচ বন্ধ / ছুটি: কোন ব্যাচ, কবে থেকে কবে, কারণ; reduceFee = বন্ধের ক্লাসের টাকা কমবে কি না (ঈদের ছুটিতে সাধারণত না)
  closures: (b) => ({
    batchIds: (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60)).filter((x) => db.batches.some((bt) => bt.id === x)),
    from: str(b.from, 10), to: str(b.to, 10), noticeFrom: str(b.noticeFrom, 40), noticeTime: str(b.noticeTime, 10), reason: str(b.reason, 120), reduceFee: !!b.reduceFee,
  }),
};
const SETTINGS_KEYS = ["name", "shortName", "tagline", "taglineAccent", "intro", "location", "phone", "phone2", "whatsapp", "email", "address", "facebook", "mapUrl", "hours", "motto", "bannerSeconds", "achieverSeconds", "aplus", "experience", "studentsTotal", "mentorName", "mentorRole", "payBkash", "payNagad", "payRocket", "payUpay", "payBank", "payNote", "cardNote"];

// ভর্তি: শিক্ষার্থী + মডিউলে ভর্তি + (থাকলে) প্রথম জমা — অ্যাডমিন ফর্ম ও অনলাইন আবেদন দুটোই এটা ব্যবহার করে
function validateEnrollment(e, session = "") {
  const course = db.courses.find((c) => c.id === str(e.courseId, 60));
  if (!course) return { error: "একটি মডিউল বেছে নিন" };
  const valid = (course.chapters || []).map((c) => c.id);
  const chapters = course.feeType === "chapter" ? [...new Set((Array.isArray(e.chapters) ? e.chapters : []).map((x) => str(x, 10)))].filter((x) => valid.includes(x)) : [];
  if (course.feeType === "chapter" && !chapters.length) return { error: "অন্তত একটি অধ্যায় বেছে নিন" };
  const fee = moduleFee(course, chapters, session);
  // শতাংশ দিলে সেটা প্রতি মাসের আসল ফি-র শতাংশ (মাসভিত্তিক তালিকা ধরে); টাকা দিলে ঠিক সেই টাকা
  const pct = Math.min(100, Math.max(0, num(e.discountPct)));
  const discount = pct > 0 ? Math.round(fee * pct / 100) : Math.min(Math.max(0, num(e.discount)), fee);
  return { course, chapters, fee, discount, ...(pct > 0 ? { pct } : {}) };
}
// ---------- মেয়াদ (রেকর্ড ক্লাস / প্রিমিয়াম ই-বুক) ----------
// মডিউলের validityDays (০ = আজীবন) ভর্তির দিন (startDate) থেকে গোনা হয়; অ্যাডমিন বাড়ালে enrollment-এ accessUntil (তারিখ) বা accessLifetime বসে।
// মেয়াদ শেষ হলে রেকর্ড ক্লাস তালা — ফলাফল, হাজিরা, ফি আগের মতো দেখা যায়।
const addDays = (d, n) => { const t = new Date((d || today()) + "T00:00:00"); t.setDate(t.getDate() + n); return t.toLocaleDateString("en-CA"); };
function accessEnd(e) {
  if (e.accessLifetime) return "";
  if (e.accessUntil) return e.accessUntil;
  const c = db.courses.find((x) => x.id === e.courseId);
  return c && c.validityDays > 0 ? addDays(e.startDate, c.validityDays) : "";
}
const lessonAllowed = (c, e, l) => c.feeType !== "chapter" || !l.chapter || (e.chapters || []).includes(l.chapter);
const accessOpen = (e) => { const end = accessEnd(e); return !end || end >= today(); };
const accessInfo = (e) => { const end = accessEnd(e); return { until: end, lifetime: !end, expired: !!end && end < today(), daysLeft: end ? Math.round((new Date(end + "T00:00:00") - new Date(today() + "T00:00:00")) / 864e5) : null }; };
// প্রিমিয়াম ই-বুক: ক্রেতা যোগের দিন (buyerSince) থেকে ebook.validityDays; বাড়ালে buyerUntil[phone]
function ebookBuyerEnd(e, phone) {
  const until = (e.buyerUntil || {})[phone];
  if (until === "life") return "";
  if (until) return until;
  return e.validityDays > 0 ? addDays((e.buyerSince || {})[phone] || today(), e.validityDays) : "";
}
function ebookSyncBuyers(e) { // নতুন ক্রেতার যোগের দিন রাখা, বাদ পড়াদের তথ্য মোছা
  const since = { ...(e.buyerSince || {}) }, until = { ...(e.buyerUntil || {}) };
  for (const ph of e.buyers || []) if (!since[ph]) since[ph] = today();
  for (const ph of Object.keys(since)) if (!(e.buyers || []).includes(ph)) { delete since[ph]; delete until[ph]; }
  e.buyerSince = since; e.buyerUntil = until;
}
function createEnrollment(studentId, v, startDate, planEnd) {
  // planEnd = কোর্স শেষ হওয়ার (পরিকল্পিত) তারিখ; endDate = মাসিক কোর্স আসলে বন্ধ করার তারিখ
  const enr = { id: uid("enr"), studentId, courseId: v.course.id, chapters: v.chapters, fee: v.fee, discount: v.discount, ...(v.pct > 0 ? { discountPct: v.pct } : {}), startDate: startDate || today(), planEnd: str(planEnd, 10), endDate: "", status: "active", createdAt: new Date().toISOString() };
  setFirstMonth(enr);
  db.enrollments.push(enr);
  return enr;
}
// The first module starts on the student's joining date. Later modules retain
// their separately selected start dates through createEnrollment.
function createAdmissionEnrollment(student, v, planEnd) {
  const enrollment = createEnrollment(student.id, v, student.admissionDate, planEnd);
  enrollment.admissionLinked = true;
  return enrollment;
}
// মাসিক কোর্সে ভর্তির মাসের ক্লাস গুনে রাখে (পরে ব্যাচ বদলালেও আগের হিসাব একই থাকে)
function setFirstMonth(enr) {
  delete enr.firstClasses; delete enr.firstTotal; delete enr.firstGrace;
  const c = db.courses.find((x) => x.id === enr.courseId);
  if (!c || c.feeType !== "monthly") return;
  const s = db.students.find((x) => x.id === enr.studentId);
  const b = s && db.batches.find((x) => x.id === s.batchId);
  Object.assign(enr, firstMonthClasses(b && b.days, enr.startDate) || {});
}
function createPayment(studentId, enrollmentId, pay, note, paymentDate = today()) {
  const amount = num(pay && pay.amount);
  if (amount <= 0) return null;
  const p = { id: uid("pay"), studentId, enrollmentId, amount, month: paymentDate.slice(0, 7), method: str(pay.method, 30) || "নগদ", note: note || "ভর্তির সময় জমা", date: paymentDate, receiptNo: nextReceiptNo(), createdAt: new Date().toISOString() };
  db.payments.push(p);
  return p;
}

// ---------- ভর্তি ফর্মের Excel আমদানি ----------
function importValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [y, m, d] = value.split("-").map(Number), dt = new Date(value + "T00:00:00Z");
  return y >= 1900 && y <= 2100 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function admissionImportPlan(input) {
  const defaults = input.defaults || {}, rows = [], errors = [], seen = [];
  if (!Array.isArray(input.rows) || !input.rows.length || input.rows.length > 500) throw new Error("একবারে ১ থেকে ৫০০ শিক্ষার্থী দিন");
  const normal = v => String(v ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  const mobile = value => {
    let v = enDigits(String(value ?? "")).trim().replace(/[\s()+-]/g, "");
    if (/^8801\d{9}$/.test(v)) v = v.slice(2);
    if (/^1\d{9}$/.test(v)) v = "0" + v;
    if (v && !/^01\d{9}$/.test(v)) throw new Error("মোবাইল নম্বর সঠিক নয়; অজানা হলে ঘর খালি রাখুন");
    return v;
  };
  const amount = (value, label) => {
    const v = enDigits(String(value ?? "")).trim().replace(/,/g, "");
    if (!v) return 0;
    if (!/^\d+(?:\.\d{1,2})?$/.test(v) || Number(v) > 1000000) throw new Error(`${label}: শূন্য বা ধনাত্মক টাকার পরিমাণ দিন`);
    return Number(v);
  };
  const phoneKeys = ["phone", "phone2", "whatsapp", "fatherPhone", "motherPhone", "guardianPhone", "refPhone"];
  for (let i = 0; i < input.rows.length; i++) {
    const raw = input.rows[i] || {}, rowNo = Number.isInteger(raw.row) ? raw.row : i + 2;
    try {
      if (Object.keys(raw).length > 80 || Object.values(raw).some(v => typeof v === "object" || String(v ?? "").length > 1000)) throw new Error("সারির তথ্যের আকার সঠিক নয়");
      const personal = { ...raw, name: String(raw.name || raw.nameEn || "").trim() };
      if (!personal.name || personal.name.length > 120) throw new Error("Name বা English Name দিন (সর্বোচ্চ ১২০ অক্ষর)");
      for (const key of phoneKeys) personal[key] = mobile(raw[key]);
      const admissionDate = str(raw.admissionDate || defaults.admissionDate, 10);
      if (!importValidDate(admissionDate) || admissionDate > today()) throw new Error("সঠিক Joining Date দিন; খালি হলে উপরে বিকল্প তারিখ বাছুন");
      let batch;
      if (raw.batch) {
        const session = raw.session || defaults.session;
        const matches = db.batches.filter(b => (normal(b.id) === normal(raw.batch) || normal(b.name) === normal(raw.batch)) && (!session || normal(b.session) === normal(session)));
        if (matches.length !== 1) throw new Error("Batch পাওয়া যায়নি বা একাধিক মিলেছে; সেশন ও ব্যাচের সঠিক নাম দিন");
        batch = matches[0];
      } else batch = db.batches.find(b => b.id === defaults.batchId);
      if (!batch || batch.active === false || !db.sessions.some(s => s.name === batch.session && s.active !== false)) throw new Error("একটি সক্রিয় ব্যাচ দিন বা উপরে বেছে নিন");
      if (raw.session && normal(raw.session) !== normal(batch.session)) throw new Error("সেশন ও ব্যাচ মেলেনি");
      let course;
      if (raw.course) {
        const matches = db.courses.filter(c => [c.id, c.code, c.name].some(v => v && (normal(v) === normal(raw.course) || (/^\d+$/.test(String(v)) && /^\d+$/.test(String(raw.course)) && Number(v) === Number(raw.course)))));
        if (matches.length !== 1) throw new Error("Module পাওয়া যায়নি বা একাধিক মিলেছে; মডিউলের নাম বা কোড দিন");
        course = matches[0];
      } else course = db.courses.find(c => c.id === defaults.courseId);
      if (!course || course.active === false) throw new Error("একটি সক্রিয় মডিউল দিন বা উপরে বেছে নিন");
      const chapters = String(raw.chapters || defaults.chapters || "").split(/[,;|]/).map(v => enDigits(v.trim())).filter(Boolean);
      const discount = amount(String(raw.discount ?? "").trim() ? raw.discount : defaults.discount, "Discount");
      const v = validateEnrollment({ courseId: course.id, chapters, discount }, batch.session);
      if (v.error) throw new Error(v.error);
      if (chapters.some(id => !(course.chapters || []).some(ch => ch.id === id))) throw new Error("Chapters-এ অধ্যায়ের আইডি মেলেনি");
      if (discount > v.fee) throw new Error("Discount মডিউলের ফি-এর বেশি হতে পারে না");
      let gender = String(raw.gender || "").trim();
      if (gender) {
        const genders = { m: "M", male: "M", ছেলে: "M", f: "F", female: "F", মেয়ে: "F", মেয়ে: "F", o: "O", other: "O", অন্যান্য: "O" };
        gender = genders[normal(gender)]; if (!gender) throw new Error("Gender-এ M, F বা O লিখুন; না জানা থাকলে খালি রাখুন");
      }
      for (const key of ["dob", "planEnd", "paymentDate"]) if (raw[key] && (!importValidDate(raw[key]) || ((key === "dob" || key === "paymentDate") && raw[key] > today()))) throw new Error(`${key}: তারিখ সঠিক নয়`);
      if (raw.planEnd && raw.planEnd < admissionDate) throw new Error("কোর্স শেষ হওয়ার তারিখ ভর্তির তারিখের আগে হতে পারে না");
      if (raw.sameAddress && !/^(true|false|yes|no|1|0|হ্যাঁ|না)$/i.test(String(raw.sameAddress))) throw new Error("Same Address-এ Yes বা No লিখুন");
      personal.sameAddress = /^(true|yes|1|হ্যাঁ)$/i.test(String(raw.sameAddress || ""));
      const student = { ...CLEAN.students({ ...personal, batchId: batch.id, session: batch.session, admissionDate }), gender: gender || "" };
      const paid = amount(raw.paid, "Paid Amount"), paymentDate = raw.paymentDate || admissionDate;
      const enrollment = { courseId: course.id, startDate: admissionDate, fee: v.fee, discount, chapters: v.chapters, status: "active", planEnd: raw.planEnd || "", ...firstMonthClasses(batch.days, admissionDate) };
      const fees = enrollmentDue(enrollment, { student, batch, course });
      const names = [student.name, student.nameEn].filter(Boolean).map(normal), phones = [student.phone, student.guardianPhone].filter(Boolean);
      const same = other => other.session === student.session && [other.name, other.nameEn].filter(Boolean).some(n => names.includes(normal(n))) && ((phones.length && [other.phone, other.guardianPhone].some(ph => ph && phones.includes(phoneOf(ph)))) || (other.batchId === student.batchId && other.admissionDate === student.admissionDate));
      if (seen.some(same)) throw new Error("ফাইলে একই শিক্ষার্থী একাধিকবার আছে");
      seen.push(student);
      const old = db.students.find(same);
      rows.push({ row: rowNo, student, batchLabel: batchLabel(batch), courseId: course.id, courseName: course.name, enrollment, paid, paymentDate, method: str(raw.method, 30) || "নগদ", fees: { totalDue: fees.due, firstMonth: fees.monthly ? fees.firstNet : fees.net, months: fees.months, monthly: fees.monthly, balance: fees.due - paid }, existingId: old?.id || "" });
    } catch (e) { errors.push({ row: rowNo, error: e.message }); }
  }
  const fresh = rows.filter(r => !r.existingId);
  const summary = { create: fresh.length, skip: rows.length - fresh.length, paid: fresh.reduce((n, r) => n + r.paid, 0), due: fresh.reduce((n, r) => n + r.fees.totalDue, 0) };
  const token = crypto.createHash("sha256").update(JSON.stringify({ rows, errors })).digest("hex");
  return { rows, errors, summary, token };
}
async function admissionImportAction(req, res) {
  const input = await readBody(req, 3 * 1024 * 1024);
  if (!input || typeof input !== "object" || Array.isArray(input)) return send(res, 400, { error: "সঠিক আমদানির তথ্য দিন" });
  // Source identity is separate from the changing duplicate/fee preview.
  const sourceHash = crypto.createHash("sha256").update(JSON.stringify({ defaults: input.defaults, rows: input.rows })).digest("hex");
  const receipt = (db.meta?.admissionImports || []).find(r => r.token === input.previewToken && r.sourceHash === sourceHash);
  if (input.commit && receipt) return send(res, 200, { ok: true, alreadyImported: true, ...receipt });
  let plan;
  try { plan = admissionImportPlan(input); } catch (e) { return send(res, 400, { error: e.message }); }
  if (!input.commit) return send(res, 200, plan);
  if (plan.errors.length) return send(res, 400, { error: "সব ভুল ঠিক করে আবার প্রিভিউ দেখুন", errors: plan.errors });
  if (plan.token !== input.previewToken) return send(res, 409, { error: "তথ্য বা বেতন হিসাব বদলেছে। আবার প্রিভিউ দেখে আমদানি করুন" });
  if (!plan.summary.create) return send(res, 400, { error: "নতুন শিক্ষার্থী নেই; আগের তথ্য অপরিবর্তিত আছে" });
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-admission-import-${Date.now()}.json`));
  try {
    const ids = [];
    for (const row of plan.rows.filter(r => !r.existingId).sort((a,b) => a.student.admissionDate.localeCompare(b.student.admissionDate))) {
      const student = { ...row.student, id: nextStudentId(row.student.session), serial: nextSerial(), pin: newPin(), status: "active", photo: false, createdAt: new Date().toISOString() };
      db.students.push(student); ids.push(student.id); rememberLists(student);
      const course = db.courses.find(c => c.id === row.courseId);
      const enrollment = createAdmissionEnrollment(student, { course, chapters: row.enrollment.chapters, fee: row.enrollment.fee, discount: row.enrollment.discount }, row.enrollment.planEnd);
      if (row.paid > 0) db.payments.push({ id: uid("pay"), studentId: student.id, enrollmentId: enrollment.id, amount: row.paid, month: row.paymentDate.slice(0, 7), date: row.paymentDate, method: row.method, note: "Excel থেকে ভর্তি: আগের জমা; Payment Date খালি হলে ভর্তির তারিখ ব্যবহৃত", receiptNo: nextReceiptNo(), createdAt: new Date().toISOString() });
    }
    const result = { token: plan.token, sourceHash, at: new Date().toISOString(), ids, ...plan.summary };
    db.meta ||= {}; db.meta.admissionImports = [...(db.meta.admissionImports || []), result].slice(-100);
    saveDb();
    return send(res, 200, { ok: true, ...result });
  } catch (e) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw e; }
}

// Review a correction to a saved module's fee start date before committing it.
async function enrollmentStartAction(req, res) {
  const input = await readBody(req);
  const e = db.enrollments.find(x => x.id === str(input?.id, 60));
  const s = e && db.students.find(x => x.id === e.studentId);
  const start = str(input?.startDate, 10);
  if (!s) return send(res, 404, { error: "মডিউলে ভর্তির রেকর্ড পাওয়া যায়নি" });
  if (!importValidDate(start) || start > today() || (s.admissionDate && start < s.admissionDate)) return send(res, 400, { error: "শুরুর তারিখ ভর্তির তারিখ থেকে আজকের মধ্যে দিন" });
  if (e.status === "ended" && e.endDate && start > e.endDate) return send(res, 400, { error: "শুরুর তারিখ কোর্স শেষ হওয়ার পরে হতে পারে না" });
  const proposed = { ...e, startDate: start };
  delete proposed.firstClasses; delete proposed.firstTotal; delete proposed.firstGrace;
  const batch = db.batches.find(b => b.id === s.batchId), course = db.courses.find(c => c.id === e.courseId);
  if (course?.feeType === "monthly") Object.assign(proposed, firstMonthClasses(batch?.days, start) || {});
  const before = enrollmentDue(e), after = enrollmentDue(proposed), fees = feeSummary(s);
  const result = { current: { startDate: e.startDate, due: before.due }, proposed: { startDate: start, due: after.due, firstMonth: after.monthly ? after.firstNet : after.net, months: after.months, balance: fees.balance - before.due + after.due } };
  const token = crypto.createHash("sha256").update(JSON.stringify({ enrollment: e, student: { admissionDate: s.admissionDate, batchId: s.batchId }, result })).digest("hex");
  if (input.commit !== true) return send(res, 200, { ...result, token });
  if (input.token !== token) return send(res, 409, { error: "হিসাব বদলেছে। আবার প্রিভিউ দেখে সংরক্ষণ করুন" });
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-fee-date-${Date.now()}.json`));
  try {
    const first = db.enrollments.find(x => x.studentId === s.id);
    e.startDateHistory = [...(e.startDateHistory || []), { from: e.startDate, to: start, at: new Date().toISOString() }].slice(-50);
    e.startDate = start; e.admissionLinked = first?.id === e.id && start === s.admissionDate;
    e.updatedAt = new Date().toISOString(); setFirstMonth(e); saveDb();
    return send(res, 200, { ok: true, ...result, fees: feeSummary(s) });
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}

// ভর্তি হওয়া মডিউলের ছাড় বদলানো — টাকা বা শতাংশে। আগে প্রিভিউ (আগের / নতুন হিসাব), তারপর সংরক্ষণ; ফি-র বেশি ছাড় হয় না।
// মাসিক মডিউলে ছাড় প্রতি মাসের ফি থেকে কমে, আর আগের মাসগুলোও নতুন হারে ধরা হয়; আগের পেমেন্ট যেমন ছিল তেমনই থাকে।
async function previousDueAction(req, res) {
  const b = await readBody(req), requestId = str(b.requestId, 80);
  const rows = (Array.isArray(b.entries) ? b.entries : [b]).map(r => ({ studentId: str(r.studentId, 40), amount: Number(r.amount), note: str(r.note || b.note, 300) })).sort((a,b)=>a.studentId.localeCompare(b.studentId));
  if (!rows.length || rows.length > 1000 || new Set(rows.map(r=>r.studentId)).size !== rows.length) return send(res, 400, { error: "শিক্ষার্থী নির্বাচন ঠিক করুন" });
  for (const r of rows) {
    const s = db.students.find(s => s.id === r.studentId);
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    if (Array.isArray(b.entries) && (!b.batchId || s.batchId !== b.batchId)) return send(res, 409, { error: "শিক্ষার্থীর ব্যাচ বদলেছে। তালিকা আবার খুলুন।" });
    if (!Number.isSafeInteger(r.amount) || r.amount <= 0 || r.amount > 10000000 || !requestId) return send(res, 400, { error: "সঠিক টাকার পরিমাণ দিন" });
  }
  const existing = db.enrollments.filter(e => e.kind === "previous_due" && e.requestId === requestId).sort((a,b)=>a.studentId.localeCompare(b.studentId));
  if (existing.length) {
    const same = existing.length === rows.length && rows.every((r,i)=>existing[i].studentId === r.studentId && existing[i].fee === r.amount && existing[i].note === r.note);
    return send(res, same ? 200 : 409, same ? { ok: true, item: existing[0], count: existing.length } : { error: "অনুরোধটি বদলেছে। ফর্ম আবার খুলুন।" });
  }
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-previous-due-${Date.now()}.json`));
  try {
    const items = rows.map(r => ({ id: uid("enr"), studentId: r.studentId, courseId: "__previous_due", kind: "previous_due", requestId, note: r.note, fee: r.amount, feeLocked: true, discount: 0, chapters: [], startDate: today(), status: "active", createdAt: new Date().toISOString() }));
    db.enrollments.push(...items);
    saveDb();
    return send(res, 200, { ok: true, item: items[0], count: items.length });
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}
async function sessionCourseFeeAction(req, res) {
  const input = await readBody(req), session = str(input.session, 40), courseId = str(input.courseId, 60), fee = Number(input.fee);
  const course = db.courses.find(c => c.id === courseId);
  if (!session || !course || !["once", "monthly"].includes(course.feeType) || input.fee === "" || input.fee == null || !Number.isInteger(fee) || fee < 0 || fee > 1e7) return send(res, 400, { error: "সেশন, কোর্স ও সঠিক ফি দিন" });
  const ids = new Set(db.students.filter(s => s.session === session).map(s => s.id));
  const list = db.enrollments.filter(e => ids.has(e.studentId) && e.courseId === courseId);
  const rows = list.map(e => ({ id: e.id, studentId: e.studentId, before: enrollmentDue(e).due, after: enrollmentDue({ ...e, fee, feeLocked: true, discount: 0, discountPct: 0 }).due }));
  const changed = list.filter(e => num(e.fee) !== fee || num(e.discount) !== 0 || num(e.discountPct) !== 0);
  const result = { monthly: course.feeType === "monthly", ruleChanged: course.sessionFees?.[session] !== fee, session, course: course.name, fee, students: new Set(list.map(e => e.studentId)).size, changed: changed.length, before: rows.reduce((t,r)=>t+r.before,0), after: rows.reduce((t,r)=>t+r.after,0) };
  const token = crypto.createHash("sha256").update(JSON.stringify({ session, courseId, fee, list, sessionFees: course.sessionFees })).digest("hex");
  if (input.commit !== true) return send(res, 200, { ...result, token });
  if (input.token !== token) return send(res, 409, { error: "তথ্য বদলেছে। আবার হিসাব দেখুন" });
  if (!changed.length && course.sessionFees?.[session] === fee) return send(res, 200, { ok: true, ...result });
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-session-fee-${Date.now()}.json`));
  try {
    const at = new Date().toISOString();
    course.sessionFees = { ...(course.sessionFees || {}), [session]: fee };
    for (const e of changed) {
      e.discountHistory = [...(e.discountHistory || []), { from: num(e.discount), to: 0, pct: 0, feeFrom: num(e.fee), feeTo: fee, at, reason: "Session course fee adjustment", session }].slice(-50);
      if (!e.feeLocked) e.feeBefore = num(e.fee);
      e.fee = fee; e.feeLocked = true; e.discount = 0; delete e.discountPct; e.updatedAt = at;
    }
    saveDb();
    return send(res, 200, { ok: true, ...result });
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}

async function enrollmentMonthFeeAction(req, res) {
  const input = await readBody(req), e = db.enrollments.find(e => e.id === str(input.id,60));
  const month = str(input.month,7), reason = str(input.reason,300), reset = input.reset === true, fee = Number(input.fee);
  if (!e || db.courses.find(c=>c.id===e.courseId)?.feeType !== "monthly") return send(res,404,{error:"মাসিক মডিউল পাওয়া যায়নি"});
  const before = enrollmentDue(e), row = before.breakdown.find(r=>r.month===month);
  if (!row || !reason || (!reset && (input.fee === "" || input.fee == null || !Number.isSafeInteger(fee) || fee < 0 || fee > 1e7))) return send(res,400,{error:"সঠিক মাস, ফি ও সংশোধনের কারণ দিন"});
  const proposed = {...e, monthFeeOverrides:{...(e.monthFeeOverrides || {})}};
  if (reset) delete proposed.monthFeeOverrides[month]; else proposed.monthFeeOverrides[month]={fee,reason};
  const after = enrollmentDue(proposed), next = after.breakdown.find(r=>r.month===month);
  const result = {month,before:row.fee,after:next.fee,totalBefore:before.due,totalAfter:after.due};
  const token = crypto.createHash("sha256").update(JSON.stringify({e,month,reason,reset,fee:reset?null:fee,result})).digest("hex");
  if (input.commit !== true) return send(res,200,{...result,token});
  if (input.token !== token) return send(res,409,{error:"হিসাব বদলেছে। আবার প্রিভিউ দেখে সেভ করুন"});
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE,path.join(BACKUPS,`before-month-fee-${Date.now()}.json`));
  try {
    e.monthFeeHistory = [...(e.monthFeeHistory || []),{month,from:row.fee,to:next.fee,reason,reset,at:new Date().toISOString()}];
    e.monthFeeOverrides = proposed.monthFeeOverrides; e.updatedAt = new Date().toISOString(); saveDb();
    return send(res,200,{ok:true,...result});
  } catch(error) {db=JSON.parse(original);writeJsonAtomic(DB_FILE,db);throw error;}
}

async function enrollmentDiscountAction(req, res) {
  const input = await readBody(req);
  const e = db.enrollments.find(x => x.id === str(input?.id, 60));
  const s = e && db.students.find(x => x.id === e.studentId);
  if (!s) return send(res, 404, { error: "মডিউলে ভর্তির রেকর্ড পাওয়া যায়নি" });
  // এই শিক্ষার্থীর নিজস্ব ফি: টাকা দিলে সেটাই ভর্তির তারিখ থেকে সব মাসে ধরা হয় (মডিউলের ফি যাই হোক); "ফিরুন" দিলে আগের ফি-তে ফেরে
  const reset = input.feeReset === true && !!e.feeLocked, hasFee = !reset && input.fee !== null && input.fee !== undefined && input.fee !== "";
  const feeNum = Number(input.fee); // "abc" যেন ০ ধরে না নেয়
  if (hasFee && !(Number.isFinite(feeNum) && feeNum >= 0 && feeNum <= 1e7)) return send(res, 400, { error: "ফি-র টাকা সঠিক দিন" });
  const newFee = reset ? num(e.feeBefore) : hasFee ? Math.round(feeNum) : num(e.fee);
  const feeChanged = newFee !== num(e.fee);
  const percent = input.mode === "percent", keep = input.value === null || input.value === undefined || input.value === "", value = num(input.value);
  if (!keep && (!(value >= 0) || (percent && value > 100))) return send(res, 400, { error: percent ? "শতাংশ ০ থেকে ১০০-র মধ্যে দিন" : "ছাড় ০ বা তার বেশি দিন" });
  // ছাড়ের ঘর ফাঁকা = আগের ছাড় যেমন (শতাংশ থাকলে শতাংশই, নতুন ফি-র ওপর)। শতাংশ দিলে প্রতি মাসের আসল ফি-র সেই শতাংশ; টাকা দিলে প্রতি মাসের ফি থেকে ঠিক সেই টাকা
  const pct = keep ? Math.min(100, Math.max(0, num(e.discountPct))) : percent ? value : 0;
  const discount = pct > 0 ? Math.round(newFee * pct / 100) : Math.min(newFee, keep ? num(e.discount) : Math.max(0, Math.round(value)));
  const proposedEnr = { ...e, fee: newFee, discount, discountPct: pct };
  if (reset) delete proposedEnr.feeLocked; else if (feeChanged) proposedEnr.feeLocked = true;
  const before = enrollmentDue(e), after = enrollmentDue(proposedEnr), fees = feeSummary(s);
  const result = { fee: num(e.fee), locked: !!e.feeLocked, current: { fee: num(e.fee), discount: num(e.discount), pct: num(e.discountPct) || 0, due: before.due, net: before.net }, proposed: { fee: newFee, locked: !!proposedEnr.feeLocked, feeChanged, discount, pct, percent: newFee ? Math.round(discount / newFee * 1000) / 10 : 0, due: after.due, net: after.net, monthly: !!after.monthly, balance: fees.balance - before.due + after.due } };
  const token = crypto.createHash("sha256").update(JSON.stringify({ enrollment: e, result })).digest("hex");
  if (input.commit !== true) return send(res, 200, { ...result, token });
  if (input.token !== token) return send(res, 409, { error: "হিসাব বদলেছে। আবার প্রিভিউ দেখে সংরক্ষণ করুন" });
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-fee-discount-${Date.now()}.json`));
  try {
    const at = new Date().toISOString();
    e.discountHistory = [...(e.discountHistory || []), { from: num(e.discount), to: discount, pct, feeFrom: num(e.fee), feeTo: newFee, at }].slice(-50);
    if (reset) { e.fee = newFee; delete e.feeLocked; delete e.feeBefore; }
    else if (feeChanged) { if (!e.feeLocked) e.feeBefore = num(e.fee); e.fee = newFee; e.feeLocked = true; }
    e.discount = discount; if (pct > 0) e.discountPct = pct; else delete e.discountPct;
    e.updatedAt = at; saveDb();
    return send(res, 200, { ok: true, ...result, fees: feeSummary(s) });
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}

// পেমেন্ট সম্পাদনা: রসিদ নম্বর একই থাকে; আগে প্রিভিউ (বকেয়া কত হবে), তারপর কারণসহ সংরক্ষণ — আগের মান ইতিহাসে জমা থাকে
const PAY_EDIT_FIELDS = ["amount", "discount", "month", "method", "date", "note"];
async function paymentEditAction(req, res) {
  const input = await readBody(req);
  const p = db.payments.find((x) => x.id === str(input?.id, 60));
  if (!p) return send(res, 404, { error: "পেমেন্ট পাওয়া যায়নি" });
  const s = db.students.find((x) => x.id === p.studentId);
  // যে ঘর পাঠানো হয়নি সেটা আগের মানই থাকে (মুছে যায় না)
  const amount = Math.round(Number(input.amount)), discount = input.discount === undefined ? num(p.discount) : input.discount === "" || input.discount === null ? 0 : Math.round(Number(input.discount));
  if (!(Number.isFinite(amount) && amount >= 0 && amount <= 1e7)) return send(res, 400, { error: "টাকার অঙ্ক সঠিক দিন" });
  if (!(Number.isFinite(discount) && discount >= 0 && discount <= 1e7)) return send(res, 400, { error: "ছাড়ের অঙ্ক সঠিক দিন" });
  if (!(amount > 0 || discount > 0)) return send(res, 400, { error: "টাকার পরিমাণ বা ছাড় দিন" });
  const date = str(input.date, 10) || p.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: "তারিখ সঠিক দিন" });
  const month = input.month === undefined ? str(p.month, 7) : str(input.month, 7);
  if (month && !/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { error: "মাস সঠিক দিন" });
  const before = Object.fromEntries(PAY_EDIT_FIELDS.map((k) => [k, p[k] ?? (k === "amount" || k === "discount" ? 0 : "")]));
  const after = { amount, discount, month, method: str(input.method, 30) || p.method || "নগদ", date, note: input.note === undefined ? str(p.note, 300) : str(input.note, 300) };
  const changed = PAY_EDIT_FIELDS.filter((k) => String(before[k]) !== String(after[k]));
  const credit = (x) => num(x.amount) + num(x.discount), fees = s ? feeSummary(s) : { balance: 0 };
  const result = { id: p.id, receiptNo: p.receiptNo, student: s ? s.name : p.studentId, before, after, changed, balance: { before: fees.balance, after: fees.balance + credit(before) - credit(after) } };
  const token = crypto.createHash("sha256").update(JSON.stringify({ p, after })).digest("hex");
  if (input.commit !== true) return send(res, 200, { ...result, token });
  if (input.token !== token) return send(res, 409, { error: "হিসাব বদলেছে। আবার প্রিভিউ দেখে সংরক্ষণ করুন" });
  const reason = str(input.reason, 200);
  if (!changed.length) return send(res, 400, { error: "কিছু বদলানো হয়নি" });
  if (reason.length < 2) return send(res, 400, { error: "কেন বদলাচ্ছেন — কারণ লিখুন" });
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-payment-edit-${Date.now()}.json`));
  try {
    const at = new Date().toISOString();
    p.editHistory = [...(p.editHistory || []), { at, reason, from: before, to: after, changed }].slice(-50);
    Object.assign(p, after, { edited: true, updatedAt: at });
    saveDb();
    return send(res, 200, { ok: true, ...result, item: p, fees: s ? feeSummary(s) : null });
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}

// Gallery bulk deletion keeps private copies before removing the public records.
async function galleryDeleteAction(req, res) {
  const body = await readBody(req, 1024 * 1024);
  if (!body || !Array.isArray(body.ids) || !body.ids.length || body.ids.length > 5000 || body.ids.some(id => typeof id !== "string" || !/^[\w-]{1,100}$/.test(id))) return send(res, 400, { error: "মোছার জন্য ছবি নির্বাচন করুন (সর্বোচ্চ ৫০০০টি)" });
  const ids = new Set(body.ids), targets = db.gallery.filter(g => ids.has(g.id));
  if (!targets.length) return send(res, 200, { ok: true, deleted: 0, skipped: ids.size });
  const tag = uid("gallery-deleted"), archived = [];
  for (const g of targets) {
    const file = imgFile("gallery", g);
    let copy = "";
    if (file && fs.existsSync(file)) { copy = `${tag}-${g.id}${g.image.ext}`; fs.copyFileSync(file, path.join(BACKUPS, copy)); }
    archived.push({ item: g, imageBackup: copy });
  }
  writeJsonAtomic(path.join(BACKUPS, `${tag}.json`), { deletedAt: new Date().toISOString(), items: archived });
  const original = JSON.stringify(db);
  try { db.gallery = db.gallery.filter(g => !ids.has(g.id)); saveDb(); }
  catch (e) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw e; }
  targets.forEach(g => dropImg("gallery", g));
  return send(res, 200, { ok: true, deleted: targets.length, skipped: ids.size - targets.length });
}

// One-time repair of the initial enrollment confirmed by the owner on 2026-11-04.
// Exact guards keep later modules and all other student records untouched.
function repairConfirmedAdmissionStart() {
  const key = "admission-start-280001-20261104";
  if (db.meta?.repairs?.[key]) {
    const repaired = db.enrollments.find(x => x.id === db.meta.repairs[key].enrollmentId);
    console.info("Confirmed admission date repair verified", JSON.stringify({ startDate: repaired?.startDate, due: repaired && enrollmentDue(repaired).due }));
    return false;
  }
  const s = db.students.find(x => x.id === "280001" && x.admissionDate === "2026-10-12");
  const e = s && db.enrollments.find(x => x.studentId === s.id);
  const c = e && db.courses.find(x => x.id === e.courseId);
  if (!e || e.startDate !== "2026-11-04" || c?.feeType !== "monthly" || Number(c.fee) !== 1000) return false;
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-confirmed-admission-start-${Date.now()}.json`));
  try {
    const at = new Date().toISOString();
    e.startDateHistory = [...(e.startDateHistory || []), { from: e.startDate, to: s.admissionDate, at }].slice(-50);
    e.startDate = s.admissionDate; e.admissionLinked = true; e.updatedAt = at;
    setFirstMonth(e);
    db.meta ||= {}; db.meta.repairs ||= {};
    db.meta.repairs[key] = { at, enrollmentId: e.id, startDate: e.startDate };
    saveDb(); console.info("Confirmed admission date repair applied"); return true;
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}

// Owner-authorized one-time renumbering: keep every linked record with its student.
function renumberStudentsByAdmission() {
  const key = "student-ids-admission-order-20261104";
  if (db.meta?.repairs?.[key]) return false;
  const ordered = [...db.students].sort((a,b) => String(a.admissionDate || "9999").localeCompare(String(b.admissionDate || "9999")) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)));
  const counters = {}, mapping = {};
  for (const s of ordered) { const yy = sessionYY(s.session); mapping[s.id] = yy + String(counters[yy] = (counters[yy] || 0) + 1).padStart(4,"0"); }
  if (new Set(Object.values(mapping)).size !== ordered.length || Object.keys(mapping).length !== ordered.length) throw new Error("Cannot renumber duplicate student IDs");
  const original = JSON.stringify(db), oldLogins = [...logins], at = new Date().toISOString(), tag = `before-admission-id-order-${Date.now()}`;
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `${tag}.json`));
  const to = id => mapping[id] || id;
  const files = new Map();
  for (const s of ordered) for (const kind of ["s","p","o","po"]) for (const id of [s.id,to(s.id)]) {
    const file = photoFile(kind,id);
    if (!files.has(file)) files.set(file,fs.existsSync(file) ? fs.readFileSync(file) : null);
  }
  for (const [file,data] of files) if (data) fs.writeFileSync(path.join(BACKUPS,`${tag}-${path.basename(file)}`),data);
  const rekey = value => Object.fromEntries(Object.entries(value || {}).map(([id,v]) => [to(id),v]));
  function references(value) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(references); return; }
    for (const [field,v] of Object.entries(value)) {
      if (["studentId","sid"].includes(field) && typeof v === "string") value[field] = to(v);
      else if (field === "studentIds" && Array.isArray(v)) value[field] = v.map(to);
      else references(v);
    }
  }
  try {
    for (const [collection,records] of Object.entries(db)) if (collection !== "meta" && collection !== "students") references(records);
    for (const ex of db.exams) ex.marks = rekey(ex.marks);
    for (const quiz of db.quizzes) quiz.attempts = rekey(quiz.attempts);
    for (const hw of db.homework) hw.checks = rekey(hw.checks);
    for (const day of Object.keys(db.attendance)) db.attendance[day] = rekey(db.attendance[day]);
    for (const field of ["absentSent","monthlySent","feeSent"]) for (const day of Object.keys(db[field] || {})) db[field][day] = db[field][day].map(to);
    for (const lead of db.leads) for (const src of lead.sources || []) if (src.type === "qna" && mapping[src.ref]) src.ref = to(src.ref);
    for (const receipt of db.meta?.admissionImports || []) if (Array.isArray(receipt.ids)) receipt.ids = receipt.ids.map(to);
    for (const [file,data] of files) if (data) fs.unlinkSync(file);
    for (const s of ordered) {
      const old = s.id;
      for (const kind of ["s","p","o","po"]) { const data = files.get(photoFile(kind,old)); if (data) fs.writeFileSync(photoFile(kind,to(old)),data); }
      s.id = to(old);
    }
    const targetFiles = new Set(ordered.flatMap(s => ["s","p","o","po"].map(k => photoFile(k,s.id))));
    for (const [file,data] of files) if (data && !targetFiles.has(file) && fs.existsSync(file)) fs.unlinkSync(file);
    db.students = ordered;
    // Retire old student sessions so a reused numeric ID can never open another profile.
    for (const [token,session] of logins) if (session.role === "student") logins.delete(token);
    saveLogins();
    db.meta ||= {}; db.meta.repairs ||= {};
    db.meta.repairs[key] = { at, mapping, backup:`${tag}.json`, count:ordered.length, changed:ordered.filter(s => Object.entries(mapping).some(([from,to]) => to === s.id && from !== to)).length };
    saveDb();
    console.info("Admission ID order migration completed", JSON.stringify({count:ordered.length,changed:db.meta.repairs[key].changed,mapping}));
    return true;
  } catch (error) {
    db = JSON.parse(original); logins.clear(); for (const [token,session] of oldLogins) logins.set(token,session);
    for (const [file,data] of files) { if (data) fs.writeFileSync(file,data); else if (fs.existsSync(file)) fs.unlinkSync(file); }
    writeJsonAtomic(DB_FILE,db); saveLogins(); throw error;
  }
}

// ---------- রাউটার ----------
const PROFILE_REQUIRED = { name: "নাম (বাংলা)", nameEn: "নাম (ইংরেজি)", dob: "জন্ম তারিখ", gender: "লিঙ্গ", phone: "শিক্ষার্থীর মোবাইল", guardianName: "অভিভাবকের নাম", guardianPhone: "অভিভাবকের মোবাইল", address: "বর্তমান ঠিকানা", permanentAddress: "স্থায়ী ঠিকানা", college: "কলেজ", klass: "শ্রেণি", group: "বিভাগ" };
function studentProfileCompletion(student) {
  const missing = Object.entries(PROFILE_REQUIRED).filter(([key]) => !String(key === "permanentAddress" && student.sameAddress ? student.address || "" : student[key] || "").trim()).map(([key, label]) => ({ key, label }));
  return { complete: !missing.length, missing, total: Object.keys(PROFILE_REQUIRED).length };
}
async function updateStudentProfile(req, res, student) {
  const body = await readBody(req, 64 * 1024);
  if ((body.gender ?? student.gender) && !["M", "F", "O"].includes(body.gender ?? student.gender)) return send(res, 400, { error: "লিঙ্গ বেছে নিন" });
  const current = STUDENT_KEYS(student), submitted = STUDENT_KEYS({ ...student, ...body });
  const baseline = body.profileBase && typeof body.profileBase === "object" ? STUDENT_KEYS(body.profileBase) : null;
  if (body.profileBase && (body.profileBase.pendingProfile?.version || "") !== (student.pendingProfile?.version || "")) return send(res,409,{error:"সংশোধনের অনুরোধ বদলেছে। পেজ রিফ্রেশ করে আবার খুলুন"});
  if (!student.gender) current.gender = "";
  if (baseline && !body.profileBase.gender) baseline.gender = "";
  const edits = {};
  for (const key of Object.keys(current)) {
    if (baseline && submitted[key] === baseline[key]) continue;
    if (baseline && current[key] !== baseline[key] && submitted[key] !== current[key]) return send(res, 409, { error: "অ্যাডমিন তথ্য বদলেছেন। পেজ রিফ্রেশ করে আবার ফর্ম খুলুন" });
    edits[key] = submitted[key];
  }
  const clean = STUDENT_KEYS({ ...student, ...edits });
  if (!body.gender && !student.gender) clean.gender = "";
  if (clean.dob && (!importValidDate(clean.dob) || clean.dob >= today())) return send(res, 400, { error: "সঠিক জন্ম তারিখ দিন" });
  for (const key of ["phone", "whatsapp", "fatherPhone", "motherPhone", "guardianPhone", "refPhone"]) if (clean[key] && !/^01\d{9}$/.test(clean[key])) return send(res, 400, { error: "মোবাইল নম্বর ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে" });
  if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) return send(res, 400, { error: "সঠিক ইমেইল দিন" });
  if (clean.sscGpa && (!Number.isFinite(Number(clean.sscGpa)) || Number(clean.sscGpa) < 0 || Number(clean.sscGpa) > 5)) return send(res, 400, { error: "SSC GPA ০ থেকে ৫-এর মধ্যে দিন" });
  for (const key of Object.keys(current)) if (typeof current[key] !== 'boolean' && String(current[key] ?? '').trim() && !String(clean[key] ?? '').trim()) return send(res,400,{error:(PROFILE_LABELS[key] || key) + ' আগে দেওয়া আছে। ঘরটি খালি করা যাবে না; নতুন তথ্য দিয়ে বদলান।'});
  const original = JSON.stringify(student);
  const changes = Object.fromEntries(Object.entries(student.pendingProfile?.changes || {}).filter(([key]) => ["fatherPhone", "motherPhone", "guardianPhone"].includes(key))), additions = {};
  const filled = value => typeof value === "boolean" ? value : String(value ?? "").trim() !== "";
  for (const key of Object.keys(current)) {
    if (clean[key] === current[key]) continue;
    if (["fatherPhone", "motherPhone", "guardianPhone"].includes(key) && filled(current[key])) changes[key] = { from: current[key], to: clean[key], label: PROFILE_LABELS[key] || key };
    else additions[key] = clean[key];
  }
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-profile-${student.id}-${Date.now()}.json`));
  try {
    Object.assign(student, additions, { profileUpdatedBy: "student" });
    if (Object.keys(changes).length) student.pendingProfile = { version: uid("profile"), submittedAt: new Date().toISOString(), changes };
    else delete student.pendingProfile;
    delete student.profileReview;
    if (studentProfileCompletion(student).complete) student.profileCompletedAt = new Date().toISOString();
    saveDb();
  }
  catch (error) { Object.keys(student).forEach(k => delete student[k]); Object.assign(student, JSON.parse(original)); throw error; }
  await smsChangedStudentContact(student, JSON.parse(original));
  return send(res, 200, { ok: true, profileCompletion: studentProfileCompletion(student), pending: Object.keys(changes).length, saved: Object.keys(additions).length });
}
const PROFILE_LABELS = { ...PROFILE_REQUIRED, bloodGroup:"রক্তের গ্রুপ", religion:"ধর্ম", nationality:"জাতীয়তা", phone2:"অতিরিক্ত মোবাইল", whatsapp:"হোয়াটসঅ্যাপ", email:"ইমেইল", fatherName:"বাবার নাম", fatherOccupation:"বাবার পেশা", fatherPhone:"বাবার মোবাইল", motherName:"মায়ের নাম", motherOccupation:"মায়ের পেশা", motherPhone:"মায়ের মোবাইল", guardianRelation:"অভিভাবকের সাথে সম্পর্ক", guardianOccupation:"অভিভাবকের পেশা", sameAddress:"বর্তমান ঠিকানাই স্থায়ী ঠিকানা", sscExam:"পরীক্ষা", sscSchool:"SSC প্রতিষ্ঠান", sscBoard:"SSC বোর্ড", sscGroup:"SSC বিভাগ", sscYear:"SSC সাল", sscGpa:"SSC GPA", sscRoll:"SSC রোল", sscReg:"SSC রেজিস্ট্রেশন নম্বর", collegeRoll:"কলেজ রোল", subject1:"বিষয়–১", subject2:"বিষয়–২", subject3:"বিষয়–৩", subject4:"৪র্থ বিষয়", groupSubjects:"গ্রুপ বিষয়", fourthSubject:"৪র্থ বিষয় (অতিরিক্ত)", source:"ভর্তির উৎস", refName:"রেফারেন্সকারীর নাম", refPhone:"রেফারেন্সকারীর মোবাইল", refOccupation:"রেফারেন্সকারীর পেশা" };
function approvedProfileContacts(student) {
  return Object.fromEntries(['fatherPhone','motherPhone','guardianPhone'].map(key => {
    const last = [...(student.profileChangeHistory || [])].reverse().find(entry => entry.changes?.[key]);
    return [key, !!(last?.status === 'approved' && last.changes[key].to === student[key])];
  }));
}
async function reviewStudentProfile(req, res) {
  const body = await readBody(req), student = db.students.find(s => s.id === str(body.id,40));
  const pending = student?.pendingProfile;
  if (!pending || !["approve","reject"].includes(body.action)) return send(res,400,{error:"তথ্য সংশোধনের অনুরোধ পাওয়া যায়নি"});
  if (body.version !== pending.version) return send(res,409,{error:"অনুরোধ বদলেছে। আবার খুলে দেখুন"});
  const current = STUDENT_KEYS(student), allowed = new Set(Object.keys(current));
  if (!student.gender) current.gender = "";
  if (Object.entries(pending.changes).some(([key,change])=>!allowed.has(key) || (body.action === "approve" && current[key] !== change.from))) return send(res,409,{error:"মূল তথ্য বদলেছে। শিক্ষার্থীকে নতুন করে সংশোধন পাঠাতে বলুন"});
  const original = JSON.stringify(student), at = new Date().toISOString();
  fs.copyFileSync(DB_FILE,path.join(BACKUPS,`before-profile-review-${student.id}-${Date.now()}.json`));
  try {
    if (body.action === "approve") for (const [key,change] of Object.entries(pending.changes)) student[key] = change.to;
    student.profileReview = { status: body.action === "approve" ? "approved" : "rejected", at, count: Object.keys(pending.changes).length };
    student.profileChangeHistory = [...(student.profileChangeHistory || []),{...pending,...student.profileReview}].slice(-20);
    delete student.pendingProfile; saveDb();
  } catch(error) { Object.keys(student).forEach(k=>delete student[k]); Object.assign(student,JSON.parse(original)); throw error; }
  return send(res,200,{ok:true});
}
// Settle legacy general-detail requests; protected family contacts still require review.
function settleGeneralProfileRequests() {
  const protectedKeys = new Set(['fatherPhone','motherPhone','guardianPhone']);
  const plans = [];
  for (const student of db.students) {
    const pending = student.pendingProfile;
    if (!pending?.changes) continue;
    const current = STUDENT_KEYS(student); if (!student.gender) current.gender = '';
    const changes = Object.fromEntries(Object.entries(pending.changes).filter(([key,change]) => !protectedKeys.has(key) && Object.hasOwn(current,key) && (current[key] === change.from || current[key] === change.to)));
    if (Object.keys(changes).length) plans.push({student,pending,changes});
  }
  if (!plans.length) return {students:0,fields:0};
  fs.copyFileSync(DB_FILE,path.join(BACKUPS,`before-general-profile-settlement-${Date.now()}.json`));
  const snapshots = plans.map(({student}) => [student,JSON.stringify(student)]), at = new Date().toISOString();
  try {
    for (const {student,pending,changes} of plans) {
      for (const [key,change] of Object.entries(changes)) student[key] = change.to;
      const remaining = Object.fromEntries(Object.entries(pending.changes).filter(([key]) => !Object.hasOwn(changes,key)));
      student.profileChangeHistory = [...(student.profileChangeHistory || []),{...pending,changes,status:'approved',auto:true,at,count:Object.keys(changes).length}].slice(-20);
      if (Object.keys(remaining).length) student.pendingProfile = {...pending,version:uid('profile'),changes:remaining};
      else { delete student.pendingProfile; student.profileReview = {status:'approved',auto:true,at,count:Object.keys(changes).length}; }
      if (studentProfileCompletion(student).complete) student.profileCompletedAt ||= at;
    }
    saveDb();
  } catch(error) { for (const [student,json] of snapshots) { Object.keys(student).forEach(k=>delete student[k]); Object.assign(student,JSON.parse(json)); } throw error; }
  return {students:plans.length,fields:plans.reduce((n,p)=>n+Object.keys(p.changes).length,0)};
}
settleGeneralProfileRequests();
// শিক্ষার্থীর নিজের ছবি দেওয়া — অনুমোদন ছাড়াই সাথে সাথে চালু হয় (প্রথমবার বা বদলে)। আগের ছবি ব্যাকআপে থাকে; দিনে সর্বোচ্চ ১০ বার।
async function studentPhotoRequest(req, res, student) {
  const b = await readBody(req, 3 * 1024 * 1024);
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo || ""));
  const bytes = match && Buffer.from(match[1], "base64");
  if (!bytes || bytes.length < 100 || bytes.length > 400 * 1024 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return send(res, 400, { error: "সঠিক JPG ছবি দিন (৪০০ KB-এর মধ্যে)" });
  const now = Date.now(), recent = (student.photoUploads || []).filter((t) => now - Date.parse(t) < 864e5);
  if (recent.length >= 10) return send(res, 429, { error: "আজ অনেকবার ছবি বদলানো হয়েছে — কাল আবার চেষ্টা করুন" });
  const file = photoFile("s", student.id), ofile = photoFile("o", student.id);
  const old = fs.existsSync(file) ? fs.readFileSync(file) : null, oldO = fs.existsSync(ofile) ? fs.readFileSync(ofile) : null, orig = originalBytes(b.original), snapshot = JSON.stringify(student);
  try {
    if (old) fs.writeFileSync(path.join(BACKUPS, `photo-self-${now}-${student.id}-previous.jpg`), old);
    fs.writeFileSync(file, bytes);
    if (orig) fs.writeFileSync(ofile, orig); else removePhoto("o", student.id);
    const at = new Date(now).toISOString();
    student.photo = true; student.photoReview = { status: "approved", at, auto: true }; student.photoUploads = [...recent, at];
    delete student.pendingPhoto; removePhoto("p", student.id); removePhoto("po", student.id);
    saveDb();
    return send(res, 200, { ok: true, photo: true });
  } catch (error) {
    Object.keys(student).forEach((k) => delete student[k]); Object.assign(student, JSON.parse(snapshot));
    if (old) fs.writeFileSync(file, old); else removePhoto("s", student.id);
    if (oldO) fs.writeFileSync(ofile, oldO); else removePhoto("o", student.id);
    throw error;
  }
}
// অনুমোদিত ছবিটাই সরিয়ে / ছোট-বড় করে ঠিক করা — নতুন ছবি নয়, তাই অনুমোদন লাগে না। অনুমোদিত ছবি থাকতে হবে; দিনে সর্বোচ্চ ৫ বার
async function studentPhotoAdjust(req, res, student) {
  const file = photoFile("s", student.id);
  if (!student.photo || !fs.existsSync(file)) return send(res, 400, { error: "ঠিক করার মতো অনুমোদিত ছবি নেই। নতুন ছবি পাঠান" });
  const b = await readBody(req, 600 * 1024);
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo || ""));
  const bytes = match && Buffer.from(match[1], "base64");
  if (!bytes || bytes.length < 100 || bytes.length > 400 * 1024 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return send(res, 400, { error: "সঠিক JPG ছবি দিন (৪০০ KB-এর মধ্যে)" });
  const now = Date.now(), recent = (student.photoAdjusts || []).filter((t) => now - Date.parse(t) < 864e5);
  if (recent.length >= 5) return send(res, 429, { error: "আজ অনেকবার ছবি ঠিক করা হয়েছে — কাল আবার চেষ্টা করুন" });
  const old = fs.readFileSync(file), original = JSON.stringify(student);
  try {
    fs.writeFileSync(file, bytes);
    student.photoAdjusts = [...recent, new Date(now).toISOString()];
    saveDb();
    return send(res, 200, { ok: true });
  } catch (error) { Object.keys(student).forEach((k) => delete student[k]); Object.assign(student, JSON.parse(original)); fs.writeFileSync(file, old); throw error; }
}
async function reviewStudentPhoto(req, res) {
  const b = await readBody(req), student = db.students.find(s => s.id === str(b.id, 40));
  if (!student?.pendingPhoto || !["approve", "reject"].includes(b.action)) return send(res, 400, { error: "অনুমোদনের অপেক্ষায় থাকা ছবি পাওয়া যায়নি" });
  if (b.version !== student.pendingPhoto.version) return send(res, 409, { error: "শিক্ষার্থী নতুন ছবি পাঠিয়েছে। আবার খুলে দেখুন" });
  const pending = photoFile("p", student.id), current = photoFile("s", student.id);
  if (!fs.existsSync(pending)) return send(res, 400, { error: "ছবিটি পাওয়া যায়নি। আবার পাঠাতে বলুন" });
  const tag = `photo-review-${Date.now()}-${student.id}`, original = JSON.stringify(student), old = fs.existsSync(current) ? fs.readFileSync(current) : null;
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, tag + ".json"));
  fs.copyFileSync(pending, path.join(BACKUPS, tag + "-submitted.jpg"));
  if (old) fs.writeFileSync(path.join(BACKUPS, tag + "-previous.jpg"), old);
  try {
    if (b.action === "approve") { fs.copyFileSync(pending, current); student.photo = true; }
    student.photoReview = { status: b.action === "approve" ? "approved" : "rejected", at: new Date().toISOString() };
    delete student.pendingPhoto; saveDb();
  } catch (error) { Object.keys(student).forEach(k => delete student[k]); Object.assign(student, JSON.parse(original)); if (old) fs.writeFileSync(current, old); else removePhoto("s", student.id); throw error; }
  if (b.action === "approve") { const po = photoFile("po", student.id); if (fs.existsSync(po)) fs.copyFileSync(po, photoFile("o", student.id)); else removePhoto("o", student.id); }
  removePhoto("po", student.id);
  removePhoto("p", student.id);
  return send(res, 200, { ok: true });
}
// শিক্ষার্থীর লগইনে আইডি / PIN বাংলা অঙ্কে (২৮০০৮৭), ফাঁকা জায়গা বা অদৃশ্য চিহ্নসহ লেখা হলেও ঠিক ধরা হয় (মোবাইলের বাংলা কিবোর্ড / কপি-পেস্টে এমন হয়)
const loginText = (v) => enDigits(String(v ?? "")).replace(/[\s\u200b-\u200d\ufeff]+/g, "");
function studentByLogin(idRaw, pinRaw) {
  const id = loginText(idRaw).toUpperCase(), pin = loginText(pinRaw);
  if (!id || !pin) return null;
  return db.students.find((x) => loginText(x.id).toUpperCase() === id && loginText(x.pin) === pin) || null;
}
// শিক্ষার্থীর লগইনে ভুলের তালা — আইডি ধরে: একই নেটওয়ার্কের (কোচিং-এর ওয়াইফাই / একই মোবাইল নেটওয়ার্ক) একজনের ভুলে অন্য শিক্ষার্থী আটকায় না।
// একই আইডিতে এই নেটওয়ার্ক থেকে ৫ বার ভুল হলে ৫ মিনিট শুধু সেই আইডির জন্য তালা। অনেক আইডি ঘুরে PIN আন্দাজের চেষ্টা ঠেকাতে পুরো নেটওয়ার্কের জন্য ১০ মিনিটে ৪০ বার ভুলের সীমা।
const idFails = new Map(), wideFails = new Map();
const LOCK_MS = 5 * 60e3, WIDE_WINDOW = 10 * 60e3, ID_LIMIT = 5, WIDE_LIMIT = 40;
function pruneFails(map) { if (map.size > 5000) { const now = Date.now(); for (const [k, v] of map) if (v.until <= now && now - (v.at || 0) > WIDE_WINDOW) map.delete(k); } }
const loginLocked = (ip, id) => { const now = Date.now(), a = idFails.get(ip + "|" + id), w = wideFails.get(ip); return !!((a && a.until > now) || (w && w.until > now)); };
function noteLoginFail(ip, id) {
  const now = Date.now(), k = ip + "|" + id;
  const a = idFails.get(k) || { count: 0, until: 0, at: now }; a.count++; a.at = now; if (a.count >= ID_LIMIT) { a.until = now + LOCK_MS; a.count = 0; } idFails.set(k, a);
  let w = wideFails.get(ip); if (!w || now - w.at > WIDE_WINDOW) w = { count: 0, until: (w && w.until) || 0, at: now };
  w.count++; if (w.count >= WIDE_LIMIT) { w.until = now + LOCK_MS; w.count = 0; } wideFails.set(ip, w);
  pruneFails(idFails); pruneFails(wideFails);
}
const clearLoginFails = (ip, id) => idFails.delete(ip + "|" + id);

// ---------- Admin monitoring: independent, bounded operational metadata ----------
const MONITOR_FILE=path.join(DATA,'monitoring.json');
let monitorStore=readJson(MONITOR_FILE,{items:{},history:[],heartbeat:null,balance:null});
if(!monitorStore||typeof monitorStore!=='object'||Array.isArray(monitorStore))monitorStore={};
if(!monitorStore.items||typeof monitorStore.items!=='object'||Array.isArray(monitorStore.items))monitorStore.items={};if(!Array.isArray(monitorStore.history))monitorStore.history=[];
function persistMonitor(){monitorStore.history=monitorStore.history.slice(-300);const entries=Object.entries(monitorStore.items).sort((a,b)=>String(b[1].lastSeen).localeCompare(String(a[1].lastSeen)));monitorStore.items=Object.fromEntries(entries.slice(0,250));writeJsonAtomic(MONITOR_FILE,monitorStore);}
function monitorEvent(item,event){monitorStore.history.push({id:uid('mev'),key:item.id,title:item.title,category:item.category,severity:item.severity,event,at:new Date().toISOString(),count:item.count||1});}
function recordSystemIssue(key,category='system',title='সিস্টেমে একটি ত্রুটি হয়েছে',action='আবার চেষ্টা করুন। সমস্যা থাকলে সহায়তা নিন।',href='#monitor',severity='critical'){
 const now=new Date().toISOString(),id='event:'+String(key).replace(/[^a-z0-9:_/-]/gi,'').slice(0,100),old=monitorStore.items[id];
 const item={...(old||{}),id,title,category,severity,detail:'সার্ভারে ব্যর্থতার রেকর্ড পাওয়া গেছে। কারণ নিশ্চিত না হওয়া পর্যন্ত অনুমান দেখানো হচ্ছে না।',action,href,status:'open',manual:true,count:1,firstSeen:old?.firstSeen||now,lastSeen:now,occurrences:(old?.occurrences||0)+1,readAt:null};monitorStore.items[id]=item;monitorEvent(item,old?.status==='resolved'?'reopened':'detected');try{persistMonitor();}catch{}
}
function resolveSystemIssue(key){const item=monitorStore.items['event:'+String(key).replace(/[^a-z0-9:_/-]/gi,'').slice(0,100)];if(item?.status==='open'){item.status='resolved';item.resolvedAt=new Date().toISOString();monitorEvent(item,'resolved');try{persistMonitor();}catch{}}}
function monitorHeartbeat(){const now=Date.now();if(!monitorStore.heartbeat||now-Date.parse(monitorStore.heartbeat)>240000){monitorStore.heartbeat=new Date(now).toISOString();persistMonitor();}}
function monitoringSnapshot(){
 const now=Date.now(),stamp=new Date(now).toISOString(),seen=new Set();let changed=false;
 const put=(id,count,title,category,severity,detail,action,href)=>{if(!count)return;seen.add(id);const old=monitorStore.items[id],reopened=old?.status==='resolved';const item={...(old||{}),id,count,title,category,severity,detail,action,href,status:'open',manual:false,firstSeen:reopened?stamp:old?.firstSeen||stamp,lastSeen:stamp,occurrences:(old?.occurrences||0)+(old&&!reopened?0:1),readAt:reopened||old&&old.count!==count?null:old?.readAt||null};monitorStore.items[id]=item;if(!old||reopened){monitorEvent(item,reopened?'reopened':'detected');changed=true;}if(old?.count!==count)changed=true;};
 const pending=(key,rows,title,href,detail)=>{const overdue=rows.filter(x=>{const time=Date.parse(x.createdAt||x.date);return Number.isFinite(time)&&now-time>3*86400000;}).length;put(key,rows.length,title,'pending',overdue?'warning':'pending',detail+(overdue?' তিন দিনের বেশি সময় ধরে অপেক্ষায়: '+overdue+'টি।':''), 'তালিকা খুলে যাচাই করে প্রয়োজনীয় সিদ্ধান্ত নিন।',href);};
 put('sms:config',smsCfg.enabled&&(!smsCfg.apiKey||!smsCfg.senderId)?1:0,'SMS সংযোগের সেটিংস অসম্পূর্ণ','sms','warning','SMS চালু করা আছে, কিন্তু প্রয়োজনীয় সংযোগের তথ্য সম্পূর্ণ নয়।','SMS সেটিংসে সংযোগ ও Sender ID যাচাই করুন।','#settings/sms');
 const failed=smsRetryRows(false);put('sms:failed',failed.length,'SMS পাঠানো যায়নি','sms','warning','গেটওয়ে নিশ্চিতভাবে প্রত্যাখ্যান করেছে। সফল বা অনিশ্চিত বার্তা এতে নেই।','SMS → ব্যর্থ SMS পাতায় বার্তা দেখে বেছে আবার পাঠান।','#smsFailed');
 const recent=(db.smsLog||[]).filter(l=>l.status==='unknown'&&!l.retryAttemptedAt);
 put('sms:unknown',recent.length,'SMS-এর ফল নিশ্চিত নয়','sms','warning','গেটওয়ের উত্তর নিশ্চিত পাওয়া যায়নি। শুধু পুরোনো হয়ে যাওয়াকে সমাধান ধরা হয় না।','গেটওয়ের রিপোর্টে যাচাই করুন। সরাসরি আবার পাঠালে একই SMS দুবার যেতে পারে।','#smsExpense');
 const bal=monitorStore.balance;
 const latestGateway=[...(db.smsLog||[])].reverse().find(l=>l.code!==null&&l.code!==undefined);
 put('sms:balance',latestGateway&&[1006,1007].includes(Number(latestGateway.code))&&(!bal||Date.parse(latestGateway.at||latestGateway.date)>Date.parse(bal.at)||Number(bal.value)<=0)?1:0,'SMS ব্যালেন্স বা মেয়াদের সমস্যা','sms','critical','সর্বশেষ নিশ্চিত গেটওয়ে উত্তরে ব্যালেন্স/মেয়াদের সমস্যা ছিল। এটি বর্তমান লাইভ ব্যালেন্স নয়।','ব্যালেন্স পরীক্ষা করুন; রিচার্জের পর আবার ব্যালেন্স দেখে নিন।','#sms');
 put('sms:low',bal&&now-Date.parse(bal.at)<86400000&&Number(bal.value)<50?1:0,'SMS ব্যালেন্স কম','sms',Number(bal?.value)<=0?'critical':'warning','সর্বশেষ পরীক্ষায় ৳'+(bal?.value??'—')+' ছিল। পরীক্ষার সময়: '+(bal?.at||'—'),'রিচার্জের প্রয়োজন আছে কি না দেখুন।','#sms');
 pending('pending:apps',db.applications.filter(x=>x.status==='pending'),'অনলাইন ভর্তির আবেদন অপেক্ষায়','#applications','শিক্ষার্থীর ভর্তি এখনও যাচাই/সম্পন্ন হয়নি।');
 pending('pending:onlineApps',(db.onlineApps||[]).filter(x=>x.status==='pending'),'অনলাইন কোর্সের আবেদন অপেক্ষায়','#onlineApps','অনলাইন আবেদনগুলো যাচাই প্রয়োজন।');
 pending('pending:course',(db.ocEnrolls||[]).filter(x=>x.status==='pending'),'কোর্সে প্রবেশাধিকার অনুমোদনের অপেক্ষায়','#learn','অনলাইন কোর্সের পেমেন্ট/ভর্তি যাচাই প্রয়োজন।');
 const orders=db.bookOrders||[];pending('pending:book-pay',orders.filter(x=>x.pay?.status==='submitted'&&!['cancelled','delivered'].includes(x.status)),'বইয়ের পেমেন্ট যাচাই বাকি','#books/orders','ক্রেতার দেওয়া পেমেন্টের তথ্য যাচাই করা হয়নি।');
 pending('pending:book-new',orders.filter(x=>x.status==='new'),'নতুন বইয়ের অর্ডার','#books/orders','নতুন অর্ডারে প্রয়োজনীয় ব্যবস্থা নেওয়া বাকি।');
 put('pending:delivery',orders.filter(x=>['confirmed','shipped'].includes(x.status)&&now-Date.parse(x.updatedAt||x.createdAt)>3*86400000).length,'বইয়ের ডেলিভারি দীর্ঘদিন অসম্পূর্ণ','books','warning','তিন দিনের বেশি সময় ধরে অর্ডার নিশ্চিত/পাঠানো অবস্থায় আছে।','ডেলিভারি যাচাই করুন; হাতে না পৌঁছালে সম্পন্ন চিহ্ন দেবেন না।','#books/orders');
 pending('pending:profile',db.students.filter(x=>x.pendingProfile),'তথ্য সংশোধনের অনুরোধ','#students','শিক্ষার্থীর তথ্য পরিবর্তনের অনুরোধ যাচাই করুন।');
 pending('pending:photo',db.students.filter(x=>x.pendingPhoto),'ছবি অনুমোদনের অনুরোধ','#students','নতুন ছবি জমা আছে; অনুমোদন বাকি।');
 pending('pending:qna',(db.qna||[]).filter(x=>x.status!=='answered'),'প্রশ্নের উত্তর দেওয়া বাকি','#qna','প্রশ্নোত্তর বক্সে উত্তরহীন প্রশ্ন রয়েছে।');
 pending('pending:leads',(db.leads||[]).filter(x=>x.status==='new'),'নতুন সম্ভাব্য শিক্ষার্থী','#leads','নতুন যোগাযোগ/ভর্তির খোঁজে ফলোআপ বাকি।');
 put('books:stock',(db.books||[]).filter(x=>x.active!==false&&Number(x.stock)<=5).length,'বই ও শিটের স্টক কম','books','warning','চালু বই/শিটের মজুত পাঁচ কপি বা কম।','স্টক মিলিয়ে প্রয়োজনমতো নতুন স্টক যোগ করুন।','#books');
 put('banners:expiring',(db.banners||[]).filter(x=>x.active&&x.expiresAt&&Date.parse(x.expiresAt)>now&&Date.parse(x.expiresAt)-now<2*86400000).length,'বিজ্ঞাপনের মেয়াদ শিগগির শেষ','website','warning','দুই দিনের মধ্যে মেয়াদ শেষ হবে।','প্রয়োজনে শেষ তারিখ বদলান, অথবা বিজ্ঞাপন স্বাভাবিকভাবে শেষ হতে দিন।','#banners');
 const locked=[...loginFails.values()].filter(x=>x.until>now).length;put('security:blocked',locked,'বারবার ভুল লগইনের চেষ্টা','security','warning','অতিরিক্ত ব্যর্থ চেষ্টার কারণে সাময়িক ব্লক সক্রিয়। এটি অনুপ্রবেশ নিশ্চিত হওয়ার প্রমাণ নয়।','নিজের লগইনের চেষ্টা কি না যাচাই করুন। PIN/পাসওয়ার্ড কারও সঙ্গে শেয়ার করবেন না।','#settings/security');
 const beat=monitorStore.heartbeat;put('automation:late',beat&&now-Date.parse(beat)>20*60000?1:0,'অটোমেশন পর্যবেক্ষণের সময় পেরিয়েছে','automation','warning','শেষ পর্যবেক্ষিত শিডিউলার চালানোর পর ২০ মিনিটের বেশি হয়েছে।','সার্ভার ও শিডিউলারের অবস্থা দেখুন; পুরোনো কাজ অন্ধভাবে আবার চালাবেন না।','#autoSms');
 let dbHealth='ok',backupDate='';try{const stored=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));if(!Array.isArray(stored.students))throw Error('shape');}catch{dbHealth='error';}
 put('storage:read',dbHealth==='error'?1:0,'সংরক্ষিত ডেটা পড়তে সমস্যা','database','critical','ডেটাবেস ফাইল পড়া বা কাঠামো যাচাই ব্যর্থ হয়েছে।','নতুন তথ্য পরিবর্তনের আগে সার্ভার/স্টোরেজ ও নিরাপদ ব্যাকআপ যাচাই করুন।','#settings/backup');
 try{backupDate=fs.readdirSync(BACKUPS).filter(x=>/^database-\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().at(-1)?.slice(9,19)||'';}catch{}
 put('backup:stale',!backupDate||now-Date.parse(backupDate+'T00:00:00Z')>3*86400000?1:0,'সাম্প্রতিক স্বয়ংক্রিয় ব্যাকআপ যাচাই প্রয়োজন','backup','warning','সর্বশেষ পাওয়া স্বয়ংক্রিয় ব্যাকআপ: '+(backupDate||'পাওয়া যায়নি'),'ব্যাকআপ ডাউনলোড করে নিরাপদ স্থানে রাখুন। ছবি/PDF-এর ব্যাকআপ আলাদা।','#settings/backup');
 for(const item of Object.values(monitorStore.items))if(!item.manual&&item.status==='open'&&!seen.has(item.id)){item.status='resolved';item.resolvedAt=stamp;monitorEvent(item,'resolved');changed=true;}
 if(changed)persistMonitor();
 const items=Object.values(monitorStore.items).sort((a,b)=>(a.status==='resolved')-(b.status==='resolved')||({critical:0,warning:1,pending:2}[a.severity]-{critical:0,warning:1,pending:2}[b.severity])||b.lastSeen.localeCompare(a.lastSeen));
 return {at:stamp,items,history:[...monitorStore.history].reverse(),health:{database:dbHealth,backupDate,heartbeat:beat,balance:bal,externalMonitoring:false},counts:{open:items.filter(x=>x.status==='open').length,unread:items.filter(x=>x.status==='open'&&!x.readAt).length,critical:items.filter(x=>x.status==='open'&&x.severity==='critical').length}};
}
function monitorRoute(pathname){const groups=[[/sms/,'sms','SMS','#sms'],[/backup|restore/,'backup','ব্যাকআপ','#settings/backup'],[/books/,'books','বই ও শিট','#books'],[/attendance/,'attendance','হাজিরা','#attendance'],[/payment|fees/,'payment','ফি ও পেমেন্ট','#fees'],[/exams|talent|quiz/,'academic','পরীক্ষা','#exams'],[/homework/,'academic','বাড়ির কাজ ও পড়া','#homework'],[/student|admission/,'students','শিক্ষার্থী','#students'],[/login|password|creds/,'security','লগইন','#settings/security']];const found=groups.find(([pattern])=>pattern.test(pathname));return found?{category:found[1],label:found[2],href:found[3]}:{category:'api',label:'API',href:'#monitor'};}
async function api(req,res,url){
 const context=monitorRoute(url.pathname),begin=Date.now(),method=req.method,key=method+':'+url.pathname.replace(/\/[\w]+_[\w-]+/g,'/:item');
 try{const result=await apiCore(req,res,url);if(!url.pathname.startsWith('/api/admin/monitor')){if(res.statusCode>=500)recordSystemIssue(key,context.category,context.label+' মডিউলের একটি কাজ ব্যর্থ হয়েছে','সংশ্লিষ্ট কাজের অবস্থা যাচাই করে আবার চেষ্টা করুন।',context.href);else if(res.statusCode<400)resolveSystemIssue(key);if(res.statusCode<400&&Date.now()-begin>5000)recordSystemIssue('slow:'+key,context.category,context.label+' মডিউলের অনুরোধ ধীর ছিল','পাঁচ সেকেন্ডের বেশি সময় লেগেছে। সংযোগ ও সংশ্লিষ্ট সার্ভিসের অবস্থা দেখুন।',context.href,'warning');else if(res.statusCode<400)resolveSystemIssue('slow:'+key);}return result;}
 catch(error){try{recordSystemIssue(key,/backup|restore/.test(url.pathname)?'backup':'system','সার্ভারের একটি কাজ ব্যর্থ হয়েছে','কাজটি সংরক্ষিত হয়েছে কি না আগে যাচাই করুন; পেমেন্ট আবার দেওয়ার আগে হিসাব মিলিয়ে নিন।');}catch{}throw error;}
}
// ---------- End admin monitoring ----------

// ---------- মডারেটর: আলাদা লগইন, বকেয়া কল, অনুপস্থিতি কল, বই ও শিট (সম্পাদনা ছাড়া), ব্লাড ব্যাংক ----------
// নিরাপত্তা: মডারেটরের কাজ শুধু নিচের modApi-তে; /api/admin/-এর কোনো কিছু এই লগইনে খোলে না।
// PIN আলাদা ফাইলে: মেলানো হয় হ্যাশ দিয়ে; অ্যাডমিন চাইলে দেখতে পারেন, কিন্তু তালিকা, ব্যাকআপ বা /db-তে যায় না
const MOD_FILE = path.join(DATA, "moderators.json");
let moderators = readJson(MOD_FILE, []); // [{ id, name, phone, salt, hash, pin, active, createdAt, lastLogin }]
const saveModerators = () => writeJsonAtomic(MOD_FILE, moderators);
const modView = (x) => ({ id: x.id, name: x.name, phone: x.phone, active: x.active !== false, createdAt: x.createdAt, lastLogin: x.lastLogin || "", hasPin: !!x.pin });
const modOf = (req, res) => { const s = getLogin(req, "mod", res); return (s && moderators.find((x) => x.id === s.sid && x.active !== false)) || null; };
const dropModLogins = (id) => { for (const [k, v] of logins) if (v.role === "mod" && v.sid === id) logins.delete(k); saveLogins(); };
const weakPin = (p) => /^(\d)\1+$/.test(p) || "01234567890".includes(p) || "09876543210".includes(p);
// অ্যাডমিন: মডারেটর যোগ, বদল, বন্ধ / চালু, মোছা। বন্ধ, মোছা বা PIN বদলালে তখনই তার সব লগইন বাতিল
async function moderatorsAdmin(req, res, id, sub) {
  const m = req.method, x = id && moderators.find((v) => v.id === id);
  if (id && !x) return send(res, 404, { error: "মডারেটর পাওয়া যায়নি" });
  if (m === "GET" && !id) return send(res, 200, { list: moderators.map(modView) });
  if (sub === "pin") return m === "GET" ? send(res, 200, { pin: x.pin || "" }) : send(res, 405, { error: "এই কাজটি করা যাবে না" });
  if (m === "DELETE" && x) { moderators = moderators.filter((v) => v !== x); saveModerators(); dropModLogins(x.id); return send(res, 200, { ok: true }); }
  if (m !== "POST") return send(res, 405, { error: "এই কাজটি করা যাবে না" });
  const b = await readBody(req, 5000), name = str(b.name ?? x?.name, 60), phone = phoneOf(b.phone ?? x?.phone), pin = enDigits(str(b.pin, 10));
  if (!name) return send(res, 400, { error: "মডারেটরের নাম দিন" });
  if (!/^01\d{9}$/.test(phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন" });
  if (moderators.some((v) => v !== x && v.phone === phone)) return send(res, 400, { error: "এই মোবাইলে আগেই একজন মডারেটর আছে" });
  if ((!x || pin) && !validPin(pin)) return send(res, 400, { error: "PIN ঠিক ৬ সংখ্যার হতে হবে" });
  if (pin && weakPin(pin)) return send(res, 400, { error: "এই PIN সহজে আন্দাজ করা যায় — অন্য PIN দিন" });
  const item = x || { id: uid("mod"), createdAt: new Date().toISOString(), active: true };
  const relogin = x && (pin || phone !== x.phone || b.active === false);
  Object.assign(item, { name, phone });
  if (typeof b.active === "boolean") item.active = b.active;
  if (pin) { item.salt = crypto.randomBytes(16).toString("hex"); item.hash = hashPassword(pin, item.salt); item.pin = pin; }
  if (!x) moderators.push(item);
  saveModerators();
  if (relogin) dropModLogins(item.id);
  return send(res, 200, { ok: true, item: modView(item) });
}
// মডারেটর যতটুকু তথ্য পায়: PIN, বইয়ের কেনা দাম, পেমেন্টের তালিকা, পরীক্ষা, সেটিংসের গোপন কিছু নেই
function modDb() {
  const from = new Date(Date.now() - 125 * 864e5).toISOString().slice(0, 10), pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  const all = { present: presentIndex() };
  const list = db.students.filter((s) => s.status !== "inactive").map((s) => {
    const f = feeSummary(s, all), due = f.balance > 0;
    return { ...pick(s, ["id", "name", "nameEn", "phone", "guardianName", "guardianRelation", "guardianPhone", "fatherName", "fatherPhone", "motherName", "motherPhone", "session", "batchId", "status", "bloodGroup"]),
      pauses: (s.pauses || []).map((p) => pick(p, ["from", "to", "startPending"])), fees: due ? pick(f, ["totalDue", "paid", "discounts", "balance"]) : { totalDue: 0, paid: 0, discounts: 0, balance: 0 } };
  });
  const due = new Set(list.filter((s) => s.fees.balance > 0).map((s) => s.id)), last = new Map();
  for (const p of db.payments) { const o = due.has(p.studentId) && last.get(p.studentId); if (due.has(p.studentId) && (!o || String(p.date) >= String(o.date))) last.set(p.studentId, pick(p, ["studentId", "date", "amount", "receiptNo"])); }
  const t = today(), sms = ["CallDue", "CallAbsent", "Absent"];
  return {
    settings: pick(db.settings, ["name", "shortName", "nameBn", "phone", "address", "email"]), sessions: db.sessions.map((s) => pick(s, ["id", "name", "active"])),
    batches: [...db.batches].sort(compareBatchSchedule).map((b) => pick(b, ["id", "name", "session", "days", "time", "active"])), students: list, payments: [...last.values()],
    attendance: Object.fromEntries(Object.entries(db.attendance || {}).filter(([k]) => k.slice(0, 10) >= from)), closures: db.closures.map((c) => pick(c, ["id", "batchIds", "from", "to", "reason"])),
    dueCalls: db.dueCalls, absenceCalls: db.absenceCalls, smsLog: (db.smsLog || []).filter((l) => l.date === t && l.ok && sms.includes(l.filter)).map((l) => pick(l, ["filter", "ok", "date", "text"])),
    // বন্ধ শিক্ষার্থী: শুধু ব্লাড ব্যাংকের জন্য
    inactiveStudents: db.students.filter((x) => x.status === "inactive").map((x) => pick(x, ["id", "name", "nameEn", "phone", "guardianName", "guardianRelation", "guardianPhone", "fatherName", "fatherPhone", "motherName", "motherPhone", "session", "batchId", "status", "bloodGroup"])),
    books: db.books.map((b) => { const { cost, ...x } = b; return x; }), bookMoves: db.bookMoves.map((x) => pick(x, ["id", "bookId", "qty", "note", "date", "createdAt"])),
    bookSales: db.bookSales, bookOrders: db.bookOrders, bookBookings: db.bookBookings,
    bookMeta: { ship: bookShip(), status: BOOK_STATUS, methods: BOOK_METHODS.filter((x) => x !== "ক্যাশ অন ডেলিভারি") },
  };
}
// মডারেটরের শিক্ষার্থী প্যানেল: শুধু দেখা। PIN তালিকায় একসাথে যায় না, একজনের পাতা খুললে যায়
function modStudents() {
  const online = new Set(db.courses.filter((c) => c.mode === "online").map((c) => c.id)), on = new Set(), off = new Set();
  for (const e of db.enrollments) (online.has(e.courseId) ? on : off).add(e.studentId);
  return {
    students: db.students.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn, phone: s.phone, guardianPhone: s.guardianPhone, session: s.session, batchId: s.batchId, status: s.status === "inactive" ? "inactive" : "active", online: on.has(s.id), offline: off.has(s.id) || !on.has(s.id) })),
    learners: db.learners.filter((l) => db.ocEnrolls.some((e) => e.learnerId === l.id)).map((l) => ({ id: l.id, name: l.name, phone: l.phone, klass: l.klass, college: l.college, courses: learnerCourses(l.id) })),
  };
}
const learnerCourses = (id) => db.ocEnrolls.filter((e) => e.learnerId === id).map((e) => ({ title: db.onlineCourses.find((c) => c.id === e.courseId)?.title || "অনলাইন কোর্স", status: e.status }));
function modLearner(id) {
  const l = db.learners.find((x) => x.id === id);
  return l && { learner: true, profile: { id: l.id, name: l.name, phone: l.phone, klass: l.klass, college: l.college, pin: l.pin }, courses: learnerCourses(id) };
}
function modStudent(id) {
  const s = db.students.find((x) => x.id === id);
  return s && { profile: { id: s.id, name: s.name, nameEn: s.nameEn || "", pin: s.pin, status: s.status === "inactive" ? "inactive" : "active", session: s.session, batchId: s.batchId, admissionDate: s.admissionDate },
    info: Object.entries(PROFILE_LABELS).map(([k, label]) => [label, k === "gender" ? { M: "ছেলে", F: "মেয়ে", O: "অন্যান্য" }[s.gender] || "" : k === "permanentAddress" && s.sameAddress ? s.address || "" : s[k]]).filter(([, v]) => typeof v === "string" && v) };
}
async function modApi(req, res, p, m, ip) {
  if (p === "/api/mod/login" && m === "POST") {
    const b = await readBody(req, 2000), phone = phoneOf(b.phone), pin = enDigits(str(b.pin, 10)), lock = "mod:" + phone;
    if (tooManyFails(ip) || tooManyFails(lock)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে আবার চেষ্টা করুন।" });
    const x = moderators.find((v) => v.phone === phone), ok = sameHash(hashPassword(pin, x?.salt || "none"), x?.hash || "00");
    if (!x || !ok || x.active === false) { noteFail(ip); if (x) noteFail(lock); return send(res, 401, { error: "মোবাইল নম্বর বা PIN মেলেনি" }); }
    loginFails.delete(lock);
    x.lastLogin = new Date().toISOString(); x.pin = pin; saveModerators(); // আগের মডারেটরের PIN জমা ছিল না, ঠিক PIN দিয়ে ঢুকলে জমা হয়
    newLogin(res, "mod", x.id);
    return send(res, 200, { ok: true, name: x.name });
  }
  if (p === "/api/mod/logout" && m === "POST") { clearLogin(req, res, "mod"); return send(res, 200, { ok: true }); }
  const me = modOf(req, res);
  if (p === "/api/mod/status" && m === "GET") return send(res, 200, me ? { loggedIn: true, name: me.name } : { loggedIn: false });
  if (!me) return send(res, 401, { error: "লগইন করুন" });
  if (p === "/api/mod/db" && m === "GET") return send(res, 200, modDb());
  if (p === "/api/mod/students" && m === "GET") return send(res, 200, modStudents());
  const sv = m === "GET" && p.match(/^\/api\/mod\/(student|learner)\/([\w-]+)$/);
  if (sv) {
    const item = sv[1] === "student" ? modStudent(sv[2]) : modLearner(sv[2]);
    return item ? send(res, 200, item) : send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
  }
  if (m !== "POST") return send(res, 403, { error: "মডারেটর এই কাজ করতে পারবেন না" });
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : ""), at = new Date().toISOString(), by = { by: me.name, byId: me.id };
  // কলের হিসাব: পড়া বন্ধ / চালু করার সুবিধা এখানে নেই; অন্যের লেখা হিসাব মোছা যায় না
  if (p === "/api/mod/due-call") {
    const b = await readBody(req, 5000), sid = str(b.studentId, 40), status = str(b.status, 12), prev = db.dueCalls[sid];
    if (!db.students.some((s) => s.id === sid)) return send(res, 400, { error: "শিক্ষার্থী দিন" });
    if (!["talked", "nocall", "noanswer", "later", "promised"].includes(status)) {
      if (prev && prev.byId !== me.id) return send(res, 403, { error: "অন্যের সেভ করা কলের হিসাব মোছা যাবে না" });
      delete db.dueCalls[sid]; saveDb(); return send(res, 200, { ok: true, removed: true });
    }
    const note = str(b.note, 300);
    const item = { status, reason: str(b.reason, 60), note, followUp: status === "later" ? day(b.followUp) : "", promiseDate: status === "promised" ? day(b.promiseDate) : "", at, ...by,
      log: (!prev || prev.status !== status ? [...((prev && prev.log) || []), { at, status, note, by: me.name }] : (prev.log || [])).slice(-20) };
    db.dueCalls[sid] = item; saveDb();
    return send(res, 200, { ok: true, item });
  }
  if (p === "/api/mod/absence-call") {
    const b = await readBody(req, 5000), date = str(b.date, 10), sid = str(b.studentId, 40), status = str(b.status, 12), key = `${date}|${sid}`, prev = db.absenceCalls[key];
    if (!day(date) || !db.students.some((s) => s.id === sid)) return send(res, 400, { error: "তারিখ ও শিক্ষার্থী দিন" });
    if (!["talked", "nocall", "noanswer", "later"].includes(status)) {
      if (prev && prev.byId !== me.id) return send(res, 403, { error: "অন্যের সেভ করা কলের হিসাব মোছা যাবে না" });
      delete db.absenceCalls[key]; saveDb(); return send(res, 200, { ok: true, removed: true });
    }
    const item = { status, reason: str(b.reason, 60), note: str(b.note, 300), followUp: status === "later" ? day(b.followUp) : "", at, ...by };
    db.absenceCalls[key] = item; saveDb();
    return send(res, 200, { ok: true, item });
  }
  // বই বিক্রি: দাম বইয়ের তালিকার, তারিখ আজ; ছাড়, ফ্রি, দাম বা তারিখ বদল নেই
  if (p === "/api/mod/books/sale") {
    const b = await readBody(req, 20000), items = (Array.isArray(b.items) ? b.items : []).map((i) => ({ bookId: str(i?.bookId, 60), qty: i?.qty }));
    if (items.some((i) => bookById(i.bookId)?.active === false)) return send(res, 400, { error: "এই বই এখন বিক্রি বন্ধ" });
    const r = makeSale({ buyerType: b.buyerType, studentId: b.studentId, name: b.name, phone: b.phone, items, paid: b.paid, method: b.method, note: b.note, date: today() }, { listPrice: true, fields: { soldBy: me.name, soldById: me.id } });
    if (r.error) return send(res, 400, { error: r.error });
    delete r.sale.changeHeld; delete r.sale.changeReturns; // বাড়তি টাকা তখনই হাতে ফেরত
    saveDb();
    return send(res, 200, { ok: true, item: r.sale });
  }
  // বিক্রির বাকি টাকা জমা: তারিখ আজ। বিক্রি বাতিল, সম্পাদনা, টাকা ফেরত নেই
  const pay = p.match(/^\/api\/mod\/books\/sales\/([\w-]+)\/pay$/);
  if (pay) {
    const b = await readBody(req, 5000), sale = db.bookSales.find((x) => x.id === pay[1]);
    if (!sale) return send(res, 404, { error: "বিক্রি পাওয়া যায়নি" });
    const r = payBookSale(sale, { amount: b.amount, method: b.method }, by);
    if (r.error) return send(res, 400, r);
    saveDb();
    return send(res, 200, { ok: true, item: sale });
  }
  // অনলাইন অর্ডার: নিশ্চিত, পাঠানো, বই দেওয়া (বাকি টাকা নিয়ে)। পেমেন্ট যাচাই, বাতিল, ফেরত, আবার খোলা নেই
  const ord = p.match(/^\/api\/mod\/books\/orders\/([\w-]+)$/);
  if (ord) {
    const b = await readBody(req, 5000), act = str(b.action, 20), o = db.bookOrders.find((x) => x.id === ord[1]), from = { confirm: ["new"], ship: ["new", "confirmed"], deliver: ["new", "confirmed", "shipped"] }[act];
    if (!o) return send(res, 404, { error: "অর্ডার পাওয়া যায়নি" });
    if (!from) return send(res, 403, { error: "মডারেটর এই কাজ করতে পারবেন না" });
    if (!from.includes(o.status)) return send(res, 400, { error: "অর্ডারের অবস্থা বদলেছে। পাতা রিফ্রেশ করে আবার দেখুন" });
    const r = bookOrderAction(o, { method: b.method }, act, { soldBy: me.name, soldById: me.id });
    if (r.error) return send(res, 400, r);
    o[{ confirm: "confirmedBy", ship: "shippedBy", deliver: "deliveredBy" }[act]] = me.name;
    saveDb();
    return send(res, 200, { ok: true, item: o });
  }
  // নতুন প্রি-বুকিং: দাম বইয়ের তালিকার, তারিখ আজ
  if (p === "/api/mod/books/bookings") {
    const b = await readBody(req, 20000), items = (Array.isArray(b.items) ? b.items : []).map((i) => ({ bookId: str(i?.bookId, 60), qty: i?.qty }));
    if (items.some((i) => bookById(i.bookId)?.active === false)) return send(res, 400, { error: "এই বই এখন বিক্রি বন্ধ" });
    const r = createBookBooking({ studentId: b.studentId, name: b.name, phone: b.phone, items, advance: b.advance, method: b.method, note: b.note });
    if (r.error) return send(res, 400, r);
    r.item.bookedBy = me.name;
    saveDb();
    inBackground(smsBookBooking(r.item, "bookBooking"), "বইয়ের SMS");
    return send(res, 200, { ok: true, item: r.item });
  }
  const bk = p.match(/^\/api\/mod\/books\/bookings\/([\w-]+)$/);
  if (bk) { // বুকিংয়ের বই প্রস্তুত / দেওয়া; সম্পাদনা, বাতিল, ফেরত নেই
    const b = await readBody(req, 5000), item = db.bookBookings.find((x) => x.id === bk[1]);
    if (!item) return send(res, 404, { error: "বুকিং পাওয়া যায়নি" });
    if (b.action === "ready") { const r = updateBookBooking(item, { action: "ready" }); if (r.error) return send(res, 400, r); saveDb(); return send(res, 200, { ok: true, item }); }
    if (b.action !== "deliver") return send(res, 403, { error: "মডারেটর এই কাজ করতে পারবেন না" });
    const r = updateBookBooking(item, { action: "deliver", amount: b.amount, method: b.method });
    if (r.error) return send(res, 400, { error: r.error });
    Object.assign(r.sale, { soldBy: me.name, soldById: me.id }); item.deliveredBy = me.name;
    saveDb();
    inBackground(smsBookBooking(item, "bookDelivery", r.sale), "বইয়ের SMS");
    return send(res, 200, { ok: true, item, sale: r.sale });
  }
  return send(res, 403, { error: "মডারেটর এই কাজ করতে পারবেন না" });
}

async function apiCore(req, res, url) {
  const p = url.pathname;
  const m = req.method;
  const ip = clientIp(req);
  res.secureCookie = isHttps(req);

  // অন্য ওয়েবসাইট থেকে তথ্য বদলানো বন্ধ (নিজের ঠিকানা — http লোকালে, https ডোমেইনে)
  if (m !== "GET" && !p.startsWith("/api/pay/ssl/")) {
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return send(res, 403, { error: "অনুমতি নেই" });
  }

  const receiptMatch = p.match(/^\/api\/r\/([A-Za-z0-9_-]{24})$/);
  if (receiptMatch && m === "GET") {
    const payment = db.payments.find((item) => item.receiptToken === receiptMatch[1]);
    if (!payment) return send(res, 404, { error: "Receipt not found" });
    return sendPaymentReceipt(res, payment, url.searchParams.get("download") === "1");
  }

  if (p === "/api/health") return send(res, 200, { ok: true, app: "shahins-ict-care" });
  // মডিউলের ক্লাস রুটিন PDF (চালু মডিউল — সবাই দেখতে পারে)
  const crm = p.match(/^\/api\/module\/([\w-]+)\/routine$/);
  if (crm && m === "GET") {
    const c = db.courses.find((x) => x.id === crm[1]), f = c && c.active !== false && c.routine ? routinePdf(c) : "";
    if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": fs.statSync(f).size, "Cache-Control": "public, max-age=3600",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(c.routine.name)}` });
    return fs.createReadStream(f).pipe(res);
  }
  // নোটিশের PDF: ওয়েবসাইটের নোটিশ হলে সবাই, শুধু-শিক্ষার্থীর নোটিশ হলে লগইন করা শিক্ষার্থী / অ্যাডমিন; ?download=1 দিলে সরাসরি নামে
  const npm = p.match(/^\/api\/notice\/([\w-]+)\/pdf$/);
  if (npm && m === "GET") {
    const n = db.notices.find((x) => x.id === npm[1]), f = n && n.pdf ? noticePdf(n) : "";
    if (!f || !fs.existsSync(f) || (!n.public && !getLogin(req, "student") && !getLogin(req, "admin"))) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {
      "Content-Type": "application/pdf", "Content-Length": fs.statSync(f).size, "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(n.pdf.name)}`,
    });
    return fs.createReadStream(f).pipe(res);
  }
  // ব্যানার / সফল শিক্ষার্থীর ছবি (ওয়েবসাইট আর অ্যাডমিন দুটোতেই)
  const bim = p.match(/^\/api\/(banner|achiever|freeclass|ocourse|gphoto|cimage|tphoto|ebook|bookimg|dimage)\/([\w-]+)\/image$/);
  if (bim && m === "GET") {
    const col = IMG_URL2COL[bim[1]], b = db[col].find((x) => x.id === bim[2]), f = imgFile(col, b);
    if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    const classMoment = col === "gallery" && b.studentOnly;
    if (classMoment && !b.active && ADMIN_LOCK && !getLogin(req, "admin")) {
      res.writeHead(404, { "Cache-Control": "no-store" }); return res.end();
    }
    res.writeHead(200, { "Content-Type": IMG_TYPES[b.image.ext] || "application/octet-stream", "Cache-Control": classMoment ? "no-store" : "public, max-age=86400" });
    return fs.createReadStream(f).pipe(res);
  }

  if (p === "/api/mentor-photo" && m === "GET") {
    const f = mentorFile();
    if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": IMG_TYPES[db.settings.mentorPhoto.ext] || "application/octet-stream", "Cache-Control": "public, max-age=86400" });
    return fs.createReadStream(f).pipe(res);
  }

  // ---- পাবলিক ----
  if (p === "/api/public/reviews" && m === "POST") {
    const body = await readBody(req, 4096);
    if (body?.website) return send(res, 200, { ok: true });
    const name = str(body?.name, 80), batch = str(body?.batch, 30), comment = str(body?.comment, 300);
    const stars = Number(body?.stars), affiliation = body?.affiliation;
    if (!name || !comment || !Number.isInteger(stars) || stars < 1 || stars > 5 || !["current", "alumni"].includes(affiliation)) {
      return send(res, 400, { error: "নাম, শিক্ষার্থীর ধরন, রেটিং ও মতামত দিন।" });
    }
    const now = Date.now(), ip = clientIp(req);
    for (const [key, expires] of publicReviewHits) if (expires <= now) publicReviewHits.delete(key);
    if (publicReviewHits.has(ip) || db.ratings.filter(r => r.publicSubmission && Date.parse(r.at) > now - 86400000).length >= 100) {
      return send(res, 429, { error: "কিছুক্ষণ পরে আবার চেষ্টা করুন।" });
    }
    const review = { id: uid("rt"), publicSubmission: true, name, batch, comment, stars, affiliation, hidden: true, at: new Date(now).toISOString() };
    db.ratings.push(review);
    try { saveDb(); }
    catch (error) { db.ratings.pop(); throw error; }
    publicReviewHits.set(ip, now + 60000);
    return send(res, 201, { ok: true });
  }
  if (p === "/api/public" && m === "GET") {
    const visibleRatings = db.ratings.filter(r => !r.publicSubmission || !r.hidden);
    const settings = Object.fromEntries(SETTINGS_KEYS.map((k) => [k, db.settings[k] || ""]));
    const live = activeSessions();
    const batches = [...db.batches].sort(compareBatchSchedule).filter((b) => live.includes(b.session) && b.active !== false).map((b) => ({
      ...b, tag: batchPublicTag(b), seatsLeft: Math.max(0, b.capacity - db.students.filter((s) => s.batchId === b.id && s.status !== "inactive").length),
    }));
    return send(res, 200, {
      settings, courses: db.courses.filter((c) => c.active !== false).map(({ lessons, ...c }) => ({ ...c, lessonCount: (lessons || []).length, lessonList: (lessons || []).map((l) => ({ title: l.title, chapter: l.chapter || "" })) })), batches, teachers: db.teachers, lists: db.lists,
      sessions: db.sessions.filter((s) => s.active !== false).map(({ name, note }) => ({ name, note })),
      notices: activeNotices(true),
      // মেয়াদ শেষ হওয়া পাবলিক নোটিশ (শেষ ২০টা) — শুধু মেনুর নোটিশ বোর্ডের "পুরোনো নোটিশ" ভাগে দেখায়, চলন্ত পট্টিতে নয়
      oldNotices: db.notices.filter((n) => n.public && n.until && n.until < today()).sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 20),
      banners: liveBanners(), achievers: liveAchievers(), gallery: liveGallery(), freeClasses: liveFree(), onlineCourses: liveCourses(),
      ebooks: db.ebooks.filter((e) => e.active !== false && e.title).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || String(b.createdAt).localeCompare(String(a.createdAt))).map((e) => ({ id: e.id, title: e.title, short: e.short, category: e.category, kind: e.kind, price: e.price, oldPrice: e.oldPrice, cover: e.image ? `/api/ebook/${e.id}/image?v=${e.image.v}` : "", hasPdf: !!e.pdf })),
      faqs: db.faqs.filter((f) => f.active !== false && f.q && f.a).sort(byOrder).map(({ id, q, a }) => ({ id, q, a })),
      stats: { students: db.students.filter((s) => s.status !== "inactive").length, courses: db.courses.filter((c) => c.active !== false).length, batches: batches.length },
      mentorPhoto: mentorUrl(), payGateway: gatewayOn(), hasBooks: db.books.some((b) => b.online && b.active !== false),
      rating: { count: visibleRatings.length, avg: visibleRatings.length ? visibleRatings.reduce((a, r) => a + r.stars, 0) / visibleRatings.length : 0 },
      reviews: publicReviews(),
    });
  }
  // ---- বই ও শিট: অনলাইনে অর্ডার (/books) — "অনলাইনে অর্ডার" চালু থাকা বইগুলো; টাকা পণ্য হাতে পেয়ে (ক্যাশ অন ডেলিভারি) ----
  if (p === "/api/books" && m === "GET") {
    const items = db.books.filter((b) => b.online && b.active !== false && b.title).sort(byOrder).map((b) => ({
      id: b.id, kind: b.kind, title: b.title, author: b.author, short: b.short, price: bookOffer(b).price, regularPrice: bookOffer(b).regularPrice, preorder: bookOffer(b).preorder, oldPrice: bookOffer(b).preorder ? bookOffer(b).regularPrice : b.oldPrice,
      inStock: bookOffer(b).preorder || num(b.stock) > 0, left: !bookOffer(b).preorder && num(b.stock) > 0 && num(b.stock) <= 5 ? num(b.stock) : 0, cover: b.image ? `/api/bookimg/${b.id}/image?v=${b.image.v}` : "" }));
    return send(res, 200, { items, ship: bookShip(), geo: BD_GEO, phone: db.settings.phone || "", payment:{bkash:str(db.settings.payBkash,200),nagad:str(db.settings.payNagad,200),rocket:str(db.settings.payRocket,200),upay:str(db.settings.payUpay,200)} });
  }
  if (p === "/api/books/order" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true }); // বট ফাঁদ
    const ip = clientIp(req), now = Date.now(), hits = (bookHits.get(ip) || []).filter((t) => now - t < 3600e3);
    if (hits.length >= 8) return send(res, 429, { error: "অনেকগুলো অর্ডার হয়ে গেছে — একটু পরে আবার চেষ্টা করুন, বা ফোন করুন" });
    const v = { name: str(b.name, 120), phone: phoneOf(b.phone), division: str(b.division, 30), district: str(b.district, 40), area: str(b.area, 80), address: str(b.address, 300), note: str(b.note, 300), studentId: str(b.studentId, 40) };
    const pickup = !!b.pickup && bookShip().pickup;
    if (v.name.length < 2) return send(res, 400, { error: "আপনার নাম লিখুন" });
    if (!/^01\d{9}$/.test(v.phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ সংখ্যা)" });
    if (!pickup) {
      if (!BD_GEO[v.division]) return send(res, 400, { error: "বিভাগ বেছে নিন" });
      if (!BD_GEO[v.division].includes(v.district)) return send(res, 400, { error: "জেলা বেছে নিন" });
      if (v.address.length < 5) return send(res, 400, { error: "পূর্ণ ঠিকানা লিখুন (গ্রাম / রাস্তা, বাড়ি)" });
    }
    if (v.studentId && !db.students.some((s) => s.id === v.studentId)) v.studentId = ""; // ভুল আইডি হলে বাইরের ক্রেতা ধরা হয়
    const L = bookLines((Array.isArray(b.items) ? b.items : []).map((x) => ({ bookId: x.id, qty: Math.min(20, Math.floor(num(x.qty))),expectedPrice:x.expectedPrice })), { listPrice: true, onlineOnly: true });
    if (L.error) return send(res, 400, { error: L.error.replace(/স্টকে আছে.*/, "এখন স্টকে নেই বা যথেষ্ট নেই — পরিমাণ কমিয়ে দিন") });
    const subtotal = L.lines.reduce((a, l) => a + l.qty * l.price, 0), delivery = shipCharge(v.district, pickup);
    if(b.expectedTotal!==undefined && Number(b.expectedTotal)!==subtotal+delivery)return send(res,400,{error:"মোট টাকা বদলেছে। পেজ রিফ্রেশ করে অঙ্ক মিলিয়ে নিন; টাকা পাঠিয়ে থাকলে অফিসে যোগাযোগ করুন"});
    const payment=bookPaymentInput(b,L.lines.some(l=>l.preorder),subtotal+delivery);
    if(payment.error)return send(res,400,payment);
    const o = { ...payment, id: uid("bor"), orderNo: nextNo(db.bookOrders, "orderNo", 1000), ...v, pickup, preorder:L.lines.some(l=>l.preorder), lines: L.lines, subtotal, delivery, total: subtotal + delivery, status: "new", saleId: "", createdAt: new Date().toISOString() };
    db.bookOrders.push(o); bookHits.set(ip, [...hits, now]);
    saveDb();
    if (smsOn() && autoSmsOn("bookOrder")) sendSms(o.phone, autoSmsText("bookOrder",o,{"অর্ডার":o.orderNo,"টাকা":o.total,"অর্ডারধরন":o.preorder?"Pre-order":"Order"}), `বইয়ের অর্ডার — #${o.orderNo}`, "Book").then(saveDb, (e) => console.error("অর্ডারের SMS:", e.message));
    return send(res, 200, { ok: true, orderNo: o.orderNo, preorder:o.preorder, paymentMode:o.paymentMode,paymentStatus:o.pay?.status || "unpaid", total: o.total, delivery: o.delivery });
  }
  if(p==="/api/books/payment" && m==="POST"){
    if(tooManyFails(ip))return send(res,429,{error:"অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন"});
    const b=await readBody(req,5000),o=db.bookOrders.find(o=>o.orderNo===Number(b.orderNo)&&o.phone===phoneOf(b.phone));
    if(!o){noteFail(ip);return send(res,404,{error:"অর্ডার পাওয়া যায়নি"});}
    if(o.saleId || ["cancelled","delivered"].includes(o.status) || o.pay?.status==="paid")return send(res,400,{error:"এই অর্ডারের পেমেন্ট বদলানো যাবে না"});
    const result=bookPaymentInput({...b,paymentMode:b.paymentMode || o.paymentMode || "bkash"},o.preorder,o.total,o.id);if(result.error)return send(res,400,result);
    if(o.pay)o.payHistory=[...(o.payHistory || []),o.pay];Object.assign(o,result);saveDb();return send(res,200,{ok:true});
  }
  if (p === "/api/books/track" && m === "GET") {
    const no = Math.floor(num(enDigits(url.searchParams.get("no")))), phone = phoneOf(url.searchParams.get("phone"));
    const o = db.bookOrders.find((x) => x.orderNo === no && x.phone === phone);
    if (!o) return send(res, 404, { error: "এই অর্ডার নম্বর আর মোবাইলে কোনো অর্ডার পাওয়া যায়নি" });
    return send(res, 200, { orderNo: o.orderNo, preorder:!!o.preorder, paymentMode:o.paymentMode || "cod", paymentStatus:o.pay?.status || "unpaid", status: o.status, statusName: BOOK_STATUS[o.status], lines: o.lines.map(({ title, qty, price }) => ({ title, qty, price })), subtotal: o.subtotal, delivery: o.delivery, total: o.total, createdAt: o.createdAt });
  }
  // ---- অতিথি অ্যাকাউন্ট (মোবাইল নম্বর = আইডি, ৪ সংখ্যার PIN) — প্রশ্নোত্তর বক্স আর অনলাইন কুইজ একই অ্যাকাউন্টে ----
  // অনলাইন কুইজের আগের অতিথি (PIN ছাড়া) একবার PIN বেছে নিয়ে অ্যাকাউন্টটা নিজের করে নিতে পারে।
  // (মোবাইলে OTP দিয়ে যাচাই SMS সার্ভিস যুক্ত হলে যোগ হবে)
  if (p === "/api/guest/me" && m === "GET") {
    const g = guestOf(req);
    return send(res, 200, { me: g ? { id: g.id, name: g.name, phone: g.phone } : null, hsc: hscOptions(), groups: QUIZ_GROUPS, otp: smsOn() });
  }
  if (p === "/api/guest/register" && m === "POST") {
    const b = await readBody(req, 5000);
    if (b.website) return send(res, 200, { ok: true }); // বট ফাঁদ
    const v = { name: str(b.name, 80), phone: phoneOf(b.phone), hsc: str(b.hsc, 20), group: str(b.group, 30), college: str(b.college, 150) }, pin = str(b.pin, 10);
    if (v.name.length < 2) return send(res, 400, { error: "আপনার নাম লিখুন" });
    if (!/^01\d{9}$/.test(v.phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ সংখ্যা)" });
    if (v.hsc && !hscOptions().includes(v.hsc)) return send(res, 400, { error: "এইচএসসি ব্যাচ বেছে নিন" });
    if (v.group && !QUIZ_GROUPS.includes(v.group)) return send(res, 400, { error: "গ্রুপ বেছে নিন" });
    if (!/^\d{4}$/.test(pin)) return send(res, 400, { error: "৪ সংখ্যার একটা PIN বেছে নিন" });
    let g = db.quizGuests.find((x) => x.phone === v.phone);
    if (g && g.pinHash) return send(res, 409, { error: "এই নম্বরে আগেই অ্যাকাউন্ট খোলা আছে — লগইন করুন" });
    if (smsOn()) { const bad = otpCheck(v.phone, "register", b.otp); if (bad) return send(res, 400, { error: bad, needOtp: true }); } // SMS চালু থাকলে মোবাইলের কোড মিলতে হবে
    if (!g) {
      if (db.quizGuests.filter((x) => (x.createdAt || "").startsWith(today())).length >= 500) return send(res, 429, { error: "আজ অনেকে যুক্ত হয়েছে, পরে চেষ্টা করুন" });
      g = { id: nextGuestId(), createdAt: new Date().toISOString() }; db.quizGuests.push(g);
    }
    Object.assign(g, v, { pinSalt: crypto.randomBytes(16).toString("hex"), updatedAt: new Date().toISOString() });
    g.pinHash = hashPassword(pin, g.pinSalt);
    upsertLead({ name: g.name, phone: g.phone, batch: g.hsc, institution: g.college }, { type: "guest", ref: g.id, note: "অতিথি অ্যাকাউন্ট" }); // সম্ভাব্য শিক্ষার্থীর তালিকায়
    saveDb(); newLogin(res, "guest", g.id);
    return send(res, 200, { ok: true, me: { id: g.id, name: g.name, phone: g.phone } });
  }
  // মোবাইলে যাচাই কোড পাঠানো — purpose: register (নতুন অ্যাকাউন্ট) / reset (PIN ভুলে গেলে)
  if (p === "/api/guest/otp" && m === "POST") {
    const b = await readBody(req, 2000), phone = phoneOf(b.phone), purpose = b.purpose === "reset" ? "reset" : "register";
    if (!smsOn()) return send(res, 400, { error: "এখন মোবাইলে কোড পাঠানো যাচ্ছে না" });
    if (!/^01\d{9}$/.test(phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ সংখ্যা)" });
    const g = db.quizGuests.find((x) => x.phone === phone);
    if (purpose === "register" && g && g.pinHash) return send(res, 409, { error: "এই নম্বরে আগেই অ্যাকাউন্ট খোলা আছে — লগইন করুন" });
    if (purpose === "reset" && !(g && g.pinHash)) return send(res, 404, { error: "এই নম্বরে কোনো অ্যাকাউন্ট নেই — নতুন অ্যাকাউন্ট খুলুন" });
    const now = Date.now(), ip = clientIp(req);
    const byPhone = (otpSent.get(phone) || []).filter((t) => now - t < 3600e3), byIp = (otpSent.get("ip:" + ip) || []).filter((t) => now - t < 3600e3);
    if (byPhone.length && now - byPhone[byPhone.length - 1] < 60e3) return send(res, 429, { error: "১ মিনিট পরে আবার কোড চাইতে পারবেন" });
    if (byPhone.length >= 5 || byIp.length >= 10) return send(res, 429, { error: "অনেকবার কোড চাওয়া হয়েছে — এক ঘণ্টা পরে চেষ্টা করুন" });
    const code = String(crypto.randomInt(100000, 1000000)), salt = crypto.randomBytes(8).toString("hex");
    try { await sendSms(phone, `Your ${smsBrand()} code is ${code}. Valid for 5 minutes. Do not share it with anyone.`); }
    catch (e) { saveDb(); console.error("OTP SMS:", e.message); return send(res, 502, { error: "কোড পাঠানো যায়নি, একটু পরে আবার চেষ্টা করুন" }); }
    otps.set(otpKey(phone, purpose), { hash: hashPassword(code, salt), salt, exp: now + 5 * 60e3, tries: 0 });
    otpSent.set(phone, [...byPhone, now]); otpSent.set("ip:" + ip, [...byIp, now]);
    saveDb();
    return send(res, 200, { ok: true });
  }
  // PIN ভুলে গেলে: মোবাইলে আসা কোড দিয়ে নতুন PIN
  if (p === "/api/guest/reset" && m === "POST") {
    const b = await readBody(req, 2000), phone = phoneOf(b.phone), pin = str(b.pin, 10);
    const g = db.quizGuests.find((x) => x.phone === phone && x.pinHash);
    if (!g) return send(res, 404, { error: "এই নম্বরে কোনো অ্যাকাউন্ট নেই" });
    if (!/^\d{4}$/.test(pin)) return send(res, 400, { error: "৪ সংখ্যার নতুন PIN দিন" });
    const bad = otpCheck(phone, "reset", b.otp); if (bad) return send(res, 400, { error: bad });
    g.pinSalt = crypto.randomBytes(16).toString("hex"); g.pinHash = hashPassword(pin, g.pinSalt); g.updatedAt = new Date().toISOString();
    for (const [k, v] of logins) if (v.role === "guest" && v.sid === g.id) logins.delete(k); // আগের সব লগইন বাতিল
    saveLogins(); saveDb(); newLogin(res, "guest", g.id);
    return send(res, 200, { ok: true, me: { id: g.id, name: g.name, phone: g.phone } });
  }
  if (p === "/api/guest/login" && m === "POST") {
    const ip = clientIp(req);
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 2000), phone = phoneOf(b.phone), pin = str(b.pin, 10);
    const g = db.quizGuests.find((x) => x.phone === phone);
    if (g && !g.pinHash) return send(res, 400, { error: "এই নম্বরে এখনো PIN নেই — \"নতুন অ্যাকাউন্ট\" থেকে একবার PIN বেছে নিন", needPin: true });
    if (!g || !sameHash(hashPassword(pin, g.pinSalt), g.pinHash)) { noteFail(ip); return send(res, 401, { error: "মোবাইল নম্বর বা PIN ভুল" }); }
    newLogin(res, "guest", g.id);
    return send(res, 200, { ok: true, me: { id: g.id, name: g.name, phone: g.phone } });
  }
  if (p === "/api/guest/logout" && m === "POST") { clearLogin(req, res, "guest"); return send(res, 200, { ok: true }); }

  // ---- ই-বুক: ফ্রি = অতিথি / শিক্ষার্থী লগইন করলেই; প্রিমিয়াম = অ্যাডমিন যার মোবাইল নম্বর "ক্রেতা" তালিকায় যোগ করেছেন ----
  const ebookWho = (req) => { const g = guestOf(req); if (g) return g.phone; const ss = getLogin(req, "student"), st = ss && db.students.find((x) => x.id === ss.sid); return st ? st.phone || "-" : null; };
  const ebookStudent = (req) => { const ss = getLogin(req, "student"), st = ss && db.students.find((x) => x.id === ss.sid); return !!st && st.status !== "inactive"; }; // ভর্তি হওয়া (পড়া চালু) শিক্ষার্থী
  const ebookOpen = (phone, e, stu) => { if (e.kind === "students") return !!stu; if (!phone) return false; if (e.kind !== "premium") return true; if (!(e.buyers || []).includes(phone)) return false; const end = ebookBuyerEnd(e, phone); return !end || end >= today(); };
  if (p === "/api/ebooks/mine" && m === "GET") {
    const phone = ebookWho(req), stu = ebookStudent(req);
    return send(res, 200, { loggedIn: !!phone, student: stu, open: db.ebooks.filter((e) => e.active !== false && ebookOpen(phone, e, stu)).map((e) => e.id), owned: phone ? db.ebooks.filter((e) => e.kind === "premium" && (e.buyers || []).includes(phone)).map((e) => e.id) : [],
      expiry: phone ? Object.fromEntries(db.ebooks.filter((e) => e.kind === "premium" && (e.buyers || []).includes(phone)).map((e) => [e.id, ebookBuyerEnd(e, phone)])) : {} });
  }
  const ebm = p.match(/^\/api\/ebook\/([\w-]+)\/pdf$/);
  if (ebm && m === "GET") {
    const e = db.ebooks.find((x) => x.id === ebm[1] && x.active !== false), phone = ebookWho(req);
    if (!e || !e.pdf || !fs.existsSync(ebookPdf(e))) return send(res, 404, { error: "এই ই-বুকের PDF এখনো দেওয়া হয়নি" });
    if (e.kind === "students" && !ebookStudent(req)) return send(res, phone ? 403 : 401, { error: "এই বইটি শুধু ভর্তি হওয়া শিক্ষার্থীদের জন্য — শিক্ষার্থী আইডি দিয়ে লগইন করুন" });
    if (!phone && e.kind !== "students") return send(res, 401, { error: "ই-বুক নামাতে আগে লগইন করুন" });
    if (!ebookOpen(phone, e, true)) return send(res, 403, { error: "এই ই-বুকটি কেনা নেই" });
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": fs.statSync(ebookPdf(e)).size, "Cache-Control": "private, no-store",
      "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent((e.title || "ebook").replace(/[\\/:*?"<>|]/g, " ") + ".pdf")}` });
    return streamEbookPdf(res, e);
  }
  // ---- প্রতিদিন শিখি: তালিকা আর একটা পোস্ট (কুইজসহ) — লগইন লাগে না ----
  if (p === "/api/daily" && m === "GET") {
    const cat = str(url.searchParams.get("cat"), 20), q = str(url.searchParams.get("q"), 100).toLowerCase(), date = str(url.searchParams.get("date"), 10);
    const page = Math.max(1, Math.floor(num(url.searchParams.get("page"))) || 1), per = 12;
    const live = dailyLive();
    let list = live.filter((d) => (!DAILY_CATS.includes(cat) || d.category === cat) && (!date || d.date === date) && (!q || (d.title + " " + d.body).toLowerCase().includes(q)));
    const counts = Object.fromEntries(DAILY_CATS.map((c) => [c, { total: live.filter((d) => d.category === c).length, today: live.filter((d) => d.category === c && d.date === today()).length }]));
    return send(res, 200, { today: today(), counts, total: list.length, page, pages: Math.max(1, Math.ceil(list.length / per)), items: list.slice((page - 1) * per, page * per).map(dailyCard) });
  }
  const dpm = p.match(/^\/api\/daily\/([\w-]+)$/);
  if (dpm && m === "GET") {
    const live = dailyLive(), i = live.findIndex((x) => x.id === dpm[1]), d = live[i];
    if (!d) return send(res, 404, { error: "পোস্টটি পাওয়া যায়নি" });
    const same = live.filter((x) => x.category === d.category), j = same.indexOf(d);
    return send(res, 200, { item: { ...dailyCard(d), body: d.body, html: d.bodyHtml || "", quiz: d.quiz || [] }, newer: j > 0 ? dailyCard(same[j - 1]) : null, older: j < same.length - 1 ? dailyCard(same[j + 1]) : null, more: same.filter((x) => x !== d).slice(0, 4).map(dailyCard) });
  }
  // ---- প্রশ্নোত্তর বক্স (ওয়েবসাইট) ----
  if (p === "/api/qna/join" && m === "POST") {
    const person = guestOf(req);
    if (!person) return send(res, 401, { error: "আগে অতিথি লগইন করুন" });
    if (!person.qnaJoinedAt) person.qnaJoinedAt = new Date().toISOString();
    const existing = db.leads.find(l => phoneOf(l.phone) === phoneOf(person.phone));
    if (!existing?.sources?.some(s => s.type === "qna" && s.ref === person.id)) {
      upsertLead({ name:person.name, phone:person.phone, batch:person.hsc, institution:person.college }, { type:"qna", ref:person.id, at:person.qnaJoinedAt });
      saveDb();
    }
    return send(res, 200, { ok:true });
  }
  if (p === "/api/qna/mine" && m === "GET") {
    const who = qnaAsker(req);
    if (!who) return send(res, 200, { items: [] });
    return send(res, 200, { items: db.qna.filter((q) => qnaOwns(who, q)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 50).map((q) => ({ ...qnaPublic(q), status: q.status })) });
  }
  if (p === "/api/qna" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true }); // বট ফাঁদ
    // প্রশ্ন করতে লগইন লাগে — অতিথি অ্যাকাউন্ট বা ভর্তি হওয়া শিক্ষার্থী; নাম-মোবাইল অ্যাকাউন্ট থেকে আসে
    const gst = guestOf(req), ss = !gst && getLogin(req, "student"), stu = ss && db.students.find((x) => x.id === ss.sid);
    if (!gst && !stu) return send(res, 401, { error: "প্রশ্ন করতে আগে লগইন করুন" });
    const text = str(b.text, 3000), name = (gst || stu).name || "", phone = (gst || stu).phone || "";
    if (!text && !b.hasMedia) return send(res, 400, { error: "প্রশ্নটা লিখুন, অথবা ছবি / ভয়েস দিন" });
    const ip = clientIp(req), now = Date.now(), hits = (qnaHits.get(ip) || []).filter((t) => now - t < 3600e3);
    if (hits.length >= 6) return send(res, 429, { error: "এক ঘণ্টায় অনেকগুলো প্রশ্ন হয়ে গেছে — একটু পরে আবার চেষ্টা করুন" });
    if (db.qna.filter((q) => q.date === today()).length >= 300) return send(res, 429, { error: "আজ অনেক প্রশ্ন এসেছে, কাল আবার চেষ্টা করুন" });
    qnaHits.set(ip, [...hits, now]);
    const q = { id: uid("qna"), name, phone, guestId: gst ? gst.id : "", studentId: stu ? stu.id : "", text, status: "new", public: true, date: today(), createdAt: new Date().toISOString(), token: crypto.randomBytes(12).toString("hex"), files: {} };
    db.qna.push(q);
    upsertLead({ name, phone, batch: (gst || stu).hsc || (gst || stu).session, institution: (gst || stu).college }, { type:"qna", ref:q.guestId || q.studentId, at:q.createdAt });
    saveDb();
    return send(res, 200, { ok: true, id: q.id, token: q.token });
  }
  const qfm = p.match(/^\/api\/qna\/([\w-]+)\/(q-image|q-audio|a-image|a-audio|a-video)$/);
  if (qfm) {
    const q = db.qna.find((x) => x.id === qfm[1]);
    if (m === "POST") { // প্রশ্নকারীর ছবি / ভয়েস — প্রশ্ন জমার ৩০ মিনিটের মধ্যে, সেই টোকেন দিয়েই
      if (!q || !qfm[2].startsWith("q-") || q.token !== url.searchParams.get("t") || Date.now() - Date.parse(q.createdAt) > 30 * 60e3) return send(res, 403, { error: "ফাইল জমার সময় পার হয়ে গেছে — প্রশ্নটা আবার করুন" });
      try { await qnaSaveFile(req, q, qfm[2]); } catch (e) { return send(res, e.code || 500, { error: e.message }); }
      saveDb(); return send(res, 200, { ok: true });
    }
    if (!qnaOwns(qnaAsker(req), q)) { res.writeHead(404); return res.end(); } // ফাইল শুধু প্রশ্নকারী নিজে দেখে
    return qnaSendFile(req, res, q, qfm[2]);
  }

  if (p === "/api/contact" && m === "GET") return send(res, 200, { phone: db.settings.phone || "", whatsapp: String(db.settings.whatsapp || "").replace(/\D/g, "") }); // মেনুর ফোন / WhatsApp
  if (p === "/api/enquiry" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true }); // বট ফাঁদ
    const e = CLEAN.enquiries(b);
    if (!e.name || !/^01\d{9}$/.test(e.phone)) return send(res, 400, { error: "নাম ও সঠিক মোবাইল নম্বর দিন" });
    if (db.enquiries.filter((x) => x.date === today()).length > 300) return send(res, 429, { error: "আজ অনেক আবেদন এসেছে, পরে চেষ্টা করুন" });
    const enq = { id: uid("enq"), ...e, status: "new", date: today(), createdAt: new Date().toISOString() };
    db.enquiries.push(enq);
    upsertLead({ name: e.name, phone: e.phone, course: e.course, institution: e.college, batch: e.klass }, { type: "enquiry", ref: enq.id, note: e.message }); // সম্ভাব্য শিক্ষার্থীর তালিকায়
    saveDb();
    return send(res, 200, { ok: true });
  }

  // ---- 🏆 ট্যালেন্ট হান্ট (ওয়েবসাইট) ----
  if (p === "/api/talent" && m === "GET") {
    const h = publicHunt();
    if (!h) return send(res, 200, { hunt: null });
    const out = { hunt: huntInfo(h), courses: db.courses.filter((c) => c.active !== false).map((c) => c.name) };
    // প্রকাশিত হলে মেধাতালিকা (meritShow = ০ মানে সবাই) — মোবাইল নম্বর কখনো দেখায় না
    if (h.resultPublished) out.merit = huntMerit(h).filter((x) => x.pass).slice(0, h.meritShow || undefined).map((x) => ({ rank: x.rank, ...regPublic(x.r), total: x.total }));
    return send(res, 200, out);
  }
  if (p === "/api/talent/register" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true }); // বট ফাঁদ
    const h = publicHunt();
    if (!h || !h.live) return send(res, 400, { error: "এখন ট্যালেন্ট হান্টের রেজিস্ট্রেশন বন্ধ" });
    const v = { name: str(b.name, 120), phone: phoneOf(b.phone), klass: str(b.klass, 60), college: str(b.college, 150), course: str(b.course, 120), session:str(b.session,20) };
    if (v.name.length < 2 || !/^01\d{9}$/.test(v.phone)) return send(res, 400, { error: "নাম আর সঠিক মোবাইল নম্বর (01XXXXXXXXX) দিন" });
    // একই মোবাইলে আগে রেজিস্ট্রেশন থাকলে নতুন রোল না দিয়ে আগেরটাই
    const old = regsOf(h.id).find((r) => r.phone === v.phone);
    if (old) return send(res, 200, { ok: true, again: true, reg: regPublic(old), hunt: huntInfo(h) });
    if (regsOf(h.id).filter((r) => (r.createdAt || "").startsWith(today())).length > 1000) return send(res, 429, { error: "আজ অনেক রেজিস্ট্রেশন হয়েছে, পরে চেষ্টা করুন" });
    let r;try{r=addReg(h,v,"online");}catch(error){return send(res,400,{error:error.message});}
    upsertLead({ name: v.name, phone: v.phone, batch: v.klass, institution: v.college, course: v.course }, { type: "talent", ref: r.id, campaign: h.title }); // সম্ভাব্য শিক্ষার্থীর তালিকায়
    saveDb();
    return send(res, 200, { ok: true, reg: regPublic(r), hunt: huntInfo(h) });
  }
  // প্রবেশপত্র (মোবাইল দিয়ে) আর ফলাফল (রোল + মোবাইল, প্রকাশের পরে)
  if (p === "/api/talent/lookup" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 5000);
    const h = publicHunt();
    if (!h) return send(res, 400, { error: "এখন কোনো ট্যালেন্ট হান্ট নেই" });
    const phone = phoneOf(b.phone), roll = str(b.roll, 30).toUpperCase();
    const r = regsOf(h.id).find((x) => x.phone === phone && (!roll || String(x.roll).toUpperCase() === roll));
    if (!r) { noteFail(ip); return send(res, 404, { error: roll ? "এই রোল আর মোবাইলে কোনো রেজিস্ট্রেশন পাওয়া যায়নি" : "এই মোবাইলে কোনো রেজিস্ট্রেশন পাওয়া যায়নি" }); }
    const out = { reg: regPublic(r), hunt: huntInfo(h) };
    if (h.resultPublished) {
      const me = huntMerit(h).find((x) => x.r.id === r.id), list = huntMerit(h).filter((x) => x.pass);
      out.result = r.absent ? { absent: true } : me ? { rank: me.rank, of: list.length, total: me.total, full: huntFull(h), pass: huntCols(h).every((c) => (Number(r.marks[c.key]) || 0) >= huntPassOf(h, c)), marks: huntCols(h).map((c) => ({ name: c.label, full: c.full, got: Number(r.marks[c.key]) || 0, passMark: huntPassOf(h, c) })) } : { pending: true };
    }
    return send(res, 200, out);
  }

  // ---- 🎬 ফ্রি ক্লাস ও অনলাইন কোর্স (ওয়েবসাইট) ----
  const fcv = p.match(/^\/api\/freeclass\/([\w-]+)\/video$/);
  if (fcv && m === "GET") {
    const c = db.freeClasses.find((x) => x.id === fcv[1] && x.active && x.source === "file");
    return sendVideo(req, res, c && videoPath(fcVideoKey(c), c.file), c && c.file ? VIDEO_TYPES[c.file.ext] || "video/mp4" : "");
  }
  // কোর্সের বিস্তারিত (ক্লাসের নাম দেখায়, ভিডিও নয়) + ঢোকা শিক্ষার্থীর ভর্তির অবস্থা
  if (p === "/api/learn/course" && m === "GET") {
    const c = db.onlineCourses.find((x) => x.id === str(url.searchParams.get("id"), 60) && x.active);
    if (!c) return send(res, 404, { error: "কোর্সটি পাওয়া যায়নি" });
    const me = learnerOf(req, res), en = enrollOf(me, c.id);
    return send(res, 200, { course: { ...courseCard(c), description: c.description, lessonList: (c.lessons || []).map((l) => ({ id: l.id, title: l.title, preview: !!l.preview })) }, me: me ? { name: me.name, phone: me.phone } : null, status: en ? en.status : "" });
  }
  if (p === "/api/learn/me" && m === "GET") {
    const me = learnerOf(req, res);
    if (!me) return send(res, 200, { me: null });
    return send(res, 200, { me: { name: me.name, phone: me.phone }, courses: db.ocEnrolls.filter((e) => e.learnerId === me.id).map((e) => { const c = db.onlineCourses.find((x) => x.id === e.courseId); return c && c.active ? { ...courseCard(c), status: e.status } : null; }).filter(Boolean) });
  }
  if (p === "/api/learn/login" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 5000);
    const L = db.learners.find((x) => x.phone === phoneOf(b.phone));
    if (!L || L.pin !== enDigits(str(b.pin, 10))) { noteFail(ip); return send(res, 401, { error: "মোবাইল বা PIN ভুল" }); }
    loginFails.delete(ip);
    newLogin(res, "learner", L.id);
    return send(res, 200, { ok: true, name: L.name });
  }
  if (p === "/api/learn/logout" && m === "POST") { clearLogin(req, res, "learner"); return send(res, 200, { ok: true }); }
  // কোর্সে ভর্তি — ভর্তির আগ্রহ ফর্মের মতো তথ্য; নতুন হলে অ্যাকাউন্ট আর ৪ সংখ্যার PIN
  if (p === "/api/learn/enroll" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true });
    const c = db.onlineCourses.find((x) => x.id === str(b.courseId, 60) && x.active);
    if (!c) return send(res, 404, { error: "কোর্সটি পাওয়া যায়নি" });
    let me = learnerOf(req, res);
    if (!me) {
      const v = { name: str(b.name, 120), phone: phoneOf(b.phone), klass: str(b.klass, 60), college: str(b.college, 150) };
      if (v.name.length < 2 || !/^01\d{9}$/.test(v.phone)) return send(res, 400, { error: "নাম আর সঠিক মোবাইল নম্বর (01XXXXXXXXX) দিন" });
      if (db.learners.some((x) => x.phone === v.phone)) return send(res, 409, { error: "এই মোবাইলে আগেই অ্যাকাউন্ট আছে — নিচে মোবাইল আর PIN দিয়ে ঢুকে তারপর ভর্তি হোন", needLogin: true });
      if (db.learners.filter((x) => (x.createdAt || "").startsWith(today())).length > 500) return send(res, 429, { error: "আজ অনেকে ভর্তি হয়েছে, পরে চেষ্টা করুন" });
      me = { id: uid("lrn"), ...v, pin: newPin(), createdAt: new Date().toISOString() };
      db.learners.push(me);
      newLogin(res, "learner", me.id);
      var freshPin = me.pin;
    }
    let en = enrollOf(me, c.id);
    if (!en) {
      en = { id: uid("oce"), learnerId: me.id, courseId: c.id, status: c.access === "free" ? "active" : "pending", createdAt: new Date().toISOString() };
      db.ocEnrolls.push(en);
      upsertLead({ name: me.name, phone: me.phone, batch: me.klass, institution: me.college, course: c.title }, { type: "course", ref: en.id, campaign: c.title }, { status: en.status === "active" ? "admitted" : "interested" });
    }
    saveDb();
    let smsSent = false;
    if (freshPin && smsOn() && autoSmsOn("onlineLogin")) {
      const key = "ip:" + clientIp(req), now = Date.now(), byIp = (otpSent.get(key) || []).filter((t) => now - t < 3600e3);
      if (byIp.length < 10) { otpSent.set(key, [...byIp, now]); smsSent = (await smsLearnerLogin(me,true)).ok; saveDb(); }
    }
    return send(res, 200, { ok: true, status: en.status, pin: freshPin || "", smsSent, name: me.name });
  }
  // ভর্তি হওয়া (অনুমোদিত) শিক্ষার্থীর জন্য কোর্সের ক্লাসগুলো ক্রম অনুযায়ী; ঢোকেনি বা অনুমোদন বাকি — শুধু প্রিভিউ ক্লাস
  if (p === "/api/learn/lessons" && m === "GET") {
    const c = db.onlineCourses.find((x) => x.id === str(url.searchParams.get("id"), 60) && x.active);
    if (!c) return send(res, 404, { error: "কোর্সটি পাওয়া যায়নি" });
    const me = learnerOf(req, res), en = enrollOf(me, c.id), open = (en && en.status === "active") || !!getLogin(req, "admin");
    return send(res, 200, { open, lessons: (c.lessons || []).map((l) => ({ id: l.id, title: l.title, preview: !!l.preview, video: open || l.preview ? videoOf(l, `/api/learn/video/${c.id}/${l.id}?v=${l.file && l.file.v}`) : null })) });
  }
  const lvm = p.match(/^\/api\/learn\/video\/([\w-]+)\/([\w-]+)$/);
  if (lvm && m === "GET") {
    const c = db.onlineCourses.find((x) => x.id === lvm[1]), l = c && (c.lessons || []).find((x) => x.id === lvm[2]);
    if (!l || l.source !== "file" || !l.file) { res.writeHead(404); return res.end(); }
    const me = learnerOf(req), en = enrollOf(me, c.id);
    // দেখতে পারে: প্রিভিউ ক্লাস হলে সবাই; নইলে অনুমোদিত শিক্ষার্থী আর অ্যাডমিন (লক বন্ধ থাকলে অ্যাডমিন প্যানেল থেকে খোলা)
    const adminView = ADMIN_LOCK ? !!getLogin(req, "admin") : String(req.headers.referer || "").includes("/admin");
    if (!l.preview && !(en && en.status === "active") && !adminView) { res.writeHead(403); return res.end(); }
    return sendVideo(req, res, videoPath(lessonKey(c, l), l.file), VIDEO_TYPES[l.file.ext] || "video/mp4");
  }

  // ---- অনলাইন ভর্তির আবেদন ----
  if (p === "/api/apply" && m === "POST") {
    const b = await readBody(req, 1024 * 1024);
    if (b.website) return send(res, 200, { ok: true, appNo: "AP000000" }); // বট ফাঁদ
    const v = validateEnrollment(b, b.session);
    if (v.error) return send(res, 400, { error: v.error });
    const session = activeSessions().includes(str(b.session, 20)) ? str(b.session, 20) : "";
    const batch = db.batches.find((x) => x.id === str(b.batchId, 60) && x.session === session && x.active !== false);
    const a = { courseId: v.course.id, chapters: v.chapters, session, batchId: batch ? batch.id : "", ...STUDENT_KEYS(b), message: str(b.message, 1000) };
    if (!["M", "F", "O"].includes(b.gender)) a.gender = "";
    if (!session) return send(res, 400, { error: "আপনার সেশন বেছে নিন" });
    if (a.name.length < 2 || !/^01\d{9}$/.test(a.phone)) return send(res, 400, { error: "শিক্ষার্থীর নাম ও সঠিক মোবাইল নম্বর দিন" });
    for (const [k, label] of [["guardianPhone", "অভিভাবকের"], ["fatherPhone", "বাবার"], ["motherPhone", "মায়ের"], ["phone2", "শিক্ষার্থীর ২য়"], ["whatsapp", "হোয়াটসঅ্যাপ"], ["refPhone", "রেফারেন্সকারীর"]])
      if (a[k] && !/^01\d{9}$/.test(a[k])) return send(res, 400, { error: `${label} মোবাইল নম্বর ঠিক নেই` });
    // একই মোবাইলে একই মডিউলে খোলা আবেদন থাকলে নতুন করে না বানিয়ে সেটাই ফেরত
    const old = db.applications.find((x) => x.phone === a.phone && x.courseId === a.courseId && ["pending", "contacted"].includes(x.status));
    if (old) return send(res, 200, { ok: true, again: true, appNo: old.appNo, status: old.status, createdAt: old.createdAt });
    if (db.applications.filter((x) => (x.createdAt || "").startsWith(today())).length > 200) return send(res, 429, { error: "আজ অনেক আবেদন এসেছে, পরে চেষ্টা করুন" });
    const item = { id: uid("app"), appNo: nextAppNo(), ...a, fee: v.fee, status: "pending", note: "", studentId: "", photo: false, createdAt: new Date().toISOString() };
    if (b.photo) item.photo = savePhoto(b.photo, "a", item.id);
    db.applications.push(item);
    saveDb();
    return send(res, 200, { ok: true, appNo: item.appNo, status: item.status, createdAt: item.createdAt, fee: v.fee });
  }
  if (p === "/api/online-apply" && m === "POST") {
    const b = await readBody(req, 20000);
    if (b.website) return send(res, 200, { ok: true, appNo: "OA000000" }); // বট ফাঁদ
    const course = db.courses.find((c) => c.id === str(b.courseId, 60) && c.active !== false && c.mode === "online");
    if (!course) return send(res, 400, { error: "একটি অনলাইন মডিউল বেছে নিন" });
    const a = {
      courseId: course.id, nameEn: str(b.nameEn, 120).replace(/\s+/g, " "), college: str(b.college, 150),
      group: str(b.group, 40), hscBatch: str(b.hscBatch, 10), phone: phoneOf(b.phone), guardianPhone: phoneOf(b.guardianPhone),
    };
    if (!/^[A-Za-z][A-Za-z .'-]{1,119}$/.test(a.nameEn)) return send(res, 400, { error: "নাম ইংরেজিতে লিখুন (যেমন: Md Rahim Uddin)" });
    if (a.college.length < 2) return send(res, 400, { error: "কলেজের নাম লিখুন" });
    if (!ONLINE_GROUPS.includes(a.group)) return send(res, 400, { error: "বিভাগ বেছে নিন" });
    if (!hscBatches().includes(a.hscBatch)) return send(res, 400, { error: "এইচএসসি ব্যাচ বেছে নিন" });
    if (!/^01\d{9}$/.test(a.phone)) return send(res, 400, { error: "শিক্ষার্থীর সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)" });
    if (!/^01\d{9}$/.test(a.guardianPhone)) return send(res, 400, { error: "অভিভাবকের সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)" });
    // একই মোবাইলে একই মডিউলে খোলা আবেদন থাকলে নতুন না বানিয়ে সেটাই
    const want = course.feeType === "chapter" ? [...new Set((Array.isArray(b.chapters) ? b.chapters : []).map((x) => str(x, 10)))].sort().join(",") : "";
    const old = db.onlineApps.find((x) => x.phone === a.phone && x.courseId === a.courseId && ["pending", "contacted"].includes(x.status) && [...(x.chapters || [])].sort().join(",") === want);
    if (old) return send(res, 200, { ok: true, again: true, appNo: old.appNo, createdAt: old.createdAt, fee: old.fee, pay: payView(old) });
    if (db.onlineApps.filter((x) => (x.createdAt || "").startsWith(today())).length > 200) return send(res, 429, { error: "আজ অনেক আবেদন এসেছে, পরে চেষ্টা করুন" });
    let chapters = [], fee = course.fee;
    if (course.feeType === "chapter") { const v = validateEnrollment({ courseId: course.id, chapters: b.chapters }); if (v.error) return send(res, 400, { error: v.error }); chapters = v.chapters; fee = v.fee; }
    const item = { id: uid("oap"), appNo: nextOnlineAppNo(), ...a, chapters, fee, feeType: course.feeType, status: "pending", note: "", createdAt: new Date().toISOString() };
    db.onlineApps.push(item);
    saveDb();
    return send(res, 200, { ok: true, appNo: item.appNo, createdAt: item.createdAt, fee: item.fee, pay: payView(item) });
  }
  // পেমেন্ট শুরু / TrxID জমা — আবেদন নম্বর আর মোবাইল মিললে
  const ppm = p.match(/^\/api\/online-apply\/pay\/(init|manual)$/);
  if (ppm && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 5000);
    const a = db.onlineApps.find((x) => x.appNo === str(b.appNo, 20).toUpperCase() && x.phone === phoneOf(b.phone));
    if (!a) { noteFail(ip); return send(res, 404, { error: "আবেদন পাওয়া যায়নি" }); }
    if (!(a.fee > 0)) return send(res, 400, { error: "এই মডিউলে কোনো ফি নেই" });
    if (a.pay && a.pay.status === "paid") return send(res, 400, { error: "এই আবেদনের পেমেন্ট আগেই হয়ে গেছে" });
    if (ppm[1] === "manual") {
      const method = str(b.method, 10);
      if (!["bkash", "nagad", "rocket", "upay", "bank"].includes(method)) return send(res, 400, { error: "পেমেন্টের মাধ্যম বেছে নিন" });
      const trxId = str(b.trxId, 40).toUpperCase().replace(/\s+/g, ""), sender = method === "bank" ? str(b.sender, 120) : phoneOf(b.sender);
      if (method !== "bank" && !/^01\d{9}$/.test(sender)) return send(res, 400, { error: "যে নম্বর থেকে টাকা পাঠিয়েছেন সেটা সঠিকভাবে দিন" });
      if (method === "bank" && sender.length < 2) return send(res, 400, { error: "যে অ্যাকাউন্ট / নাম থেকে টাকা পাঠিয়েছেন সেটা লিখুন" });
      if (!/^[A-Z0-9-]{4,40}$/.test(trxId)) return send(res, 400, { error: method === "bank" ? "ব্যাংকের রেফারেন্স / ট্রানজেকশন নম্বর দিন" : "সঠিক TrxID দিন (যেমন 9F7A2B3C4D)" });
      if (db.onlineApps.some((x) => x !== a && x.pay && x.pay.trxId === trxId)) return send(res, 400, { error: "এই TrxID আগে একটি আবেদনে ব্যবহার হয়েছে" });
      a.pay = { status: "verifying", method, sender, trxId, amount: a.fee, at: new Date().toISOString() };
      saveDb();
      return send(res, 200, { ok: true, pay: payView(a) });
    }
    if (!gatewayOn()) return send(res, 400, { error: "অনলাইন গেটওয়ে এখনো চালু হয়নি — নিচের বিকাশ / নগদ / রকেট / ব্যাংক দিয়ে পাঠান" });
    const tranId = `${a.appNo}-${Date.now().toString(36).toUpperCase()}`, base = siteBase(req), course = db.courses.find((c) => c.id === a.courseId) || {};
    const form = new URLSearchParams({
      store_id: payCfg.sslStoreId, store_passwd: payCfg.sslStorePass, total_amount: String(a.fee), currency: "BDT", tran_id: tranId,
      success_url: `${base}/api/pay/ssl/success`, fail_url: `${base}/api/pay/ssl/fail`, cancel_url: `${base}/api/pay/ssl/cancel`, ipn_url: `${base}/api/pay/ssl/ipn`,
      cus_name: a.nameEn, cus_email: db.settings.email || "info@example.com", cus_add1: db.settings.address || "Bangladesh", cus_city: "Dhaka", cus_postcode: "1000", cus_country: "Bangladesh", cus_phone: a.phone,
      shipping_method: "NO", num_of_item: "1", product_name: str(course.name || "Online Course", 100), product_category: "Education", product_profile: "non-physical-goods", value_a: a.appNo,
    });
    try {
      const r = await (await fetch(`${sslBase()}/gwprocess/v4/api.php`, { method: "POST", body: form })).json();
      if (r.status !== "SUCCESS" || !r.GatewayPageURL) return send(res, 502, { error: "গেটওয়ে চালু হয়নি: " + str(r.failedreason || "পরে চেষ্টা করুন", 200) });
      a.pay = { status: "initiated", method: "gateway", tranId, amount: a.fee, at: new Date().toISOString() };
      saveDb();
      return send(res, 200, { ok: true, url: r.GatewayPageURL });
    } catch { return send(res, 502, { error: "গেটওয়েতে যোগাযোগ করা যায়নি — ইন্টারনেট দেখুন বা পরে চেষ্টা করুন" }); }
  }
  if (p === "/api/online-apply/account" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 5000);
    const a = db.onlineApps.find((x) => x.appNo === str(b.appNo, 20).toUpperCase() && x.phone === phoneOf(b.phone));
    if (!a) { noteFail(ip); return send(res, 404, { error: "আবেদন পাওয়া যায়নি" }); }
    const s = a.studentId && a.pay && a.pay.method === "gateway" && a.pay.status === "paid" ? db.students.find((x) => x.id === a.studentId) : null;
    return send(res, 200, s ? { studentId: s.id, pin: s.pin } : { studentId: "" });
  }
  // গেটওয়ে থেকে ফেরা: success / fail / cancel — শিক্ষার্থীর ব্রাউজার আসে (পরে ভর্তির পাতায় পাঠানো); ipn — SSLCommerz সার্ভার নিজে জানায়
  const psm = p.match(/^\/api\/pay\/ssl\/(success|fail|cancel|ipn)$/);
  if (psm && m === "POST") {
    let f = {};
    try { f = Object.fromEntries(new URLSearchParams((await readRaw(req, 64 * 1024)).toString("utf8"))); } catch {}
    let a = db.onlineApps.find((x) => x.pay && x.pay.tranId && x.pay.tranId === str(f.tran_id, 80));
    if (["success", "ipn"].includes(psm[1])) a = await sslConfirm(f);
    else if (a && a.pay.status !== "paid") { a.pay.status = psm[1] === "fail" ? "failed" : "cancelled"; saveDb(); }
    if (psm[1] === "ipn") return send(res, 200, { ok: true });
    const result = a && a.pay.status === "paid" ? "success" : psm[1] === "cancel" ? "cancel" : "fail";
    res.writeHead(302, { Location: `/online-apply?pay=${result}${a ? "&app=" + encodeURIComponent(a.appNo) : ""}` });
    return res.end();
  }
  if (p === "/api/apply/status" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const b = await readBody(req, 5000);
    const phone = phoneOf(b.phone);
    if (!/^01\d{9}$/.test(phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)" });
    const courseName = (id) => (db.courses.find((c) => c.id === id) || {}).name || "";
    const offline = db.applications.filter((x) => x.phone === phone).map((a) => {
      const course = db.courses.find((c) => c.id === a.courseId), batch = db.batches.find((x) => x.id === a.batchId);
      const chapterNames = course ? (course.chapters || []).filter((c) => (a.chapters || []).includes(c.id)).map((c) => c.name) : [];
      return { appNo: a.appNo, name: a.name, phone: a.phone, session: a.session, status: a.status, note: a.note, createdAt: a.createdAt,
        course: course ? course.name : "", chapters: chapterNames, batch: batchLabel(batch), studentId: a.status === "approved" ? a.studentId : "" };
    });
    const online = db.onlineApps.filter((x) => x.phone === phone).map((a) => ({ appNo: a.appNo, name: a.nameEn, phone: a.phone, status: a.status, note: a.note,
      createdAt: a.createdAt, course: courseName(a.courseId) + " (অনলাইন)", fee: a.fee, pay: payView(a), studentId: a.status === "approved" ? a.studentId || "" : "" }));
    const list = [...offline, ...online].sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
    if (!list.length) { noteFail(ip); return send(res, 404, { error: "এই মোবাইল নম্বরে কোনো আবেদন পাওয়া যায়নি" }); }
    return send(res, 200, { list });
  }

  // ---- অ্যাডমিন লগইন ----
  if (p === "/api/admin/status") return send(res, 200, ADMIN_LOCK ? { setup: authReady(), loggedIn: !!getLogin(req, "admin"), lock: true } : { setup: true, loggedIn: true, lock: false });
  // প্রথমবার (বা পুরনো শুধু-পাসওয়ার্ডের auth.json থাকলে): PIN + ইমেইল + পাসওয়ার্ড একসাথে ঠিক করা
  if (p === "/api/admin/setup" && m === "POST") {
    if (authReady()) return send(res, 400, { error: "Login is already set up" });
    const b = await readBody(req);
    const pin = enDigits(str(b.pin, 10)), email = normEmail(b.email), password = str(b.password, 200);
    if (!validPin(pin)) return send(res, 400, { error: "PIN must be exactly 6 digits" });
    if (!validEmail(email)) return send(res, 400, { error: "Enter a valid email" });
    if (password.length < 8) return send(res, 400, { error: "Password must be at least 8 characters" });
    setCreds({ pin, email, password });
    newLogin(res, "admin");
    return send(res, 200, { ok: true });
  }
  // ধাপ ১: PIN
  if (p === "/api/admin/pin" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "Too many wrong attempts. Try again in 5 minutes." });
    const b = await readBody(req);
    if (!checkPin(enDigits(str(b.pin, 10)))) { noteFail(ip); return send(res, 401, { error: "Wrong PIN" }); }
    for (const [k, v] of pinTickets) if (v.exp < Date.now()) pinTickets.delete(k);
    const ticket = crypto.randomBytes(24).toString("hex");
    pinTickets.set(ticket, { ip, exp: Date.now() + 5 * 60e3 });
    return send(res, 200, { ok: true, ticket });
  }
  // ধাপ ২: ইমেইল + পাসওয়ার্ড (PIN-এর টিকিট লাগবে)
  if (p === "/api/admin/login" && m === "POST") {
    if (tooManyFails(ip)) return send(res, 429, { error: "Too many wrong attempts. Try again in 5 minutes." });
    const b = await readBody(req);
    const t = pinTickets.get(str(b.ticket, 100));
    if (!t || t.ip !== ip || t.exp < Date.now()) { pinTickets.delete(str(b.ticket, 100)); return send(res, 401, { error: "Time is up — please re-enter PIN", restart: true }); }
    const okEmail = authReady() && normEmail(b.email) === auth.email;
    if (!okEmail || !checkPassword(str(b.password, 200))) { noteFail(ip); return send(res, 401, { error: "Wrong email or password" }); }
    pinTickets.delete(str(b.ticket, 100));
    loginFails.delete(ip);
    if (ownerSecurity.enabled) { ownerBrowser(req,res); try { return send(res,200,await ownerStart(req,"login")); } catch(e) { return send(res,e.status||503,{error:e.message}); } }
    newLogin(res, "admin");
    return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/security/verify" && m === "POST") {
    try { const result=await ownerVerify(req,await readBody(req,2000)); if(result.login) newLogin(res,"admin"); return send(res,200,result); }
    catch(e) { return send(res,e.status||503,{error:e.message}); }
  }
  if (p === "/api/admin/logout" && m === "POST") { clearLogin(req, res, "admin"); return send(res, 200, { ok: true }); }

  // শিক্ষার্থী প্যানেলের ডেটা কার: নিজের লগইন, অথবা অ্যাডমিন / মডারেটর "?as=আইডি" দিয়ে কোনো শিক্ষার্থীর প্যানেল দেখছে (শুধু দেখা)
  const panelStudent = (r2) => {
    const as = url.searchParams.get("as");
    if (as) return m !== "GET" || (ADMIN_LOCK && !getLogin(req, "admin") && !modOf(req)) ? null : db.students.find((x) => x.id === as) || null;
    const sess = getLogin(req, "student", r2);
    return (sess && db.students.find((x) => x.id === sess.sid)) || null;
  };
  // ---- শিক্ষার্থী লগইন ----
  if (p === "/api/student/login" && m === "POST") {
    const b = await readBody(req), idKey = loginText(str(b.id, 40)).toUpperCase();
    if (loginLocked(ip, idKey)) return send(res, 429, { error: "অনেকবার ভুল হয়েছে। ৫ মিনিট পরে চেষ্টা করুন।" });
    const s = studentByLogin(str(b.id, 40), str(b.pin, 10));
    if (!s || s.status === "inactive") { noteLoginFail(ip, idKey); return send(res, 401, { error: "আইডি বা PIN মেলেনি। ভর্তির সময় পাওয়া আইডি ও PIN দিন — সংখ্যা ইংরেজিতে (0-9) লিখুন।" }); }
    clearLoginFails(ip, idKey);
    newLogin(res, "student", s.id);
    return send(res, 200, { ok: true });
  }
  if (p === "/api/student/logout" && m === "POST") { clearLogin(req, res, "student"); return send(res, 200, { ok: true }); }
  // ⭐ রেটিং — প্রত্যেক শিক্ষার্থী একটাই রেটিং দেয় (আবার দিলে আগেরটা বদলায়); অ্যাডমিন ভিউ থেকে দেওয়া যায় না
  if (p === "/api/student/rating" && m === "POST") {
    const sess = getLogin(req, "student");
    const s = sess && db.students.find((x) => x.id === sess.sid && x.status !== "inactive");
    if (!s) return send(res, 401, { error: "লগইন করুন" });
    const b = await readBody(req);
    const stars = Math.round(Number(b.stars));
    if (!(stars >= 1 && stars <= 5)) return send(res, 400, { error: "১ থেকে ৫ তারার মধ্যে বেছে নাও" });
    const comment = str(b.comment, 300);
    const old = db.ratings.find((r) => r.studentId === s.id);
    if (old) Object.assign(old, { stars, comment, at: new Date().toISOString() });
    else db.ratings.push({ id: uid("rt"), studentId: s.id, stars, comment, at: new Date().toISOString() });
    saveDb();
    return send(res, 200, { ok: true, rating: { stars, comment } });
  }
  // অনলাইন কুইজ — শুরু / জমা / উত্তর দেখা (ব্যাচের শিক্ষার্থী)
  const sqm = p.match(/^\/api\/student\/quiz\/(start|submit|review)$/);
  if (sqm) {
    const sess = getLogin(req, "student");
    const s = sess && db.students.find((x) => x.id === sess.sid);
    if (!s) return send(res, 401, { error: "লগইন করুন" });
    return quizAction(req, res, sqm[1], m, url, s.id, (q) => quizFor(q, s));
  }
  // ---- অনলাইন কুইজ পেজ (/quiz): ব্যাচের বাইরের শিক্ষার্থী ছোট ফর্ম পূরণ করে "সবার জন্য খোলা" কুইজ দেয় ----
  if (p === "/api/quiz/public" && m === "GET") {
    const g = guestOf(req);
    return send(res, 200, {
      hsc: hscOptions(), groups: QUIZ_GROUPS,
      me: g ? { id: g.id, name: g.name, phone: g.phone, hsc: g.hsc, group: g.group, college: g.college } : null,
      quizzes: db.quizzes.filter(quizForGuest).map((q) => quizCard(q, g ? g.id : "")).sort(byOpens),
    });
  }
  // কুইজের অতিথি: লগইন / নতুন অ্যাকাউন্ট "অতিথি লগইন" দিয়ে (মোবাইল + PIN, SMS চালু থাকলে কোড দিয়ে যাচাই);
  // এখানে শুধু লগইন করা অতিথি নিজের তথ্য (নাম, ব্যাচ, গ্রুপ, কলেজ) বদলায় — মোবাইল নম্বর (আইডি) বদলায় না
  if (p === "/api/quiz/join" && m === "POST") {
    const g = guestOf(req);
    if (!g) return send(res, 401, { error: "কুইজ দিতে আগে অতিথি অ্যাকাউন্টে লগইন করো" });
    const b = await readBody(req, 5000);
    const v = { name: str(b.name, 80), hsc: str(b.hsc, 20), group: str(b.group, 30), college: str(b.college, 150) };
    if (v.name.length < 2) return send(res, 400, { error: "তোমার নাম লেখো" });
    if (!hscOptions().includes(v.hsc)) return send(res, 400, { error: "এইচএসসি ব্যাচ বেছে নাও" });
    if (!QUIZ_GROUPS.includes(v.group)) return send(res, 400, { error: "গ্রুপ বেছে নাও" });
    if (v.college.length < 2) return send(res, 400, { error: "কলেজের নাম লেখো" });
    Object.assign(g, v, { updatedAt: new Date().toISOString() });
    upsertLead({ name: g.name, phone: g.phone, batch: g.hsc, institution: g.college }, { type: "quiz", ref: g.id, note: g.group }); // সম্ভাব্য শিক্ষার্থীর তালিকায়
    saveDb();
    return send(res, 200, { ok: true, id: g.id });
  }
  if (p === "/api/quiz/logout" && m === "POST") { clearLogin(req, res, "guest"); return send(res, 200, { ok: true }); }
  const gqm = p.match(/^\/api\/quiz\/(start|submit|review)$/);
  if (gqm) {
    const g = guestOf(req);
    if (!g) return send(res, 401, { error: "আগে ফর্মটা পূরণ করো" });
    return quizAction(req, res, gqm[1], m, url, g.id, quizForGuest);
  }
  // শিক্ষার্থী শুধু নিজের পরীক্ষার প্রশ্ন / উত্তরপত্র আর নিজের খাতা দেখতে পারে
  const srm = p.match(/^\/api\/student\/routine\/([\w-]+)\/pdf$/);
  if (srm && m === "GET") {
    const ps = panelStudent(), r = db.examRoutines.find((x) => x.id === srm[1]);
    if (!ps) return send(res, 401, { error: "লগইন করুন" });
    if (!r || !routineForStudent(r, ps)) return send(res, 404, { error: "পাওয়া যায়নি" });
    return sendExamRoutine(res, r, url);
  }
  const sheet = p.match(/^\/api\/student\/result-sheet\/([\w-]+)$/);
  if (sheet && m === "GET") {
    const viewer = panelStudent();
    if (!viewer) return send(res, 401, { error: "লগইন করুন" });
    const ex = db.exams.find((item) => item.id === sheet[1]);
    if (!ex || !(ex.studentIds || []).includes(viewer.id) || !isPublishedFor(ex, viewer))
      return send(res, 404, { error: "ফলাফল শিট পাওয়া যায়নি" });

    const students = new Map(db.students.map((student) => [student.id, student]));
    const batches = new Map(db.batches.map((batch) => [batch.id, batch]));
    const parts = EC.parts(ex);
    const number = (value) => value == null ? "—" : bnNum(EC.round2(value));
    const ranks = new Map();
    const byBatch = new Map();
    const results = EC.results(ex);
    for (const row of results.present) {
      const batchId = students.get(row.sid)?.batchId;
      if (!row.pass || !batchId || !ex.published[batchId]) continue;
      if (!byBatch.has(batchId)) byBatch.set(batchId, []);
      byBatch.get(batchId).push(row);
    }
    for (const rows of byBatch.values()) {
      let rank = 0, previous = null;
      rows.forEach((row, index) => {
        const score = Math.round((row.total + row.cq / 1e4) * 100);
        if (score !== previous) rank = index + 1;
        previous = score;
        ranks.set(row.sid, rank);
      });
    }
    const body = results.rows.filter((row) => isPublishedFor(ex, students.get(row.sid))
      && (!row.absent || ((ex.marks || {})[row.sid] || []).some(EC.isAbsent))).map((row) => {
      const student = students.get(row.sid);
      return [number(row.rank), number(ranks.get(row.sid)), row.sid, student.name, batchLabel(batches.get(student.batchId)) || "—",
        ...parts.map((part) => row.absent ? "—" : number(row.scores[part.key])),
        number(row.total), row.absent ? "—" : bnNum(Math.round(row.percent)) + "%",
        row.absent ? "অনুপস্থিত" : row.pass ? "পাস" : "ফেল"];
    });
    const head = ["সেশন মেধা", "ব্যাচ মেধা", "আইডি", "নাম", "ব্যাচ", ...parts.map((part) => part.subject + " " + part.part.toUpperCase()), "মোট", "%", "ফলাফল"];
    const title = ex.title + " — রেজাল্ট শিট";
    const sub = EC.typeName(ex.type) + " · " + (ex.date ? receiptDate(ex.date) : "—") + " · পূর্ণমান " + number(EC.fullOf(ex));
    const { nameBn, address, phone } = db.settings;
    const data = Buffer.from(JSON.stringify({ sheet: { title, sub, head, body }, settings: { nameBn, address, phone } })).toString("base64");
    const nonce = crypto.randomBytes(18).toString("base64");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; script-src 'self' 'nonce-" + nonce + "'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self'; frame-ancestors 'none'",
      "X-Robots-Tag": "noindex, nofollow" });
    return res.end('<!doctype html><html lang="bn"><meta charset="utf-8"><title>ফলাফল শিট</title><body><script src="/js/common.js?v=shared-review-sheet"></script><script src="/js/student-result-sheet.js" data-sheet="' + data + '" nonce="' + nonce + '"></script></body></html>');
  }
  const sdm = p.match(/^\/api\/student\/docs\/([\w-]+)\/file$/);
  if (sdm && m === "GET") {
    const ps = panelStudent(), sess = ps && { sid: ps.id };
    if (!sess) return send(res, 401, { error: "লগইন করুন" });
    const d = db.docs.find((x) => x.id === sdm[1]), ex = d && db.exams.find((e) => e.id === d.examId);
    const me = ps;
    const mine = ex && ((ex.studentIds || []).includes(sess.sid) || (ex.marks || {})[sess.sid]) && (d.category !== "script" || (d.studentId === sess.sid && isPublishedFor(ex, me)));
    if (!mine) return send(res, 404, { error: "পাওয়া যায়নি" });
    return sendDoc(req, res, d, url);
  }
  if (p === "/api/student/profile" && m === "POST") {
    const session = getLogin(req, "student");
    const student = session && db.students.find(s => s.id === session.sid && s.status !== "inactive");
    if (!student) return send(res, 401, { error: "শিক্ষার্থী হিসেবে লগইন করুন" });
    return updateStudentProfile(req, res, student);
  }
  if (p === "/api/student/photo-request") {
    const session = getLogin(req, "student");
    const student = session && db.students.find(s => s.id === session.sid && s.status !== "inactive");
    if (!student) return send(res, 401, { error: "শিক্ষার্থী হিসেবে লগইন করুন" });
    if (m === "POST") return studentPhotoRequest(req, res, student);
    if (m === "GET" && student.pendingPhoto) return sendPhoto(res, "p", student.id);
    return send(res, 404, { error: "ছবি পাওয়া যায়নি" });
  }
  if (p === "/api/student/photo-adjust" && m === "POST") {
    const session = getLogin(req, "student");
    const student = session && db.students.find(s => s.id === session.sid && s.status !== "inactive");
    if (!student) return send(res, 401, { error: "শিক্ষার্থী হিসেবে লগইন করুন" });
    return studentPhotoAdjust(req, res, student);
  }
  if (p === "/api/student/photo" && m === "GET") {
    const ps = panelStudent();
    if (!ps) return send(res, 401, { error: "লগইন করুন" });
    return sendPhoto(res, "s", ps.id);
  }
  if (p === "/api/student/photo-original" && m === "GET") {
    const ps = panelStudent();
    if (!ps) return send(res, 401, { error: "লগইন করুন" });
    return sendPhoto(res, "o", ps.id, { fallback: "s", download: url.searchParams.get("download") === "1" ? `${ps.id}-photo.jpg` : "" });
  }
  const svm = p.match(/^\/api\/student\/video\/([\w-]+)\/([\w-]+)$/);
  if (svm && m === "GET") {
    const c = db.courses.find((x) => x.id === svm[1]), l = c && (c.lessons || []).find((x) => x.id === svm[2]);
    if (!l || l.source !== "file" || !l.file) { res.writeHead(404); return res.end(); }
    const sess = getLogin(req, "student");
    const adminView = ADMIN_LOCK ? !!getLogin(req, "admin") : String(req.headers.referer || "").includes("/admin");
    const mine = sess && db.enrollments.some((e) => e.studentId === sess.sid && e.courseId === c.id && e.status === "active" && accessOpen(e) && lessonAllowed(c, e, l)); // মেয়াদ শেষ হলে বা অধ্যায় কেনা না থাকলে বন্ধ
    if (!mine && !adminView) { res.writeHead(403); return res.end(); }
    return sendVideo(req, res, videoPath(modLessonKey(c, l), l.file), VIDEO_TYPES[l.file.ext] || "video/mp4");
  }
  // শিক্ষার্থী নিজের পেমেন্টের রসিদ খোলে (প্রিন্ট / PDF বাটনসহ); অন্যের রসিদ নয়
  const myReceipt = p.match(/^\/api\/student\/receipt\/([\w-]+)$/);
  if (myReceipt && m === "GET") {
    const s = panelStudent(res);
    if (!s) return send(res, 401, { error: "লগইন করুন" });
    const payment = db.payments.find((x) => x.id === myReceipt[1] && x.studentId === s.id);
    if (!payment) return send(res, 404, { error: "রসিদ পাওয়া যায়নি" });
    return sendPaymentReceipt(res, payment, false);
  }
  if(p==="/api/student/banners"&&m==="GET"){const student=panelStudent(res);if(!student)return send(res,401,{error:"লগইন করুন"});return send(res,200,{banners:liveBanners(),seconds:Math.max(2,Number(db.settings.bannerSeconds)||5)});}
  if (p === "/api/student/me" && m === "GET") {
    const s = panelStudent(res);
    if (!s) return send(res, 401, { error: "লগইন করুন" });
    const batch = db.batches.find((b) => b.id === s.batchId) || null;
    const { pin, note, profileChangeHistory, ...profile } = s;
    profile.approvedContacts = approvedProfileContacts(s);
    const fees = feeSummary(s);
    return send(res, 200, {
      profile, profileCompletion: studentProfileCompletion(s), batch, courses: fees.items.filter((i) => i.status === "active" && i.kind !== "previous_due").map((i) => i.course),
      attendance: attendanceFor(s.id), results: resultsFor(s), schedule: scheduleFor(s),
      banners:liveBanners(),bannerSeconds:Math.max(2,Number(db.settings.bannerSeconds)||5),
      classMoments: liveGallery(true).sort((a, b) => (b.date || "").localeCompare(a.date || "")),
      examRoutines: db.examRoutines.filter((r) => routineForStudent(r, s)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(({ id, title, type, pdf, createdAt }) => ({ id, title, type, pdf, createdAt })),
      payments: db.payments.filter((x) => x.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date)),
      fees, books: studentBookAccount(s.id), notices: panelNotices(s), panelGreetingSchedule:panelGreetingSchedule(),
      quizzes: quizzesFor(s),
      // নিজের ব্যাচের বাড়ির কাজ / পড়া (পুরো সেশনের জন্য দেওয়া হলেও) আর নিজের অবস্থা
      homework: db.homework.filter((h) => !(h.disabledBatches || []).includes(s.batchId) && h.session === s.session && (!(h.batchIds || []).length || h.batchIds.includes(s.batchId)))
        .map(({ id, kind, title, details, subject, chapter, givenDate, dueDate, checks }) => ({ id, kind, title, details, subject, chapter, givenDate, dueDate, status: (checks || {})[s.id] || "" }))
        .sort((a, b) => (b.dueDate || b.givenDate).localeCompare(a.dueDate || a.givenDate)).slice(0, 60),
      attendanceClosures: studentBatchClosures(s),
      // নিজের ব্যাচের চলমান / সামনের বন্ধ (ছুটি)
      closures: studentBatchClosures(s).filter(c=>c.to>=today()),
      myRating: (({ stars, comment } = {}) => (stars ? { stars, comment } : null))(db.ratings.find((r) => r.studentId === s.id)),
      // ভর্তি থাকা মডিউলের রেকর্ড ক্লাস (ক্রম অনুযায়ী) — YouTube আইডি বা নিজের সার্ভারের ভিডিও
      // মেয়াদ শেষ হলে সেই মডিউলের ক্লাসের তালিকা পাঠানো হয় না (locked) — শুধু মেয়াদের তথ্য
      videos: db.enrollments.filter((e) => e.studentId === s.id && e.status === "active").map((e) => ({ e, c: db.courses.find((c) => c.id === e.courseId) }))
        .filter(({ c }) => c && (c.lessons || []).length).map(({ e, c }) => { const acc = accessInfo(e); return { id: c.id, code: c.code, name: c.name, access: acc, locked: acc.expired,
          chapters: c.feeType === "chapter" ? (c.chapters || []).filter((x) => (e.chapters || []).includes(x.id)).map((x) => ({ id: x.id, name: x.name })) : [],
          lessons: acc.expired ? [] : c.lessons.filter((l) => lessonAllowed(c, e, l)).map((l) => ({ chapter: l.chapter || "", id: l.id, title: l.title, video: videoOf(l, `/api/student/video/${c.id}/${l.id}?v=${l.file && l.file.v}`) })).filter((l) => l.video) }; }),
      site: { name: db.settings.name, phone: db.settings.phone, address: db.settings.address },
    });
  }

  if (p.startsWith("/api/mod/")) return modApi(req, res, p, m, ip);
  // ---- এখান থেকে নিচে শুধু অ্যাডমিন ----
  if (!p.startsWith("/api/admin/")) return send(res, 404, { error: "পাওয়া যায়নি" });
  if (ADMIN_LOCK && !getLogin(req, "admin", res)) return send(res, 401, { error: "লগইন করুন" });
  noteAdminDevice(req);
  const devm = p.match(/^\/api\/admin\/devices(?:\/(here|logout))?$/);
  if (devm) return adminDevices(req, res, devm[1]);

  // অফলাইন মডিউলের শিক্ষার্থীদের অনলাইন মডিউলের অ্যাক্সেস: যাদের আগে থেকে ঐ অনলাইন মডিউল নেই তাদের ফি ০ দিয়ে ভর্তি (মেয়াদ আজ থেকে);
  // GET = কতজন পাবে তার হিসাব, POST = দেওয়া, DELETE = এই অফলাইন মডিউল থেকে দেওয়া অ্যাক্সেস তুলে নেওয়া
  if (p === "/api/admin/grant-online") {
    const from = db.courses.find((c) => c.id === str(url.searchParams.get("from"), 60)), to = db.courses.find((c) => c.id === str(url.searchParams.get("to"), 60));
    if (!from || from.mode === "online") return send(res, 400, { error: "একটা অফলাইন মডিউল বাছুন" });
    if (!to || to.mode !== "online") return send(res, 400, { error: "একটা অনলাইন মডিউল বাছুন" });
    const studs = [...new Set(db.enrollments.filter((e) => e.courseId === from.id && e.status === "active").map((e) => e.studentId))]
      .map((id) => db.students.find((x) => x.id === id)).filter((x) => x && x.status !== "inactive");
    const has = (st) => db.enrollments.find((e) => e.studentId === st.id && e.courseId === to.id && e.status === "active");
    const granted = () => db.enrollments.filter((e) => e.courseId === to.id && e.status === "active" && e.grantedFrom === from.id);
    if (m === "GET") return send(res, 200, { total: studs.length, already: studs.filter(has).length, granted: granted().length });
    if (m === "DELETE") { const g = granted(); g.forEach((e) => { e.status = "ended"; e.endDate = today(); e.updatedAt = new Date().toISOString(); }); saveDb(); return send(res, 200, { ok: true, removed: g.length }); }
    if (m === "POST") {
      const b = await readBody(req, 5000);
      const v = validateEnrollment({ courseId: to.id, chapters: to.feeType === "chapter" ? (b.allChapters ? (to.chapters || []).map((x) => x.id) : b.chapters) : [] });
      if (v.error) return send(res, 400, { error: v.error });
      let added = 0;
      for (const st of studs) {
        if (has(st)) continue;
        const enr = createEnrollment(st.id, { ...v, fee: 0, discount: 0 }, today(), "");
        enr.grantedFrom = from.id; added++;
      }
      saveDb();
      return send(res, 200, { ok: true, added, skipped: studs.length - added });
    }
  }
  // মেয়াদ: সব ভর্তির (মেয়াদওয়ালা মডিউল) আর প্রিমিয়াম ই-বুক ক্রেতার তালিকা
  if (p === "/api/admin/access" && m === "GET") {
    const enr = db.enrollments.filter((e) => e.status === "active").map((e) => { const c = db.courses.find((x) => x.id === e.courseId), st = db.students.find((x) => x.id === e.studentId);
      return c && st && (c.validityDays > 0 || e.accessUntil || e.accessLifetime) ? { kind: "course", id: e.id, studentId: st.id, name: st.name || st.nameEn, phone: st.phone, item: c.name, mode: c.mode, since: e.startDate, days: c.validityDays, ...accessInfo(e) } : null; }).filter(Boolean);
    const eb = db.ebooks.filter((e) => e.kind === "premium").flatMap((e) => (e.buyers || []).map((ph) => { const end = ebookBuyerEnd(e, ph), g = db.quizGuests.find((x) => x.phone === ph);
      return { kind: "ebook", id: e.id, phone: ph, name: g ? g.name : "", item: e.title, since: (e.buyerSince || {})[ph] || "", days: e.validityDays || 0, until: end, lifetime: !end, expired: !!end && end < today(), daysLeft: end ? Math.round((new Date(end + "T00:00:00") - new Date(today() + "T00:00:00")) / 864e5) : null }; }));
    return send(res, 200, { today: today(), items: [...enr, ...eb] });
  }
  // মেয়াদ বাড়ানো: addDays (বর্তমান শেষ তারিখ বা আজ — যেটা পরে — থেকে), until (নির্দিষ্ট তারিখ), lifetime (আজীবন), reset (মডিউলের নিয়মে ফেরা)
  if (p === "/api/admin/access" && m === "POST") {
    const b = await readBody(req, 2000), until = /^\d{4}-\d{2}-\d{2}$/.test(str(b.until, 10)) ? str(b.until, 10) : "", plus = Math.max(0, Math.min(3650, Math.floor(num(b.addDays)) || 0));
    const pick = (cur) => b.lifetime ? null : until || (plus ? addDays(cur && cur > today() ? cur : today(), plus) : undefined);
    if (b.kind === "ebook") {
      const e = db.ebooks.find((x) => x.id === b.id), ph = phoneOf(b.phone);
      if (!e || !(e.buyers || []).includes(ph)) return send(res, 404, { error: "ক্রেতা পাওয়া যায়নি" });
      e.buyerUntil = { ...(e.buyerUntil || {}) };
      if (b.reset) delete e.buyerUntil[ph]; else { const v = pick(ebookBuyerEnd(e, ph)); if (v === undefined) return send(res, 400, { error: "কত দিন বা কোন তারিখ পর্যন্ত — বলে দিন" }); e.buyerUntil[ph] = v === null ? "life" : v; }
      saveDb(); return send(res, 200, { ok: true });
    }
    const e = db.enrollments.find((x) => x.id === b.id);
    if (!e) return send(res, 404, { error: "ভর্তি পাওয়া যায়নি" });
    if (b.reset) { delete e.accessUntil; delete e.accessLifetime; }
    else { const v = pick(accessEnd(e)); if (v === undefined) return send(res, 400, { error: "কত দিন বা কোন তারিখ পর্যন্ত — বলে দিন" }); if (v === null) { e.accessLifetime = true; delete e.accessUntil; } else { e.accessUntil = v; delete e.accessLifetime; } }
    e.updatedAt = new Date().toISOString(); saveDb();
    return send(res, 200, { ok: true, access: accessInfo(e) });
  }
  // ই-বুকের PDF তোলা / মোছা / দেখা
  const aem = p.match(/^\/api\/admin\/ebooks\/([\w-]+)\/pdf$/);
  if (aem) {
    const e = db.ebooks.find((x) => x.id === aem[1]);
    if (!e) return send(res, 404, { error: "ই-বুক পাওয়া যায়নি" });
    if (m === "GET") { if (!e.pdf || !fs.existsSync(ebookPdf(e))) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" }); return streamEbookPdf(res, e); }
    if (m === "DELETE") { dropFile(ebookPdf(e)); delete e.pdf; saveDb(); return send(res, 200, { ok: true, item: e }); }
    if (m === "POST") {
      if (!/pdf/i.test(String(req.headers["content-type"] || ""))) return send(res, 400, { error: "শুধু PDF ফাইল দিন" });
      let size; try { size = await saveUpload(req, ebookPdf(e), 80 * 1024 * 1024); } catch (er) { return send(res, 413, { error: er.message === "too large" ? "PDF অনেক বড় — ৮০ MB-এর মধ্যে দিন" : "PDF জমা হয়নি" }); }
      e.pdf = { name: str(url.searchParams.get("name"), 200) || "ebook.pdf", size, v: Date.now() }; saveDb();
      return send(res, 200, { ok: true, item: e });
    }
  }
  // প্রশ্নোত্তর বক্স: উত্তর লেখা / ফাইল জোড়া / মোছা
  const aqm = p.match(/^\/api\/admin\/qna\/([\w-]+)(?:\/(q-image|q-audio|a-image|a-audio|a-video))?$/);
  if (aqm) {
    const q = db.qna.find((x) => x.id === aqm[1]), kind = aqm[2];
    if (!q) return send(res, 404, { error: "প্রশ্নটা পাওয়া যায়নি" });
    const hasAns = () => !!(q.answer || q.yt || ["a-image", "a-audio", "a-video"].some((k) => q.files && q.files[k]));
    const mark = () => { if (hasAns()) { if (q.status !== "answered") q.answeredAt = new Date().toISOString(); q.status = "answered"; } else { q.status = "new"; delete q.answeredAt; } };
    if (kind && m === "GET") return qnaSendFile(req, res, q, kind);
    if (kind && m === "POST") {
      if (!kind.startsWith("a-")) return send(res, 400, { error: "শুধু উত্তরের ফাইল জোড়া যায়" });
      try { await qnaSaveFile(req, q, kind); } catch (e) { return send(res, e.code || 500, { error: e.message }); }
      mark(); saveDb(); return send(res, 200, { ok: true, item: q });
    }
    if (kind && m === "DELETE") { dropFile(qnaFile(q, kind)); if (q.files) delete q.files[kind]; mark(); saveDb(); return send(res, 200, { ok: true, item: q }); }
    if (!kind && m === "POST") {
      const b = await readBody(req, 50000);
      q.answer = str(b.answer, 6000); q.yt = ytId(b.yt); q.public = b.public !== false; q.answeredBy = str(b.answeredBy, 80);
      if (typeof b.text === "string") q.text = str(b.text, 3000); // বানান ঠিক করে প্রশ্ন সাজিয়ে দেওয়া যায়
      mark(); saveDb(); return send(res, 200, { ok: true, item: q });
    }
    if (!kind && m === "DELETE") { Object.keys(q.files || {}).forEach((k) => dropFile(qnaFile(q, k))); db.qna = db.qna.filter((x) => x !== q); saveDb(); return send(res, 200, { ok: true }); }
  }

  if(p==='/api/admin/monitor/client-error'&&m==='POST'){const b=await readBody(req,2000);const kind=b.kind==='promise'?'promise':'runtime',module=str(b.module,30).replace(/[^a-z]/gi,'')||'dashboard';const last=monitorStore.items['event:client:'+kind+':'+module];if(!last||Date.now()-Date.parse(last.lastSeen)>60000)recordSystemIssue('client:'+kind+':'+module,'system','অ্যাডমিন প্যানেলে একটি ত্রুটি হয়েছে','পাতা রিফ্রেশ করে দেখুন। কাজ সেভ হয়েছে কি না আগে যাচাই করুন।','#'+module);return send(res,200,{ok:true});}
  if(p==='/api/admin/monitor'&&m==='GET')return send(res,200,monitoringSnapshot());
  if(p==='/api/admin/monitor'&&m==='POST'){
    const b=await readBody(req,5000),id=str(b.id,140),item=Object.hasOwn(monitorStore.items,id)?monitorStore.items[id]:null;
    if(b.action==='readAll'){for(const x of Object.values(monitorStore.items))if(x.status==='open')x.readAt=new Date().toISOString();persistMonitor();return send(res,200,{ok:true});}
    if(!item)return send(res,404,{error:'নোটিফিকেশন পাওয়া যায়নি'});
    if(b.action==='read')item.readAt=new Date().toISOString();
    else if(b.action==='resolve'&&item.manual){item.status='resolved';item.resolvedAt=new Date().toISOString();monitorEvent(item,'manually-resolved');}
    else return send(res,400,{error:'এই সমস্যার অবস্থা স্বয়ংক্রিয়ভাবে যাচাই করা হয়। সংশ্লিষ্ট কাজটি সম্পন্ন করুন।'});
    persistMonitor();return send(res,200,{ok:true});
  }
  if (p === "/api/admin/db" && m === "GET") {
    const all = { present: presentIndex() };
    const students = [...db.students].sort((a,b) => String(a.admissionDate || "9999").localeCompare(String(b.admissionDate || "9999")) || String(a.id).localeCompare(String(b.id))).map((s) => ({ ...s, fees: feeSummary(s, all) }));
    return send(res, 200, { ...db, batches: [...db.batches].sort(compareBatchSchedule), students, bookMeta: { geo: BD_GEO, ship: bookShip(), methods: BOOK_METHODS, status: BOOK_STATUS } });
  }
  // সেটআপ পাতা থেকে PIN / ইমেইল / পাসওয়ার্ড বদলানো — বর্তমান পাসওয়ার্ড লাগবে; ফাঁকা ঘর আগের মতো থাকে
  const modm = p.match(/^\/api\/admin\/moderators(?:\/([\w-]+)(?:\/(pin))?)?$/);
  if (modm) return moderatorsAdmin(req, res, modm[1], modm[2]);
  if (p === "/api/admin/creds" && m === "GET") return send(res, 200, { email: auth ? auth.email || "" : "" });
  if (p === "/api/admin/password" && m === "POST") {
    const b = await readBody(req);
    if (!checkPassword(str(b.current, 200))) return send(res, 400, { error: "বর্তমান পাসওয়ার্ড ভুল" });
    const pin = enDigits(str(b.pin, 10)), email = normEmail(b.email), password = str(b.next, 200);
    if (pin && !validPin(pin)) return send(res, 400, { error: "নতুন PIN ঠিক ৬ সংখ্যার হতে হবে" });
    if (email && !validEmail(email)) return send(res, 400, { error: "সঠিক ইমেইল দিন" });
    if (password && password.length < 8) return send(res, 400, { error: "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষর" });
    if (!pin && !password && (!email || email === auth.email)) return send(res, 400, { error: "কিছুই বদলানো হয়নি" });
    setCreds({ pin, email, password });
    newLogin(res, "admin"); // যিনি বদলালেন তিনি লগইন থাকবেন
    return send(res, 200, { ok: true });
  }
  // পেমেন্ট গেটওয়ে (SSLCommerz) — পাসওয়ার্ড কখনো ফেরত পাঠানো হয় না, শুধু "দেওয়া আছে কিনা"
  // SMS সার্ভিস (BulkSMSBD) — API key, Sender ID, চালু / বন্ধ; পরীক্ষার SMS; ব্যালেন্স
  if (p === "/api/admin/auto-sms-rule" && m === "POST") {
    const b=await readBody(req,30000), key=b.key, r=b.rule, def=AUTO_SMS_DEFS[key];
    const plain=x=>x && typeof x === "object" && !Array.isArray(x);
    if (!AUTO_SMS_KEYS.includes(key) || !plain(r) || typeof b.enabled !== "boolean" || typeof r.template !== "string" || !r.template.trim() || r.template.length>2000 || !["original","student","guardian","both"].includes(r.to) || (!def.scoped && r.to !== "student")) return send(res,400,{error:"বার্তা, প্রাপক ও চালু/বন্ধ অবস্থা সঠিকভাবে দিন"});
    const allowedTags=new Set([...def.tags,...(def.hiddenTags||[])]); // পুরনো সেভ করা বার্তার লুকানো ট্যাগও চলবে
    if ([...r.template.matchAll(/\{([^{}]+)\}/g)].some(m=>!allowedTags.has(m[1]))) return send(res,400,{error:"এই SMS-এর অনুমোদিত তথ্যের ট্যাগ ব্যবহার করুন"});
    if (["admission","onlineLogin"].includes(key) && !r.template.includes("{PIN}")) return send(res,400,{error:"লগইনের বার্তায় {PIN} রাখুন"});
    if (key === "admission" && !r.template.includes("{আইডি}")) return send(res,400,{error:"ভর্তির বার্তায় {আইডি} রাখুন"});
    if (key === "payment" && !r.template.includes("{লিংক}")) return send(res,400,{error:"রসিদের বার্তায় {লিংক} রাখুন"});
    const scope=r.scope || {sessions:{},batches:{}};
    if (!plain(scope.sessions) || !plain(scope.batches) || [scope.sessions,scope.batches].some(map=>Object.entries(map).some(([k,v])=>k.length>100 || ["__proto__","prototype","constructor"].includes(k) || typeof v!=="boolean"))) return send(res,400,{error:"সেশন ও ব্যাচের অবস্থা সঠিক নয়"});
    if (def.from!==undefined && (!Number.isInteger(r.from) || !Number.isInteger(r.until) || r.from<0 || r.until>24 || r.from>=r.until)) return send(res,400,{error:"শুরুর ঘণ্টা ০–২৩, শেষের ঘণ্টা ১–২৪ এবং শেষ শুরুর পরে হতে হবে"});
    if (key === "dues" && (!Number.isInteger(r.day) || r.day<1 || r.day>28)) return send(res,400,{error:"মাসের দিন ১–২৮ এর মধ্যে দিন"});
    const previous=smsCfg, rule={template:r.template.trim(),to:r.to,scope,...(def.from!==undefined?{from:r.from,until:r.until}:{}),...(key === "dues"?{day:r.day}:{})};
    smsCfg={...smsCfg,automation:{...smsCfg.automation,[key]:b.enabled,rules:{...smsCfg.automation?.rules,[key]:rule}}};
    try{writeJsonAtomic(SMS_FILE,smsCfg);}catch(error){smsCfg=previous;throw error;}
    return send(res,200,{ok:true});
  }
  if (p === "/api/admin/auto-sms" && ["GET","POST"].includes(m)) {
    if (m === "POST") {
      const body = await readBody(req,30000), allowed = ["enabled",...AUTO_SMS_KEYS];
      if (!body || allowed.some(key=>typeof body[key] !== "boolean") || Object.keys(body).some(key=>!allowed.includes(key) && key !== "absenceScope")) return send(res,400,{error:"সব SMS অপশনের চালু বা বন্ধ অবস্থা দিন"});
      const scope = body.absenceScope ?? smsCfg.automation?.absenceScope ?? {sessions:{},batches:{}};
      const plain = value => value && typeof value === "object" && !Array.isArray(value);
      if (!plain(scope) || !plain(scope.sessions) || !plain(scope.batches) || Object.keys(scope).some(k=>!["sessions","batches"].includes(k)) || [scope.sessions,scope.batches].some(map=>Object.entries(map).some(([key,value])=>key.length>100 || ["__proto__","constructor","prototype"].includes(key) || typeof value !== "boolean"))) return send(res,400,{error:"সেশন ও ব্যাচের সঠিক চালু/বন্ধ অবস্থা দিন"});
      const previous = smsCfg;
      smsCfg = {...smsCfg,automation:{...smsCfg.automation,...Object.fromEntries(allowed.map(key=>[key,body[key]])),absenceScope:scope}};
      try { writeJsonAtomic(SMS_FILE,smsCfg); } catch(error) { smsCfg=previous; throw error; }
    }
    return send(res,200,{config:autoSmsConfig(),serviceLive:smsOn(),definitions:AUTO_SMS_DEFS,history:db.smsLog.filter(log=>Object.values(AUTO_SMS_DEFS).some(d=>d.filter===log.filter)).slice(-200).map(({date,at,filter,phone,ok,status,text})=>({date,at,filter,phone,ok,status,text}))});
  }
  if (p === "/api/admin/sms-config") {
    if (m === "POST") {
      const b = await readBody(req, 5000);
      smsCfg = { ...smsCfg, apiKey: b.apiKey ? str(b.apiKey, 200) : smsCfg.apiKey, senderId: b.senderId !== undefined ? str(b.senderId, 40) : smsCfg.senderId, enabled: b.enabled !== undefined ? !!b.enabled : smsCfg.enabled, rate: b.rate !== undefined ? Math.min(100, Math.max(0, Math.round(num(b.rate) * 1000) / 1000)) : smsCfg.rate };
      writeJsonAtomic(SMS_FILE, smsCfg);
    }
    return send(res, 200, { senderId: smsCfg.senderId, hasKey: !!smsCfg.apiKey, enabled: smsCfg.enabled, live: smsOn(), rate: Number(smsCfg.rate) || 0, balance: monitorStore.balance || null, failed: smsRetryRows(false).filter((r) => r.date >= ymd(new Date(Date.now() - 6 * 864e5))).length });
  }
  if (p === "/api/admin/sms-test" && m === "POST") {
    const b = await readBody(req, 2000), phone = phoneOf(b.phone);
    if (!/^01\d{9}$/.test(phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন" });
    try { await sendSms(phone, `Test SMS from ${smsBrand()} - SMS service is working.`); saveDb(); return send(res, 200, { ok: true }); }
    catch (e) { saveDb(); return send(res, 400, { error: e.message }); }
  }
  if (p === "/api/admin/sms-balance" && m === "GET") {
    if (!smsCfg.apiKey) return send(res, 400, { error: "আগে API key দিন" });
    try {
      const r = await fetch(`${SMS_BASE}/getBalanceApi?api_key=${encodeURIComponent(smsCfg.apiKey)}`, { signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({}));
      if (j.balance === undefined) return send(res, 400, { error: SMS_CODES[Number(j.response_code)] || j.error_message || "ব্যালেন্স জানা যায়নি" });
      if(Number.isFinite(Number(j.balance))){monitorStore.balance={value:Number(j.balance),at:new Date().toISOString()};try{persistMonitor();}catch{}}
      return send(res, 200, { balance: j.balance, at: new Date().toISOString(), rate: Number(smsCfg.rate) || 0 });
    } catch { return send(res, 502, { error: "BulkSMSBD-তে পৌঁছানো যায়নি" }); }
  }
  if (p === "/api/admin/payment-config") {
    if (m === "POST") {
      const b = await readBody(req, 5000);
      payCfg = { sslStoreId: str(b.sslStoreId, 80), sslStorePass: b.sslStorePass ? str(b.sslStorePass, 120) : payCfg.sslStorePass, sslSandbox: b.sslSandbox !== false, sslEnabled: !!b.sslEnabled };
      writeJsonAtomic(PAY_FILE, payCfg);
    }
    return send(res, 200, { sslStoreId: payCfg.sslStoreId, hasPass: !!payCfg.sslStorePass, sslSandbox: payCfg.sslSandbox, sslEnabled: payCfg.sslEnabled, live: gatewayOn() });
  }
  const mlm = p.match(/^\/api\/admin\/courses\/([\w-]+)\/lessons$/);
  if (mlm && m === "POST") {
    const c = db.courses.find((x) => x.id === mlm[1]);
    if (!c) return send(res, 404, { error: "মডিউল পাওয়া যায়নি" });
    const b = await readBody(req, 500000);
    const prev = new Map((c.lessons || []).map((l) => [l.id, l]));
    const lessons = (Array.isArray(b.lessons) ? b.lessons : []).slice(0, 500).map((l) => ({
      id: str(l && l.id, 40) || uid("les"), title: str(l && l.title, 200), source: l && l.source === "file" ? "file" : "youtube", yt: youtubeId((l && l.ytUrl) || "") || str(l && l.yt, 11),
      chapter: str(l && l.chapter, 10), // অধ্যায়ভিত্তিক মডিউলে কোন অধ্যায়ের ক্লাস (ফাঁকা = সবাই দেখে)
    })).filter((l) => l.title);
    lessons.forEach((l) => { const o = prev.get(l.id); if (o && o.file) l.file = o.file; });
    for (const o of c.lessons || []) if (!lessons.some((l) => l.id === o.id)) dropFile(videoPath(modLessonKey(c, o), o.file));
    c.lessons = lessons;
    saveDb();
    return send(res, 200, { ok: true, lessons });
  }
  // অনলাইন আবেদনের পেমেন্টের অবস্থা হাতে বদলানো (TrxID মিলিয়ে নিশ্চিত / বাতিল)
  const opm = p.match(/^\/api\/admin\/online-apps\/([\w-]+)\/pay$/);
  if (opm && m === "POST") {
    const a = db.onlineApps.find((x) => x.id === opm[1]);
    if (!a) return send(res, 404, { error: "আবেদন পাওয়া যায়নি" });
    const b = await readBody(req, 5000), st = str(b.status, 20);
    if (!["unpaid", "verifying", "paid", "rejected"].includes(st)) return send(res, 400, { error: "পেমেন্টের অবস্থা ঠিক নেই" });
    if (st === "unpaid") delete a.pay;
    else a.pay = { method: "bank", amount: a.fee, ...(a.pay || {}), status: st, ...(st === "paid" ? { paidAt: (a.pay && a.pay.paidAt) || new Date().toISOString() } : {}) };
    saveDb();
    return send(res, 200, { ok: true, item: a });
  }
  if (p === "/api/admin/settings" && m === "POST") {
    const b = await readBody(req);
    for (const k of SETTINGS_KEYS) if (k in b) db.settings[k] = str(b[k], 1000);
    saveDb();
    return send(res, 200, { ok: true, settings: db.settings });
  }
  // ব্যাচ ভিত্তিক পেমেন্ট: একসাথে অনেকজনের পেমেন্ট — সব ঠিক থাকলে তবেই সেভ (একটাও ভুল থাকলে কিছুই না)
  if (p === "/api/admin/payments/batch" && m === "POST") {
    const b = await readBody(req);
    const rows = (Array.isArray(b.items) ? b.items : []).slice(0, 300).map(CLEAN.payments);
    if (!rows.length) return send(res, 400, { error: "কাউকে বেছে নেওয়া হয়নি" });
    for (const r of rows) {
      const s = db.students.find((x) => x.id === r.studentId);
      if (!s) return send(res, 400, { error: `শিক্ষার্থী পাওয়া যায়নি: ${r.studentId}` });
      if (r.amount <= 0) return send(res, 400, { error: `${s.name} — টাকার পরিমাণ দিন` });
      if (r.enrollmentId && !db.enrollments.some((e) => e.id === r.enrollmentId && e.studentId === s.id)) return send(res, 400, { error: `${s.name} — মডিউল মেলেনি` });
    }
    const now = new Date().toISOString();
    const items = rows.map((r) => {
      const item = { id: uid("pay"), ...r, createdAt: now, receiptNo: nextReceiptNo(), receiptToken: receiptToken() };
      db.payments.push(item);
      return item;
    });
    saveDb();
    inBackground(notifyPaymentReceipts(items), "পেমেন্টের SMS");
    return send(res, 200, { ok: true, items });
  }
  // বকেয়া ফি-র জন্য অভিভাবককে কল — প্রতিজন শিক্ষার্থীর সর্বশেষ কলের অবস্থা, কারণ, নোট, ফোন করার / টাকা দেওয়ার তারিখ আর কলের ইতিহাস
  if (p === "/api/admin/due-call" && m === "POST") {
    const b = await readBody(req), sid = str(b.studentId, 40), status = str(b.status, 12);
    if (!db.students.some((s) => s.id === sid)) return send(res, 400, { error: "শিক্ষার্থী দিন" });
    if (!["talked", "nocall", "noanswer", "later", "promised"].includes(status)) { delete db.dueCalls[sid]; saveDb(); return send(res, 200, { ok: true, removed: true }); }
    const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : ""), prev = db.dueCalls[sid], at = new Date().toISOString(), note = str(b.note, 300);
    const item = { status, reason: str(b.reason, 60), note, followUp: status === "later" ? day(b.followUp) : "", promiseDate: status === "promised" ? day(b.promiseDate) : "", at,
      log: (!prev || prev.status !== status ? [...((prev && prev.log) || []), { at, status, note }] : (prev.log || [])).slice(-20) };
    db.dueCalls[sid] = item;
    saveDb();
    return send(res, 200, { ok: true, item });
  }
  // বকেয়া SMS তালিকা (ফি পাতা): একজনের বকেয়া SMS হাতে পাঠানো। বার্তার ছাঁচে {নাম} {আইডি} {বকেয়া} {ব্যাচ} সার্ভারেই বসে।
  // to = guardian (অভিভাবক) | student (শিক্ষার্থী) | both; dry = শুধু দেখানো (নম্বর, বার্তা, আজ আগে গেছে কি না), পাঠানো নয়।
  if (p === "/api/admin/due-sms" && m === "POST") {
    const b = await readBody(req), sid = str(b.studentId, 40), ROLES = ["guardian", "father", "mother", "student"];
    let who = Array.isArray(b.who) ? [...new Set(b.who.filter((x) => ROLES.includes(x)))] : []; // কাকে কাকে: অভিভাবক / বাবা / মা / শিক্ষার্থী — একাধিক টিক দেওয়া যায়
    if (!who.length) who = b.to === "both" ? ["guardian", "student"] : ROLES.includes(b.to) ? [b.to] : ["guardian"]; // পুরোনো ধরন: একটাই
    const s = db.students.find((x) => x.id === sid);
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const bal = feeSummary(s).balance;
    if (!(bal > 0)) return send(res, 400, { error: "এই শিক্ষার্থীর কোনো বকেয়া নেই" });
    const ok = (n) => /^01\d{9}$/.test(n), guardian = [s.guardianPhone, s.fatherPhone, s.motherPhone].map(phoneOf).find(ok) || "", own = ok(phoneOf(s.phone)) ? phoneOf(s.phone) : "", dad = ok(phoneOf(s.fatherPhone)) ? phoneOf(s.fatherPhone) : "", mom = ok(phoneOf(s.motherPhone)) ? phoneOf(s.motherPhone) : "";
    const phones = [...new Set(who.map((k) => ({ student: own, father: dad, mother: mom, guardian })[k]).filter(Boolean))];
    if (!phones.length) return send(res, 400, { error: "মোবাইল নম্বর নেই" });
    const tpl = str(b.template, 500) || "সম্মানিত অভিভাবক, {নাম}-এর বেতন বাবদ মোট {বকেয়া} টাকা বকেয়া রয়েছে। অনুগ্রহ করে পরিশোধ করবেন। — Shahin Sir";
    const batch = (db.batches.find((x) => x.id === s.batchId) || {}).name || "";
    const text = tpl.replaceAll("{নাম}", s.name).replaceAll("{আইডি}", s.id).replaceAll("{বকেয়া}", Math.round(bal).toLocaleString("bn-BD")).replaceAll("{ব্যাচ}", batch);
    const already = db.smsLog.some((l) => l.ok && l.date === today() && l.filter === "DueManual" && String(l.text || "").includes(`— ${s.id}`));
    if (b.dry) return send(res, 200, { ok: true, live: smsOn(), phones, text, already });
    if (!smsOn()) return send(res, 400, { error: "SMS সার্ভিস চালু নেই — সেটআপ → সেটিংস থেকে চালু করুন" });
    if (already && !b.force) return send(res, 409, { error: "আজ আগেই বকেয়ার SMS পাঠানো হয়েছে", already: true });
    let sent = 0, err = "";
    for (const phone of phones) {
      try { await sendSms(phone, text, `বকেয়া SMS — ${s.id}, ${today()}`, "DueManual"); sent++; }
      catch (er) { err = er.message; }
    }
    saveDb();
    return sent ? send(res, 200, { ok: true, sent, of: phones.length, error: err }) : send(res, 502, { error: err || "SMS পাঠানো যায়নি" });
  }
  // কল তালিকা থেকে অভিভাবককে সরাসরি SMS (BulkSMSBD দিয়ে): kind = absence (অনুপস্থিতি) বা due (বকেয়া)।
  // বার্তা সার্ভারেই তৈরি হয় (ক্লায়েন্টের লেখা বার্তা পাঠানো হয় না); dry = শুধু দেখানো (নম্বর, বার্তা, আজ আগে গেছে কি না), পাঠানো নয়।
  if (p === "/api/admin/call-sms" && m === "POST") {
    const b = await readBody(req), kind = b.kind === "due" ? "due" : "absence", sid = str(b.studentId, 40);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today();
    const s = db.students.find((x) => x.id === sid);
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const nums = [s.guardianPhone, s.fatherPhone, s.motherPhone, s.phone].map(phoneOf).filter((n) => /^01\d{9}$/.test(n)), want = phoneOf(b.phone), phone = nums.includes(want) ? want : nums[0]; // বাছা নম্বর অবশ্যই এই শিক্ষার্থীরই হতে হবে
    if (!phone) return send(res, 400, { error: "অভিভাবকের মোবাইল নম্বর নেই" });
    let text, tag, logText;
    if (kind === "due") {
      const bal = feeSummary(s).balance;
      if (!(bal > 0)) return send(res, 400, { error: "এই শিক্ষার্থীর কোনো বকেয়া নেই" });
      text = `সম্মানিত অভিভাবক, ${s.name}-এর ফি বাবদ ${Math.round(bal).toLocaleString("bn-BD")} টাকা বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন। — Shahin Sir`;
      tag = "CallDue"; logText = `বকেয়া কল তালিকা — ${s.id}, ${day}`;
    } else {
      if (!absentStudent(day, sid)) return send(res, 400, { error: "এই তারিখে শিক্ষার্থী অনুপস্থিত নেই" });
      const dateBn = new Date(day + "T00:00").toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
      text = `সম্মানিত অভিভাবক, ${s.name} ${dateBn} ক্লাসে অনুপস্থিত ছিল। অনুগ্রহ করে কারণটা জানাবেন। — Shahin Sir`;
      tag = "CallAbsent"; logText = `অনুপস্থিতি কল তালিকা — ${s.id}, ${day}`;
    }
    // আজ এই শিক্ষার্থীর অভিভাবককে একই ধরনের SMS (সন্ধ্যার অটো অনুপস্থিতি SMS-সহ) আগে গেছে কি না — দুবার টাকা কাটা ঠেকাতে
    const already = db.smsLog.some((l) => l.ok && l.date === today() && String(l.text || "").includes(`— ${s.id}`) && (l.filter === tag || (kind === "absence" && l.filter === "Absent")));
    if (b.dry) return send(res, 200, { ok: true, live: smsOn(), phone, text, already });
    if (!smsOn()) return send(res, 400, { error: "SMS সার্ভিস চালু নেই — সেটআপ → সেটিংস থেকে চালু করুন" });
    if (already && !b.force) return send(res, 409, { error: "আজ এই শিক্ষার্থীর অভিভাবককে আগেই SMS পাঠানো হয়েছে", already: true });
    try { await sendSms(phone, text, logText, tag); }
    catch (er) { saveDb(); return send(res, 502, { error: er.message }); }
    saveDb();
    return send(res, 200, { ok: true, phone });
  }
  // অনুপস্থিত শিক্ষার্থীর অভিভাবককে কল — কলের অবস্থা (কথা হয়েছে / ধরেনি / পরে ফোন), কারণ আর নোট জমা রাখা
  if (p === "/api/admin/absence-call" && m === "POST") {
    const b = await readBody(req);
    const date = str(b.date, 10), sid = str(b.studentId, 40), status = str(b.status, 12);
    const student = db.students.find((s) => s.id === sid);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !student) return send(res, 400, { error: "তারিখ ও শিক্ষার্থী দিন" });
    const key = `${date}|${sid}`;
    if (!["talked", "nocall", "noanswer", "later"].includes(status)) { delete db.absenceCalls[key]; saveDb(); return send(res, 200, { ok: true, removed: true }); }
    const followUp = /^\d{4}-\d{2}-\d{2}$/.test(b.followUp || "") ? b.followUp : "";
    const item = { status, reason: str(b.reason, 60), note: str(b.note, 300), followUp: status === "later" ? followUp : "", at: new Date().toISOString() };
    const previous = db.absenceCalls[key];
    const stoppedByCall = (student.pauses || []).find((pause) => !pause.to && !pause.startPending &&
      (pause.absenceCallKey === key || (!pause.absenceCallKey && pause.reason === "আর পড়বে না" && previous?.at === student.updatedAt)));
    if (b.correctStopStudying === true && student.status === "inactive" && previous?.reason === "আর পড়বে না" &&
        item.reason !== previous.reason && stoppedByCall) {
      student.pauses = student.pauses.filter((pause) => pause !== stoppedByCall);
      student.status = "active";
      student.updatedAt = item.at;
    }
    if (b.stopStudying === true && item.reason === "আর পড়বে না" && status === "talked" && student.status !== "inactive") {
      student.pauses ||= [];
      const pendingPause = student.pauses.find((pause) => !pause.to);
      if (pendingPause) {
        pendingPause.from = today();
        pendingPause.reason = item.reason;
        pendingPause.absenceCallKey = key;
        delete pendingPause.startPending;
      } else {
        student.pauses.push({ from: today(), to: "", reason: item.reason, absenceCallKey: key });
      }
      student.status = "inactive";
      student.updatedAt = item.at;
    }
    db.absenceCalls[key] = item;
    const cutoff = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10); // ১২০ দিনের পুরোনো কলের হিসাব সরিয়ে ফেলা
    for (const k of Object.keys(db.absenceCalls)) if (k.split("|")[0] < cutoff) delete db.absenceCalls[k];
    saveDb();
    return send(res, 200, { ok: true, item, studentStatus: student.status, pauses: student.pauses });
  }
  if (p === "/api/admin/attendance-batch-move" && m === "POST") {
    const b = await readBody(req);
    const student = db.students.find(s => s.id === str(b.studentId, 40));
    const target = db.batches.find(x => x.id === str(b.batchId, 60));
    const date = str(b.date, 10);
    if (!student || !target || target.active === false || target.session !== student.session || !importValidDate(date)) return send(res, 400, { error:"শিক্ষার্থী, তারিখ ও একই সেশনের সক্রিয় ব্যাচ বেছে নিন" });
    if (student.batchId !== b.fromBatchId) return send(res, 409, { error:"ব্যাচ ইতিমধ্যে বদলেছে। তালিকা আবার খুলুন" });
    const original = JSON.stringify(db);
    try {
      const oldBatch = student.batchId, oldKey = `${date}|${oldBatch}`, newKey = `${date}|${target.id}`;
      const status = ["P","A","L"].includes(b.status) ? b.status : db.attendance[oldKey]?.[student.id];
      if (status) {
        for (const [key, marks] of Object.entries(db.attendance)) if (key.startsWith(date + "|")) delete marks[student.id];
        (db.attendance[newKey] ||= {})[student.id] = status;
      }
      for (const [kind, field] of [["homework","hw"],["lesson","lesson"]]) {
        const old = db.homework.find(h => h.kind === kind && h.dueDate === date && h.session === student.session && (!h.batchIds?.length || h.batchIds.includes(oldBatch)) && !(h.disabledBatches || []).includes(oldBatch));
        const enabled = b.workEnabled?.[field] ?? !!old;
        if (!enabled || !status) continue;
        const check = status === "P" ? (b.ticks?.[field] ?? (old?.checks?.[student.id] === "done")) ? "done" : "not" : "absent";
        let rec = db.homework.find(h => h.kind === kind && h.dueDate === date && h.session === student.session && (!h.batchIds?.length || h.batchIds.includes(target.id)));
        if (!rec) { rec = {id:uid("hom"),kind,title:old?.title || (kind === "homework" ? "দৈনিক বাড়ির কাজ" : "দৈনিক পড়া"),details:old?.details || "",session:student.session,batchIds:[target.id],dueDate:date,givenDate:old?.givenDate || date,auto:true,checks:{},createdAt:new Date().toISOString()}; db.homework.push(rec); }
        (rec.checks ||= {})[student.id] = check;
      }
      const activated = status === "P" && resumeForAttendance(student, date);
      student.batchId = target.id; student.updatedAt = new Date().toISOString();
      saveDb(); return send(res, 200, {ok:true, activated});
    } catch(error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE,db); throw error; }
  }
  if (p === "/api/admin/attendance" && m === "POST") {
    const b = await readBody(req);
    const date = str(b.date, 10), batchId = str(b.batchId, 60);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !db.batches.some((x) => x.id === batchId)) return send(res, 400, { error: "তারিখ ও ব্যাচ দিন" });
    const marks = {};
    for (const [sid, st] of Object.entries(b.marks || {})) if (["P", "A", "L"].includes(st)) marks[str(sid, 40)] = st;
    const key = `${date}|${batchId}`;
    if (Object.keys(marks).length) db.attendance[key] = marks; else delete db.attendance[key];
    // হাজিরার সাথে দৈনিক বাড়ির কাজ / পড়ার টিক — "বাড়ির কাজ / পড়া" প্যানেলের রেকর্ডেই জমা হয়:
    // ওই দিনে (dueDate) ওই ব্যাচের কাজ থাকলে সেটাতে, না থাকলে টিক দিলে নিজে থেকে "দৈনিক …" তৈরি হয়।
    // উপস্থিত → করেছে / করেনি · অনুপস্থিত বা ছুটি → absent (হিসাবে ধরা হয় না)
    if (b.ticks && typeof b.ticks === "object") {
      const bt = db.batches.find((x) => x.id === batchId), studs = db.students.filter((s) => s.batchId === batchId);
      const tick = (sid, k) => !!(b.ticks[sid] && b.ticks[sid][k]);
      for (const [kind, k, title] of [["homework", "hw", "দৈনিক বাড়ির কাজ"], ["lesson", "lesson", "দৈনিক পড়া"]]) {
        const any = studs.some((s) => marks[s.id] === "P" && tick(s.id, k));
        let rec = db.homework.find((h) => h.kind === kind && h.session === bt.session && h.dueDate === date && (!(h.batchIds || []).length || h.batchIds.includes(batchId)));
        const enabled = b.workEnabled && typeof b.workEnabled === "object" ? b.workEnabled[k] === true : any;
        if (rec && b.workEnabled?.[k] === false) {
          rec.disabledBatches = [...new Set([...(rec.disabledBatches || []), batchId])];
          for (const student of studs) if (rec.checks) delete rec.checks[student.id];
          continue;
        }
        if (rec && enabled) rec.disabledBatches = (rec.disabledBatches || []).filter(id => id !== batchId);
        if (!rec && !enabled) continue;
        if (rec && rec.auto && !any && !enabled) { db.homework = db.homework.filter((h) => h !== rec); continue; } // সব টিক তুলে দিলে নিজে তৈরি রেকর্ডটা মুছে যায়
        if (!rec) {
          rec = { id: uid("hom"), kind, title, details: "", subject: "", chapter: "", session: bt.session, batchIds: [batchId], givenDate: date, dueDate: date, auto: true, checks: {}, createdAt: new Date().toISOString() };
          db.homework.push(rec);
        }
        rec.checks ||= {};
        for (const s of studs) {
          const st = marks[s.id];
          if (st === "P") rec.checks[s.id] = tick(s.id, k) ? "done" : "not";
          else if (st) rec.checks[s.id] = "absent";
          else delete rec.checks[s.id];
        }
        rec.checkedAt = new Date().toISOString();
      }
    }
    saveDb();
    return send(res, 200, { ok: true });
  }
  // একজন শিক্ষার্থীর আজকের হাজিরা (ভর্তির পর) — ব্যাচের বাকিদের হাজিরা যেমন আছে তেমনই থাকে
  if (p === "/api/admin/attendance-one" && m === "POST") {
    const b = await readBody(req);
    const s = db.students.find((x) => x.id === str(b.studentId, 40));
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const date = b.date === undefined ? today() : str(b.date, 40);
    const parsedDate = new Date(date + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      return send(res, 400, { error: "হাজিরার সঠিক তারিখ দিন" });
    }
    const st = ["P", "A", "L"].includes(b.status) ? b.status : "";
    const cl = (db.closures || []).find((c) => (c.batchIds || []).includes(s.batchId) && c.from <= date && (c.to || c.from) >= date);
    if (cl && st) return send(res, 400, { error: `বাছা তারিখে এই ব্যাচ বন্ধ${cl.reason ? " (" + cl.reason + ")" : ""} — হাজিরা লেখা যাবে না` });
    const activated = st === "P" && resumeForAttendance(s, date);
    const key = `${date}|${s.batchId}`;
    const marks = { ...(db.attendance[key] || {}) };
    if (st) marks[s.id] = st; else delete marks[s.id];
    if (Object.keys(marks).length) db.attendance[key] = marks; else delete db.attendance[key];
    const homework = [];
    const batch = db.batches.find((item) => item.id === s.batchId);
    if (batch && b.ticks && typeof b.ticks === "object") {
      for (const [kind, field, title] of [["homework", "hw", "দৈনিক বাড়ির কাজ"], ["lesson", "lesson", "দৈনিক পড়া"]]) {
        const checked = st === "P" && b.ticks[field] === true;
        let record = db.homework.find((item) => item.kind === kind && item.session === batch.session &&
          item.dueDate === date && (!item.batchIds?.length || item.batchIds.includes(batch.id)));
        if (!record && !checked) continue;
        if (!record) {
          record = { id: uid("hom"), kind, title, details: "", subject: "", chapter: "", session: batch.session,
            batchIds: [batch.id], givenDate: date, dueDate: date, auto: true, checks: {}, createdAt: new Date().toISOString() };
          db.homework.push(record);
        }
        record.checks ||= {};
        if (st === "P") record.checks[s.id] = checked ? "done" : "not";
        else if (st) record.checks[s.id] = "absent";
        else delete record.checks[s.id];
        record.checkedAt = new Date().toISOString();
        homework.push(record);
      }
    }
    saveDb();
    return send(res, 200, { ok: true, date, status: st, homework, activated });
  }
  // আইডি / মোবাইল আর PIN আবার SMS-এ
  if (p === "/api/admin/login-sms" && m === "POST") {
    const b = await readBody(req), learner = b.kind === "learner";
    const x = (learner ? db.learners : db.students).find((y) => y.id === str(b.id, 60));
    if (!x) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const r = await (learner ? smsLearnerLogin(x) : smsStudentLogin(x));
    saveDb();
    return r.ok ? send(res, 200, { ok: true, loginSms: r }) : send(res, 502, { error: r.error, loginSms: r });
  }
  if (p === "/api/admin/student-pin" && m === "POST") {
    const b = await readBody(req);
    const s = db.students.find((x) => x.id === str(b.id, 40));
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    s.pin = newPin();
    delete s.loginSms; // আগের SMS-এর PIN আর চলে না
    saveDb();
    return send(res, 200, { ok: true, pin: s.pin });
  }
  // নতুন সেশন খোলা: HSC-29 + ৭টা ব্যাচ (29-A … 29-G)
  if (p === "/api/admin/session-open" && m === "POST") {
    const b = await readBody(req);
    const name = CLEAN.sessions(b).name;
    if (!/^[A-Z]+-\d{2}$/.test(name)) return send(res, 400, { error: "সেশনের নাম এভাবে লিখুন: HSC-29" });
    if (db.sessions.some((s) => s.name === name)) return send(res, 400, { error: "এই সেশন আগেই আছে" });
    db.sessions.push({ id: name, name, note: str(b.note, 60), active: true });
    const count = Math.min(Math.max(0, num(b.batches) || 7), 15);
    const made = makeBatches(name).slice(0, Math.min(count, 7));
    for (let i = 7; i < count; i++) made.push({ id: uid("bat"), session: name, name: `${name.slice(-2)}-${String.fromCharCode(65 + i)}`, days: "", time: "", capacity: 15 });
    for (const bt of made) bt.createdAt = new Date().toISOString();
    for (const bt of made) if (!db.batches.some((x) => x.id === bt.id)) db.batches.push(bt); else db.batches.push({ ...bt, id: uid("bat") });
    saveDb();
    return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/photo-backup" && m === "GET") {
    const folders = [PHOTOS, ACHIEVERS, BANNERS, GALLERY, TEACHER_IMG, LEARN_IMG, COURSE_IMG, DAILY_IMG, EBOOK_IMG, BOOK_IMG];
    const files = folders.flatMap(dir => fs.readdirSync(dir).filter(name => /^[\w.-]+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(name)).sort().map(name => ({ name: path.basename(dir) + "/" + name, size: fs.statSync(path.join(dir, name)).size })));
    const labels = { photos: "শিক্ষার্থী ও ভর্তির ছবি", achievers: "কৃতী শিক্ষার্থী", banners: "ব্যানার", gallery: "ফটো গ্যালারি", "teacher-photos": "শিক্ষক", "learn-images": "ফ্রি ক্লাস ও অনলাইন কোর্স", "course-images": "কোর্স মডিউল", "daily-images": "প্রতিদিন শিখি", "ebook-covers": "ই-বুকের প্রচ্ছদ", "book-covers": "বই ও শিটের প্রচ্ছদ" };
    const parts = []; let group = [], size = 0;
    for (const file of files) {
      if (group.length && (size + file.size > 16 * 1024 * 1024 || file.name.split("/")[0] !== group[0].name.split("/")[0])) { parts.push(group); group = []; size = 0; }
      group.push(file); size += file.size;
    }
    if (group.length) parts.push(group);
    const version = crypto.createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 20);
    const params = new URL(req.url, "http://localhost").searchParams;
    const part = params.get("part");
    if (part === null) return send(res, 200, { count: files.length, parts: parts.map((g, i) => ({ number: i + 1, category: g[0].name.split("/")[0], label: labels[g[0].name.split("/")[0]], count: g.length, size: g.reduce((n, f) => n + f.size, 0), url: "/api/admin/photo-backup?part=" + (i + 1) + "&version=" + version })) });
    if (params.get("version") !== version) return send(res, 409, { error: "ছবির তালিকা বদলেছে। আবার ছবির ব্যাকআপ বাটনে চাপুন।" });
    if (!/^[1-9]\d*$/.test(part) || !parts[Number(part) - 1]) return send(res, 400, { error: "ব্যাকআপের অংশ পাওয়া যায়নি" });
    const zip = photoBackupZip(parts[Number(part) - 1].map(f => ({ name: f.name, data: fs.readFileSync(path.join(DATA, f.name)) })));
    res.writeHead(200, { "Content-Type": "application/zip", "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="shahins-photos-' + today() + '-part-' + part + '.zip"' });
    return res.end(zip);
  }
  const admissionFileRoute = p.match(/^\/api\/admin\/admission-files\/([\w-]+)(?:\/([\w-]+))?$/);
  if (admissionFileRoute) return admissionAttachmentAction(req, res, url, admissionFileRoute[1], admissionFileRoute[2]);
  if (p === "/api/admin/backup" && m === "GET") {
    res.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="shahins-ict-care-backup-${today()}-${Date.now()}.json"`,
    });
    monitorStore.lastExport=new Date().toISOString();try{persistMonitor();}catch{}
    return res.end(JSON.stringify(db, null, 2));
  }
  if (p === "/api/admin/restore" && m === "POST") {
    const b = await readBody(req);
    if (!b || !Array.isArray(b.students) || !b.settings) return send(res, 400, { error: "সঠিক ব্যাকআপ ফাইল নয়" });
    if ((b.meta?.version || 1) < DB_VERSION) return send(res, 400, { error: "এটা পুরনো কাঠামোর ব্যাকআপ, এই সংস্করণে ফেরানো যাবে না" });
    fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-restore-${Date.now()}.json`));
    db = b;
    for (const c of COLLECTIONS) db[c] ||= [];
    db.attendance ||= {};
    db.quizGuests ||= [];
    saveDb();
    return send(res, 200, { ok: true });
  }
  if (p === "/api/admin/security/start" && m === "POST") {
    const b=await readBody(req,2000); if(!["delete","activate"].includes(b.purpose)) return send(res,400,{error:"সঠিক কাজ বেছে নিন"});
    try { return send(res,200,await ownerStart(req,b.purpose)); } catch(e) { return send(res,e.status||503,{error:e.message}); }
  }
  if (p === "/api/admin/clear-sample" && m === "POST") {
    try { const b=await readBody(req,2000); consumeDeleteVerification(req,b.challenge); } catch(e) { return send(res,e.status||403,{error:e.message}); }
    fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-clear-${Date.now()}.json`));
    db.students.forEach((s) => ["s", "p", "o", "po"].forEach((k) => removePhoto(k, s.id)));
    db.applications.forEach((a) => removePhoto("a", a.id));
    db.docs.forEach((d) => { if (d.file) try { fs.unlinkSync(docPath(d)); } catch {} });
    db.examRoutines.forEach((r) => { try { fs.unlinkSync(examRoutineFile(r)); } catch {} }); db.examRoutines = [];
    db.students = []; db.enrollments = []; db.payments = []; db.exams = []; db.docs = []; db.homework = []; db.quizzes = []; db.quizGuests = []; db.leads = []; db.smsLog = []; db.thRegs = []; db.learners = []; db.ocEnrolls = []; db.enquiries = []; db.applications = []; db.attendance = {}; db.absenceCalls = {}; db.dueCalls = {}; db.absentSent = {}; db.monthlySent = {}; db.feeSent = {};
    saveDb();
    return send(res, 200, { ok: true });
  }

  // ছবি দেখা: /api/admin/photo/s/<studentId> বা /api/admin/photo/a/<applicationId>
  if (p === "/api/admin/student-profile-review" && m === "POST") return reviewStudentProfile(req, res);
  if (p === "/api/admin/student-photo-review" && m === "POST") return reviewStudentPhoto(req, res);
  const pm = p.match(/^\/api\/admin\/photo\/(s|a|p|o|po)\/([\w-]+)$/);
  if (pm && m === "GET") return sendPhoto(res, pm[1], pm[2], pm[1] === "o" || pm[1] === "po" ? { fallback: pm[1] === "o" ? "s" : "p", download: url.searchParams.get("download") === "1" ? `${pm[2]}-photo.jpg` : "" } : {});
  if (p === "/api/admin/student-photo" && m === "POST") {
    const b = await readBody(req, 3 * 1024 * 1024);
    const s = db.students.find((x) => x.id === str(b.id, 40));
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    if (b.remove) { removePhoto("s", s.id); removePhoto("o", s.id); s.photo = false; }
    else if (!savePhoto(b.photo, "s", s.id)) return send(res, 400, { error: "ছবিটি ঠিক নেই (JPG/PNG, ৪০০KB-এর কম)" });
    else { s.photo = true; const o = originalBytes(b.original); if (o) fs.writeFileSync(photoFile("o", s.id), o); else removePhoto("o", s.id); }
    saveDb();
    return send(res, 200, { ok: true });
  }

  if (p === "/api/admin/admission-import" && m === "POST") return admissionImportAction(req, res);
  if (p === "/api/admin/gallery-delete" && m === "POST") return galleryDeleteAction(req, res);
  if (p === "/api/admin/enrollment-start" && m === "POST") return enrollmentStartAction(req, res);
  if (p === "/api/admin/enrollment-month-fee" && m === "POST") return enrollmentMonthFeeAction(req,res);
  if (p === "/api/admin/session-course-fee" && m === "POST") return sessionCourseFeeAction(req, res);
  if (p === "/api/admin/previous-due" && m === "POST") return previousDueAction(req, res);
  if (p === "/api/admin/enrollment-discount" && m === "POST") return enrollmentDiscountAction(req, res);
  if (p === "/api/admin/payment-edit" && m === "POST") return paymentEditAction(req, res);

  // ভর্তি (নতুন শিক্ষার্থী বা অনলাইন আবেদন থেকে): শিক্ষার্থী + মডিউলে ভর্তি + জমা
  if (p === "/api/admin/admit" && m === "POST") {
    const b = await readBody(req);
    const a = b.applicationId ? db.applications.find((x) => x.id === str(b.applicationId, 60)) : null;
    if (b.applicationId && !a) return send(res, 404, { error: "আবেদন পাওয়া যায়নি" });
    if (a && a.status === "approved" && db.students.some((s) => s.id === a.studentId)) return send(res, 400, { error: "এই আবেদন থেকে আগেই ভর্তি করা হয়েছে" });
    const st = CLEAN.students(b.student || {});
    if (!st.name) return send(res, 400, { error: "শিক্ষার্থীর নাম দিন" });
    if (!importValidDate(st.admissionDate) || st.admissionDate > today()) return send(res, 400, { error: "সঠিক ভর্তির তারিখ দিন" });
    const batch = db.batches.find((x) => x.id === st.batchId);
    if (!batch) return send(res, 400, { error: "ক্লাস ব্যাচ বেছে নিন" });
    if (batch.active === false) return send(res, 400, { error: `${batch.name} ব্যাচ নিষ্ক্রিয় — অন্য ব্যাচ বেছে নিন` });
    st.session = batch.session;
    const v = validateEnrollment(b.enrollment || {}, st.session);
    if (v.error) return send(res, 400, { error: v.error });
    const s = { id: nextStudentId(st.session), serial: nextSerial(), status: "active", note: "", ...st, pin: newPin(), photo: false, createdAt: new Date().toISOString() };
    if (a) {
      s.appNo = a.appNo;
      if (a.photo && fs.existsSync(photoFile("a", a.id))) { fs.copyFileSync(photoFile("a", a.id), photoFile("s", s.id)); s.photo = true; }
    }
    db.students.push(s);
    rememberLists(s);
    const enr = createAdmissionEnrollment(s, v, b.enrollment.planEnd);
    const pay = createPayment(s.id, enr.id, b.payment, undefined, s.admissionDate);
    if (a) Object.assign(a, { status: "approved", studentId: s.id, batchId: s.batchId, updatedAt: new Date().toISOString() });
    if (b.enquiryId) { const en = db.enquiries.find((x) => x.id === str(b.enquiryId, 60)); if (en) en.status = "admitted"; }
    // সম্ভাব্য শিক্ষার্থী: যে লিড থেকে ভর্তি (বা একই মোবাইলের লিড) — অবস্থা "ভর্তি হয়েছে"
    const ld = db.leads.find((x) => x.id === str(b.leadId, 60)) || db.leads.find((x) => x.phone === s.phone);
    if (ld) Object.assign(ld, { status: "admitted", studentId: s.id, followUp: "", updatedAt: new Date().toISOString() });
    saveDb();
    if (autoSmsOn("admission")) await smsStudentLogin(s,true);
    saveDb();
    return send(res, 200, { ok: true, student: s, enrollment: enr, payment: pay });
  }
  // আগের শিক্ষার্থীকে আরেকটি মডিউলে ভর্তি
  if (p === "/api/admin/enroll" && m === "POST") {
    const b = await readBody(req);
    const s = db.students.find((x) => x.id === str(b.studentId, 40));
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const v = validateEnrollment(b.enrollment || {}, s.session);
    if (v.error) return send(res, 400, { error: v.error });
    const old = b.replaceId && db.enrollments.find(e => e.id === b.replaceId && e.studentId === s.id && e.status === "active");
    if (b.replaceId && (!old || old.startDate > today())) return send(res, 409, { error: "বদলানোর জন্য চালু মডিউল পাওয়া যায়নি" });
    if ((old || v.course.feeType !== "chapter") && db.enrollments.some((e) => e.studentId === s.id && e.courseId === v.course.id && e.status === "active")) return send(res, 400, { error: "এই মডিউলে আগেই ভর্তি আছে" });
    if (old) {
      const original = JSON.stringify(db);
      try {
        const enr = createEnrollment(s.id, v, today(), b.enrollment.planEnd);
        const pay = createPayment(s.id, enr.id, b.payment, `${v.course.name} — ভর্তির সময় জমা`);
        Object.assign(old, { status: "ended", endDate: today(), updatedAt: new Date().toISOString() });
        saveDb();
        return send(res, 200, { ok: true, enrollment: enr, payment: pay });
      } catch (error) {
        db = JSON.parse(original);
        writeJsonAtomic(DB_FILE, db);
        throw error;
      }
    }
    const enr = createEnrollment(s.id, v, str(b.enrollment.startDate, 10) || today(), b.enrollment.planEnd);
    const pay = createPayment(s.id, enr.id, b.payment, `${v.course.name} — ভর্তির সময় জমা`);
    saveDb();
    return send(res, 200, { ok: true, enrollment: enr, payment: pay });
  }

  // পরীক্ষার নম্বর সেভ — একটা বারের (attempt) কয়েকজনের নম্বর একসাথে; বাকিদের নম্বর যেমন ছিল তেমন থাকে
  if (p === "/api/admin/exam-marks" && m === "POST") {
    const b = await readBody(req);
    const ex = db.exams.find((e) => e.id === str(b.examId, 60));
    if (!ex) return send(res, 404, { error: "পরীক্ষা পাওয়া যায়নি" });
    const a = Math.floor(num(b.attempt));
    if (a < 0 || a >= EC.attemptsOf(ex)) return send(res, 400, { error: "কোন বারের নম্বর — ঠিক নেই" });
    const ps = EC.parts(ex), marks = JSON.parse(JSON.stringify(ex.marks || {}));
    // প্রকাশিত ব্যাচের নম্বর লক — বদলাতে "সংশোধন" (কারণসহ) লাগে, ইতিহাসে থাকে
    const reason = str(b.reason, 200), corrected = new Set();
    for (const [sid, cell] of Object.entries(b.marks && typeof b.marks === "object" ? b.marks : {})) {
      if (!(ex.studentIds || []).includes(sid)) continue;
      const st = db.students.find((x) => x.id === sid);
      // একই নিয়মে পরিষ্কার করে তুলনা — নম্বর আসলেই বদলেছে কি না
      const norm = (c) => { const arr = []; arr[a] = c; return JSON.stringify((cleanMarks(ex, { [sid]: arr })[sid] || [])[a] || null); };
      if (isPublishedFor(ex, st) && norm(((ex.marks || {})[sid] || [])[a] || null) !== norm(cell)) {
        if (!b.correction) return send(res, 400, { error: `${sid}-এর ফলাফল প্রকাশিত — নম্বর বদলাতে "সংশোধন" চালু করুন` });
        if (reason.length < 3) return send(res, 400, { error: "সংশোধনের কারণ লিখুন" });
        corrected.add(sid);
      }
      if (!(cell && cell._absent)) for (const p of ps) { const v = EC.num(cell && cell[p.key]); if (v !== null && ((v < 0 && !EC.allowsNegative(ex)) || v > p.full)) return send(res, 400, { error: `${sid}: ${p.subject} ${p.part.toUpperCase()}-এ ${EC.allowsNegative(ex) ? "সর্বোচ্চ " + p.full : "০ থেকে " + p.full + " এর মধ্যে"} নম্বর দিন` }); }
      const arr = marks[sid] || [];
      arr[a] = cell;
      marks[sid] = arr;
    }
    ex.marks = cleanMarks(ex, marks);
    ex.updatedAt = new Date().toISOString();
    if (corrected.size) db.resultLog.push({ id: uid("log"), at: ex.updatedAt, action: "correct", examId: ex.id, attempt: a, studentIds: [...corrected], batchIds: [...new Set([...corrected].map((id) => (db.students.find((x) => x.id === id) || {}).batchId))], note: reason });
    saveDb();
    return send(res, 200, { ok: true, item: ex });
  }
  // বাড়ির কাজ / পড়া যাচাই: প্রত্যেকের অবস্থা — done (করেছে / পেরেছে) · not (করেনি / পারেনি) · absent (অনুপস্থিত, হিসাবে ধরা হয় না) · "" (মুছে ফেলা)
  if (p === "/api/admin/homework-check" && m === "POST") {
    const b = await readBody(req);
    const hw = db.homework.find((h) => h.id === str(b.id, 60));
    if (!hw) return send(res, 404, { error: "কাজটি পাওয়া যায়নি" });
    hw.checks ||= {};
    for (const [sid, v] of Object.entries(b.checks && typeof b.checks === "object" ? b.checks : {})) {
      if (!db.students.some((s) => s.id === sid)) continue;
      if (["done", "not", "absent"].includes(v)) hw.checks[sid] = v; else delete hw.checks[sid];
    }
    hw.checkedAt = new Date().toISOString();
    saveDb();
    return send(res, 200, { ok: true, item: hw });
  }
  // ফলাফল প্রকাশ / প্রত্যাহার — পুরো পরীক্ষা (সব ব্যাচ) বা নির্দিষ্ট ব্যাচ; প্রত্যাহার করলেও নম্বর মুছে না, ইতিহাস থাকে
  if (p === "/api/admin/results/publish" && m === "POST") {
    const b = await readBody(req);
    const ex = db.exams.find((e) => e.id === str(b.examId, 60));
    if (!ex) return send(res, 404, { error: "পরীক্ষা পাওয়া যায়নি" });
    // Weekly / Monthly / Model Test সব ব্যাচ একসাথে প্রকাশ / প্রত্যাহার
    const all = examBatchIds(ex), want = !EC.ALL_BATCH_TYPES.includes(ex.type) && Array.isArray(b.batchIds) && b.batchIds.length ? b.batchIds.map((x) => str(x, 60)).filter((x) => all.includes(x)) : all;
    if (!want.length) return send(res, 400, { error: "এই পরীক্ষায় কোনো ব্যাচ নেই" });
    const publish = b.action !== "unpublish";
    ex.published ||= {};
    const was = want.some((id) => db.resultLog.some((l) => l.examId === ex.id && l.action === "unpublish" && (l.batchIds || []).includes(id)));
    const at = new Date().toISOString();
    for (const id of want) { if (publish) ex.published[id] = { at }; else delete ex.published[id]; }
    db.resultLog.push({ id: uid("log"), at, action: publish ? (was ? "republish" : "publish") : "unpublish", examId: ex.id, batchIds: want, note: str(b.note, 200) });
    syncResultNotice(ex);
    saveDb();
    return send(res, 200, { ok: true, item: ex });
  }
  // ব্যাচের ফলাফল SMS: আগে তালিকা (plan), তারপর একজন একজন করে; শুধু প্রকাশিত ব্যাচের, শিক্ষার্থী ও অভিভাবক দুই নম্বরে
  if (p === "/api/admin/results/sms-plan" && m === "POST") {
    const b = await readBody(req), ex = db.exams.find((e) => e.id === str(b.examId, 60)), batchId = str(b.batchId, 60);
    if (!ex) return send(res, 404, { error: "পরীক্ষা পাওয়া যায়নি" });
    const published = ex.published || {};
    const batches = b.all === true ? Object.keys(published).filter((id) => published[id]) : published[batchId] ? [batchId] : [];
    if (!batches.length) return send(res, 400, { error: "আগে ফলাফল Publish করুন" });
    if (!smsOn()) return send(res, 400, { error: "SMS সার্ভিস চালু নেই" });
    const out = { todo: [], numbers: 0, got: 0, pending: 0, noPhone: 0, off: 0 };
    const batchSet = new Set(batches);
    const studentSet = new Set(ex.studentIds || []);
    for (const s of db.students.filter((x) => batchSet.has(x.batchId) && (studentSet.has(x.id) || (ex.marks || {})[x.id]))) {
      if (s.status === "inactive") { out.off++; continue; }
      const r = resultSmsOf(ex, s);
      if (!r) { out.pending++; continue; }
      if (((ex.resultSms || {})[s.id] || {}).key === r.key) { out.got++; continue; }
      const ph = resultPhones(s);
      if (!ph.length) { out.noPhone++; continue; }
      out.todo.push({ id: s.id, name: s.name }); out.numbers += ph.length;
    }
    return send(res, 200, { ok: true, ...out });
  }
  if (p === "/api/admin/results/sms" && m === "POST") {
    const b = await readBody(req), ex = db.exams.find((e) => e.id === str(b.examId, 60)), s = db.students.find((x) => x.id === str(b.studentId, 40));
    if (!ex || !s) return send(res, 404, { error: "পাওয়া যায়নি" });
    if (!isPublishedFor(ex, s)) return send(res, 400, { error: "আগে এই ব্যাচের ফলাফল Publish করুন" });
    const r = resultSmsOf(ex, s);
    if (!r) return send(res, 400, { error: "নম্বর এখনো দেওয়া হয়নি" });
    let sent = 0, err = "";
    for (const phone of resultPhones(s)) {
      try { await sendSms(phone, r.text, `ফলাফল — ${s.id}, ${ex.title}`, "Result"); sent++; }
      catch (e) { err = e.message; }
    }
    if (sent) { ex.resultSms ||= {}; ex.resultSms[s.id] = { key: r.key, at: new Date().toISOString() }; }
    saveDb();
    return sent ? send(res, 200, { ok: true, sent, error: err }) : send(res, 502, { error: err || "মোবাইল নম্বর নেই" });
  }
  const smsRecipient = (audience, id) => {
    if (audience !== "achievers") return db.students.find(student => student.id === id);
    if (!id.startsWith("tel:")) return db.achievers.find(student => student.id === id);
    const phone = phoneOf(id.slice(4));
    return /^01\d{9}$/.test(phone) ? { id, name: "হাতে দেওয়া নম্বর", phone } : null;
  };
  // SMS প্যানেল: আগে তালিকা (কে পাবে, কোন নম্বরে, ঠিক কী লেখা — নয়তো কেন বাদ), তারপর একজন একজন করে পাঠানো
  if (p === "/api/admin/sms/plan" && m === "POST") {
    const b = await readBody(req), ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 3000).map((x) => str(x, 40));
    const rows = [], notFound = [], seenPhones = new Set();
    const alumni = b.audience === "achievers";
    for (const id of [...new Set(ids)]) {
      const s = smsRecipient(b.audience, id);
      if (!s) { notFound.push(id); continue; }
      const item = alumni
        ? smsPanelItem({ ...b, mode: "custom", to: "student" }, s, { name: s.batch || "", session: s.batch || "" })
        : smsPanelItem(b, s);
      if (alumni && !item.skip) {
        const phone = item.phones[0];
        if (seenPhones.has(phone)) item.skip = "এই নম্বর তালিকায় আগে আছে";
        seenPhones.add(phone);
      }
      rows.push({ id: s.id, name: s.name, batchId: s.batchId, batch: alumni ? s.batch : undefined, off: s.status === "inactive", ...item });
    }
    return send(res, 200, { ok: true, live: smsOn(), rows, notFound });
  }
  if(p==='/api/admin/sms/retry'&&m==='GET')return send(res,200,{rows:smsRetryRows()});
  if(p==='/api/admin/sms/retry'&&m==='POST'){
    const b=await readBody(req),id=str(b.id,60),row=smsRetryRows().find(r=>r.id===id);
    if(!row?.available||smsRetryBusy.has(id))return send(res,409,{error:'এই SMS আবার পাঠানোর উপযুক্ত নয়। তালিকা রিফ্রেশ করুন।'});
    if(!smsOn())return send(res,400,{error:'SMS সার্ভিস চালু নেই'});
    const original=db.smsLog.find(l=>l.id===id);smsRetryBusy.add(id);original.retryAttemptedAt=new Date().toISOString();saveDb();
    const start=db.smsLog.length;let error='';
    try{await sendSms(row.phone,row.message,original.text,original.filter);}catch(e){error=e.message;}
    finally{for(const log of db.smsLog.slice(start))if(log.phone===row.phone&&log.filter===row.kind){log.retryOf=id;if(log.status==='rejected')delete log.retryOf;}saveDb();smsRetryBusy.delete(id);}
    return send(res,200,{ok:!error,error});
  }
  if (p === "/api/admin/sms/send" && m === "POST") {
    const b = await readBody(req), alumni = b.audience === "achievers";
    const s = smsRecipient(b.audience, str(b.id, 40));
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    if (!smsOn()) return send(res, 400, { error: "SMS সার্ভিস চালু নেই — সেটআপ → সেটিংস থেকে চালু করুন" });
    const it = alumni
      ? smsPanelItem({ ...b, mode: "custom", to: "student" }, s, { name: s.batch || "", session: s.batch || "" })
      : smsPanelItem({ ...b, skipGot: false }, s);
    if (it.skip) return send(res, 400, { error: it.skip });
    const ex = !alumni && b.mode === "result" && db.exams.find((e) => e.id === str(b.examId, 60));
    let sent = 0, err = "";
    for (const phone of it.phones) {
      try { await sendSms(phone, it.text, ex ? `ফলাফল — ${s.id} (${phone}), ${ex.title}` : `বার্তা — ${s.id} (${phone}): ${it.text.slice(0, 120)}`, ex ? "Result" : "Panel"); sent++; }
      catch (e) { err = e.message; }
    }
    if (sent && ex) { ex.resultSms ||= {}; ex.resultSms[s.id] = { key: resultSmsOf(ex, s).key, at: new Date().toISOString() }; }
    saveDb();
    return sent ? send(res, 200, { ok: true, sent, of: it.phones.length, error: err }) : send(res, 502, { error: err });
  }
  // ---- বই ও শিট ----
  // স্টক যোগ (ছাপা / কেনা এল) বা ঠিক করা (হারানো, নষ্ট: বিয়োগ)
  if (p === "/api/admin/books/stock" && m === "POST") {
    const b = await readBody(req), bk = bookById(str(b.bookId, 60)), qty = Math.trunc(num(b.qty));
    if (!bk) return send(res, 404, { error: "বই / শিট পাওয়া যায়নি" });
    if (!qty) return send(res, 400, { error: "কয়টা — পরিমাণ দিন" });
    if (num(bk.stock) + qty < 0) return send(res, 400, { error: `স্টকে আছে ${num(bk.stock)}টি — এর বেশি কমানো যাবে না` });
    bk.stock = num(bk.stock) + qty;
    const mv = { id: uid("bmv"), bookId: bk.id, qty, cost: Math.max(0, Math.round(num(b.cost))), note: str(b.note, 200), date: /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today(), createdAt: new Date().toISOString() };
    db.bookMoves.push(mv); saveDb();
    return send(res, 200, { ok: true, item: bk, move: mv });
  }
  const bookingRoute=p.match(/^\/api\/admin\/books\/bookings(?:\/([\w-]+))?$/);
  if(bookingRoute && m==="POST") {
    const body=await readBody(req), backup=JSON.stringify({books:db.books,bookBookings:db.bookBookings,bookSales:db.bookSales});
    let result;
    try {
      const item=bookingRoute[1] && db.bookBookings.find(x=>x.id===bookingRoute[1]);
      if(bookingRoute[1]&&!item)return send(res,404,{error:"বুকিং পাওয়া যায়নি"});
      if(body.action==="resendSms"){
        if(!item || item.status==="cancelled")return send(res,400,{error:"এই বুকিংয়ের SMS পাঠানো যাবে না"});
        const key=item.status==="delivered"?"bookDelivery":"bookBooking", sale=item.saleId && db.bookSales.find(s=>s.id===item.saleId);
        const sms=await smsBookBooking(item,key,sale,true);
        if(sms?.error)return send(res,400,sms);
        return send(res,200,{ok:true,item});
      }
      result=item?updateBookBooking(item,body):createBookBooking(body);
      if(result.error)return send(res,400,result);
      saveDb();
    } catch(error){Object.assign(db,JSON.parse(backup));throw error;}
    if(!bookingRoute[1]) inBackground(smsBookBooking(result.item,"bookBooking"),"বইয়ের SMS");
    else if(body.action==="deliver") inBackground(smsBookBooking(result.item,"bookDelivery",result.sale),"বইয়ের SMS");
    return send(res,200,{ok:true,...result});
  }
  if (p === "/api/admin/books/sale" && m === "POST") {
    const r = makeSale(await readBody(req));
    if (r.error) return send(res, 400, { error: r.error });
    saveDb();
    return send(res, 200, { ok: true, item: r.sale });
  }
  const bsm = p.match(/^\/api\/admin\/books\/sales\/([\w-]+)(\/(?:pay|change-return))?$/);
  if (bsm) {
    const sale = db.bookSales.find((x) => x.id === bsm[1]);
    if (!sale) return send(res, 404, { error: "বিক্রি পাওয়া যায়নি" });
    if(bsm[2]==="/change-return" && m==="POST"){
      const body=await readBody(req),remaining=Math.max(0,num(sale.changeHeld)-(sale.changeReturns||[]).reduce((n,r)=>n+num(r.amount),0)),amount=Math.round(Number(body.amount));
      if(!Number.isFinite(amount)||amount<=0||amount>remaining)return send(res,400,{error:"ফেরতের পরিমাণ সঠিক নয়; ফেরত বাকি ৳"+remaining});
      if(Number(body.expectedDue)!==remaining)return send(res,409,{error:"ফেরতের হিসাব বদলেছে। নতুন করে খুলুন"});
      (sale.changeReturns||=[]).push({id:uid("bcr"),amount,date:/^\d{4}-\d{2}-\d{2}$/.test(str(body.date,10))?body.date:today(),method:BOOK_METHODS.includes(body.method)?body.method:BOOK_METHODS[0],at:new Date().toISOString()});saveDb();return send(res,200,{ok:true,item:sale});
    }
    if (bsm[2]==="/pay" && m === "POST") { // বাকি টাকা জমা
      const r = payBookSale(sale, await readBody(req));
      if (r.error) return send(res, 400, r);
      saveDb();
      return send(res, 200, { ok: true, item: sale });
    }
    if (!bsm[2] && m === "DELETE") { // বিক্রি বাতিল: স্টক ফেরত; অনলাইন অর্ডারের হলে অর্ডার আবার "নতুন"
      if(num(sale.changeHeld)>(sale.changeReturns||[]).reduce((n,r)=>n+num(r.amount),0))return send(res,400,{error:"ক্রেতার ফেরত টাকা বাকি আছে। আগে ফেরতের হিসাব সম্পন্ন করুন"});
      if (sale.bookingId) return send(res,400,{error:"প্রি-বুকিং থেকে দেওয়া বইয়ের বিক্রি মুছতে পারবেন না; বুকিংয়ের হিসাব সংরক্ষিত থাকবে"});
      dropSale(sale);
      const o = sale.orderId && db.bookOrders.find((x) => x.id === sale.orderId);
      if (o) { o.saleId = ""; if (o.status !== "cancelled") o.status = "new"; }
      saveDb();
      return send(res, 200, { ok: true });
    }
  }
  // অনলাইন অর্ডার: নিশ্চিত (বিক্রির খাতায় ওঠে, স্টক কমে, টাকা বাকি) → পাঠানো → পৌঁছেছে (টাকা পেয়ে গেছে) / বাতিল
  const bom = p.match(/^\/api\/admin\/books\/orders\/([\w-]+)$/);
  if (bom && m === "POST") {
    const o = db.bookOrders.find((x) => x.id === bom[1]), b = await readBody(req), act = str(b.action, 20);
    if (!o) return send(res, 404, { error: "অর্ডার পাওয়া যায়নি" });
    const r = bookOrderAction(o, b, act);
    if (r.error) return send(res, 400, r);
    saveDb();
    return send(res, 200, { ok: true, item: o });
  }
  if (p === "/api/admin/books/settings" && m === "POST") {
    const b = await readBody(req), div = BD_GEO[str(b.homeDiv, 30)] ? str(b.homeDiv, 30) : "ঢাকা";
    for(const key of ["payBkash","payNagad","payRocket","payUpay"])if(b[key]!==undefined)db.settings[key]=str(b[key],200);
    db.settings.bookShip = { homeDiv: div, home: BD_GEO[div].includes(str(b.home, 40)) ? str(b.home, 40) : BD_GEO[div][0], inside: Math.max(0, Math.round(num(b.inside))), outside: Math.max(0, Math.round(num(b.outside))), pickup: b.pickup !== false, note: str(b.note, 300) };
    saveDb();
    return send(res, 200, { ok: true, ship: bookShip() });
  }
  // Class Performance (Overall)-এর ভাগ: পরীক্ষা : হাজিরা : বাড়ির কাজ : পড়া (শুরুতে ৪০:২০:২০:২০)
  if (p === "/api/admin/results/perf-weights" && m === "POST") {
    const b = await readBody(req), w = {};
    for (const k of ["exam", "att", "hw", "lesson"]) w[k] = Math.max(0, Math.min(100, num(b[k])));
    if (!Object.values(w).some((x) => x > 0)) return send(res, 400, { error: "অন্তত একটা অংশের ভাগ ০-এর বেশি দিন" });
    w.minDays = Math.max(0, Math.min(60, Math.floor(num(b.minDays))));
    db.settings.perfWeights = w;
    saveDb();
    return send(res, 200, { ok: true, weights: w });
  }
  // Combined Merit-এ চার ধরনের পরীক্ষার ভার (গুরুত্ব)
  if (p === "/api/admin/results/weights" && m === "POST") {
    const b = await readBody(req), w = {};
    for (const [k] of EC.TYPES) w[k] = Math.max(0, Math.min(100, num(b[k])));
    if (!Object.values(w).some((x) => x > 0)) return send(res, 400, { error: "অন্তত একটা ধরনের ভার ০-এর বেশি দিন" });
    db.settings.meritWeights = w;
    saveDb();
    return send(res, 200, { ok: true, weights: w });
  }
  // ডকুমেন্ট ফাইল আপলোড (প্রশ্ন / উত্তরপত্র / দেখা খাতা) — ?meta={examId, category, studentId, attempt, title, note, fileName}
  if (p === "/api/admin/docs/upload" && m === "POST") {
    let meta = {};
    try { meta = JSON.parse(url.searchParams.get("meta") || "{}"); } catch {}
    const fileName = str(meta.fileName, 150).replace(/[\\/:*?"<>|]/g, "_"), ext = path.extname(fileName).toLowerCase();
    if (!DOC_TYPES[ext]) return send(res, 400, { error: "এই ধরনের ফাইল রাখা যায় না — PDF, ছবি, Word, PowerPoint, Excel, MP4 বা MP3 দিন" });
    const base = CLEAN.docs({ ...meta, url: "" });
    if (!db.exams.some((e) => e.id === base.examId)) return send(res, 400, { error: "কোন পরীক্ষার ডকুমেন্ট — বেছে নিন" });
    if (base.category === "script" && !base.studentId) return send(res, 400, { error: "কোন শিক্ষার্থীর খাতা — বেছে নিন" });
    let buf;
    try { buf = await readRaw(req, 60 * 1024 * 1024); } catch { return send(res, 413, { error: "ফাইল অনেক বড় — ৬০ MB-এর মধ্যে দিন" }); }
    if (!buf.length) return send(res, 400, { error: "ফাইল খালি" });
    const d = { id: uid("doc"), ...base, title: base.title || fileName.replace(/\.[^.]+$/, ""), kind: DOC_TYPES[ext][1], file: { name: fileName, size: buf.length }, createdAt: new Date().toISOString() };
    fs.writeFileSync(docPath(d), buf);
    db.docs.push(d);
    saveDb();
    return send(res, 200, { ok: true, item: d });
  }
  // ট্যালেন্ট হান্ট: অফলাইন ব্যাচের শিক্ষার্থীদের এক ক্লিকে রেজিস্ট্রেশন (আগে থেকে থাকলে বাদ)
  // শিক্ষার্থীর পড়া বন্ধ রাখা / আবার চালু — কবে থেকে, কেন (ইতিহাস থাকে), বন্ধের মাসগুলোতে মাসিক ফি ধরা হয় না
  // আজ নিষ্ক্রিয় করলে মোট বকেয়া কত থেকে কত হবে (পেমেন্ট ফর্মে সেভের আগে দেখানোর জন্য; ডেটা বদলায় না)
  if(p==="/api/admin/students/pause-unattended" && m==="POST"){
    const b=await readBody(req);let list;try{list=unattendedRegularStudents(str(b.session,40),str(b.courseId,80),str(b.cutoff,10));}catch(error){return send(res,400,{error:error.message});}
    if(b.action==="preview")return send(res,200,{items:list.map(s=>({id:s.id,name:s.name,batchId:s.batchId})),date:today()});
    if(b.action!=="apply"||!Array.isArray(b.studentIds)||!b.studentIds.length)return send(res,400,{error:"আগে তালিকা যাচাই করুন"});
    const ids=[...new Set(b.studentIds.map(String))],eligible=new Set(list.map(s=>s.id));
    if(ids.some(id=>!eligible.has(id)))return send(res,409,{error:"তালিকা বদলেছে। আবার যাচাই করুন"});
    const reason=str(b.reason,300)||"একদিনও উপস্থিতির রেকর্ড নেই — "+str(b.cutoff,10)+" পর্যন্ত যাচাই";
    for(const id of ids){const s=db.students.find(s=>s.id===id);s.pauses ||= [];s.pauses.push({from:today(),to:"",reason});s.status="inactive";s.updatedAt=new Date().toISOString();}
    saveDb();return send(res,200,{ok:true,count:ids.length,studentIds:ids,date:today()});
  }
  const spp = p.match(/^\/api\/admin\/students\/([\w-]+)\/pause-preview$/);
  if (spp && m === "GET") {
    const i = db.students.findIndex((x) => x.id === spp[1]);
    if (i < 0) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    return send(res, 200, pausePreview(i));
  }
  const spm = p.match(/^\/api\/admin\/students\/([\w-]+)\/(pause|resume)$/);
  if (spm && m === "POST") {
    const s = db.students.find((x) => x.id === spm[1]);
    if (!s) return send(res, 404, { error: "শিক্ষার্থী পাওয়া যায়নি" });
    const b = await readBody(req), d = /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : today();
    s.pauses ||= [];
    const open = s.pauses.find((x) => !x.to) || s.pauses.find((x) => x.endPending); // খোলা বন্ধ, বা সামনের তারিখে চালু হওয়ার অপেক্ষায়
    if (spm[2] === "pause") {
      if (open || s.status === "inactive") return send(res, 400, { error: "এই শিক্ষার্থীর পড়া আগে থেকেই বন্ধ" });
      const later = d > today(); // সামনের তারিখ: ততদিন সক্রিয়, তারিখ এলে syncPauses বন্ধ করে
      s.pauses.push({ from: d, to: "", reason: str(b.reason, 300), ...(later ? { startPending: true } : {}) });
      if (!later) s.status = "inactive";
    } else {
      if (open && open.startPending && d <= open.from) s.pauses.splice(s.pauses.indexOf(open), 1); // বন্ধ শুরুর আগেই চালু = বন্ধ বাতিল
      else if (open) {
        if (d < open.from) return send(res, 400, { error: "চালুর তারিখ বন্ধের তারিখের আগে হতে পারে না" });
        open.to = d;
        if (d > today()) open.endPending = true; // সামনের তারিখে চালু: ততদিন বন্ধ থাকে
        else { delete open.endPending; s.status = "active"; }
        if (open.startPending && open.from <= today()) delete open.startPending;
      } else s.status = "active";
    }
    syncPauses();
    s.updatedAt = new Date().toISOString();
    saveDb();
    return send(res, 200, { ok: true, item: s });
  }
  const tem = p.match(/^\/api\/admin\/talent\/([\w-]+)\/(enroll|marks)$/);
  if (tem && m === "POST") {
    const h = huntById(tem[1]);
    if (!h) return send(res, 404, { error: "ট্যালেন্ট হান্টটি পাওয়া যায়নি" });
    const b = await readBody(req, 5 * 1024 * 1024);
    if (tem[2] === "enroll") {
      const ids = (Array.isArray(b.batchIds) ? b.batchIds : []).map((x) => str(x, 60));
      // মডিউল ধরে: courseIds-এর যেকোনোটায় চালু ভর্তি আছে এমন সবাই; allModules = যেকোনো মডিউলে ভর্তি সব শিক্ষার্থী
      const cids = (Array.isArray(b.courseIds) ? b.courseIds : []).map((x) => str(x, 60)), allMods = !!b.allModules;
      const modsOf = (sid) => db.enrollments.filter((e) => e.studentId === sid && e.status === "active" && (allMods || cids.includes(e.courseId)));
      const have = regsOf(h.id);
      let added = 0, skipped = 0;
      for (const s of db.students.filter((x) => x.status !== "inactive" && talentSessionAllowed(h,x.session) && (ids.includes(x.batchId) || modsOf(x.id).length))) {
        if (have.some((r) => r.studentId === s.id || String(r.roll) === String(s.id) || (s.phone && r.phone === s.phone && str(r.name,120).toLocaleLowerCase() === str(s.name,120).toLocaleLowerCase()))) { skipped++; continue; }
        const bt = db.batches.find((x) => x.id === s.batchId);
        const course = db.enrollments.filter((e) => e.studentId === s.id && e.status === "active").map((e) => (db.courses.find((c) => c.id === e.courseId) || {}).name).filter(Boolean).join(", ");
        have.push(addReg(h, { name: s.name, phone: s.phone || s.guardianPhone, klass: bt ? `${bt.session} · ${bt.name}` : s.session, college: s.college, course }, "batch", s.id)); // ব্যাচ বা মডিউল — দুটোই আমাদের শিক্ষার্থী
        added++;
      }
      saveDb();
      return send(res, 200, { ok: true, added, skipped });
    }
    // নম্বর: { regId: { বিষয়: নম্বর, … } } অথবা { regId: { _absent: true } } — পূর্ণমানের বেশি হয় না
    let saved = 0;
    for (const [rid, mk] of Object.entries(b.marks && typeof b.marks === "object" ? b.marks : {})) {
      const r = db.thRegs.find((x) => x.id === rid && x.huntId === h.id);
      if (!r || !mk || typeof mk !== "object") continue;
      if (mk._absent) { r.absent = true; r.marks = {}; saved++; continue; }
      const clean = {};
      for (const c of huntCols(h)) { const v = mk[c.key]; if (v === "" || v === null || v === undefined) continue; const n = Number(v); if (Number.isFinite(n)) clean[c.key] = Math.max(-1000, Math.min(c.full, Math.round(n * 100) / 100)); }
      r.absent = false; r.marks = clean; saved++;
    }
    h.marksAt = new Date().toISOString();
    saveDb();
    return send(res, 200, { ok: true, saved });
  }
  // সম্ভাব্য শিক্ষার্থী একসাথে আমদানি (Excel থেকে CSV) — একই মোবাইল আগে থাকলে নতুন রেকর্ড না করে আগেরটায় উৎস যোগ হয়
  if (p === "/api/admin/leads/import" && m === "POST") {
    const b = await readBody(req, 5 * 1024 * 1024);
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 5000) : [];
    const source = { ...(b.source || {}), at: new Date().toISOString() };
    let added = 0, merged = 0; const bad = [];
    rows.forEach((r, i) => {
      const res1 = r && str(r.name, 120) ? upsertLead(r, source, { remarks: str(r.remarks, 1000), smsConsent: b.smsConsent !== false }) : null;
      if (!res1) bad.push(i + 1); else if (res1.created) added++; else merged++;
    });
    saveDb();
    return send(res, 200, { ok: true, added, merged, bad });
  }
  // ভিডিও আপলোড: ফ্রি ক্লাস (?col=freeClasses&id=) বা কোর্সের ক্লাস (?col=onlineCourses&id=কোর্স&lesson=ক্লাস), ?ext=.mp4 — ২ GB পর্যন্ত
  if (p === "/api/admin/video" && m === "POST") {
    const col = url.searchParams.get("col"), ext = str(url.searchParams.get("ext"), 6).toLowerCase();
    if (!VIDEO_TYPES[ext]) return send(res, 400, { error: "ভিডিও দিন — MP4, WEBM, M4V বা MOV" });
    let target, key;
    if (col === "freeClasses") { target = db.freeClasses.find((x) => x.id === url.searchParams.get("id")); key = target && fcVideoKey(target); }
    else if (col === "onlineCourses") { const c = db.onlineCourses.find((x) => x.id === url.searchParams.get("id")); target = c && (c.lessons || []).find((l) => l.id === url.searchParams.get("lesson")); key = target && lessonKey(c, target); }
    else if (col === "courses") { const c = db.courses.find((x) => x.id === url.searchParams.get("id")); target = c && (c.lessons || []).find((l) => l.id === url.searchParams.get("lesson")); key = target && modLessonKey(c, target); }
    if (!target) return send(res, 404, { error: "আগে ক্লাসটা সংরক্ষণ করুন, তারপর ভিডিও দিন" });
    const file = videoPath(key, { ext });
    let size;
    try { size = await saveUpload(req, file, 2 * 1024 * 1024 * 1024); } catch { return send(res, 413, { error: "ভিডিও আপলোড হয়নি — ২ GB-এর মধ্যে দিন" }); }
    if (target.file && target.file.ext !== ext) dropFile(videoPath(key, target.file));
    target.file = { ext, size, v: Date.now() }; target.source = "file";
    saveDb();
    return send(res, 200, { ok: true, file: target.file });
  }
  // ব্যানার / সফল শিক্ষার্থীর ছবি আপলোড বা বদল: শরীরে সরাসরি ফাইল, ?ext=.jpg — ৮ MB পর্যন্ত
  const bum = p.match(/^\/api\/admin\/(banners|achievers|freeClasses|onlineCourses|gallery|courses|teachers|ebooks|books|daily)\/([\w-]+)\/image$/);
  if (bum && m === "POST") {
    const col = bum[1], b = db[col].find((x) => x.id === bum[2]);
    if (!b) return send(res, 404, { error: `${IMG_COLS[col].name} পাওয়া যায়নি` });
    const ext = str(url.searchParams.get("ext"), 6).toLowerCase();
    if (!IMG_TYPES[ext]) return send(res, 400, { error: "ছবি দিন — JPG, PNG, WEBP বা GIF" });
    let buf;
    try { buf = await readRaw(req, 8 * 1024 * 1024); } catch { return send(res, 413, { error: "ছবি অনেক বড় — ৮ MB-এর মধ্যে দিন" }); }
    if (buf.length < 100) return send(res, 400, { error: "ছবিটি ঠিক নেই" });
    dropImg(col, b);
    b.image = { ext, size: buf.length, v: Date.now() };
    fs.writeFileSync(imgFile(col, b), buf);
    if (col === "teachers") b.photo = `/api/tphoto/${b.id}/image?v=${b.image.v}`;
    saveDb();
    return send(res, 200, { ok: true, item: b });
  }
  // মেন্টরের ছবি আপলোড (শরীরে সরাসরি ফাইল, ?ext=.jpg — ৮ MB পর্যন্ত) / মুছে আগের ছবিতে ফেরা
  if (p === "/api/admin/mentor-photo" && (m === "POST" || m === "DELETE")) {
    const old = mentorFile();
    if (m === "DELETE") { if (old) try { fs.unlinkSync(old); } catch {} delete db.settings.mentorPhoto; saveDb(); return send(res, 200, { ok: true, url: "" }); }
    const ext = str(url.searchParams.get("ext"), 6).toLowerCase();
    if (!IMG_TYPES[ext]) return send(res, 400, { error: "ছবি দিন — JPG, PNG, WEBP বা GIF" });
    let buf;
    try { buf = await readRaw(req, 8 * 1024 * 1024); } catch { return send(res, 413, { error: "ছবি অনেক বড় — ৮ MB-এর মধ্যে দিন" }); }
    if (buf.length < 100) return send(res, 400, { error: "ছবিটি ঠিক নেই" });
    if (old) try { fs.unlinkSync(old); } catch {}
    db.settings.mentorPhoto = { ext, size: buf.length, v: Date.now() };
    fs.writeFileSync(mentorFile(), buf);
    saveDb();
    return send(res, 200, { ok: true, url: mentorUrl() });
  }
  // পরীক্ষার রুটিন PDF: আপলোড (?meta=…, ১৫ MB পর্যন্ত); মোছা /api/admin/c/examRoutines দিয়ে
  if (p === "/api/admin/exam-routines/upload" && m === "POST") {
    let meta = {};
    try { meta = JSON.parse(url.searchParams.get("meta") || "{}"); } catch {}
    let buf;
    try { buf = await readRaw(req, 15 * 1024 * 1024); } catch { return send(res, 413, { error: "PDF অনেক বড় — ১৫ MB-এর মধ্যে দিন" }); }
    if (buf.subarray(0, 5).toString() !== "%PDF-") return send(res, 400, { error: "শুধু PDF ফাইল দিন" });
    let name = path.basename(str(meta.fileName, 120)).replace(/[\\/:*?"<>|]/g, "") || "routine.pdf";
    if (!/\.pdf$/i.test(name)) name += ".pdf";
    const base = CLEAN.examRoutines(meta);
    const r = { id: uid("rtn"), ...base, title: base.title || name.replace(/\.pdf$/i, ""), pdf: { name, size: buf.length, v: Date.now() }, createdAt: new Date().toISOString() };
    fs.writeFileSync(examRoutineFile(r), buf);
    db.examRoutines.push(r);
    saveDb();
    return send(res, 200, { ok: true, item: r });
  }
  const erm = p.match(/^\/api\/admin\/exam-routines\/([\w-]+)\/pdf$/);
  if (erm && m === "GET") return sendExamRoutine(res, db.examRoutines.find((x) => x.id === erm[1]), url);
  // মডিউলের রুটিন PDF আপলোড (শরীরে সরাসরি ফাইল, ?name=routine.pdf — ১৫ MB পর্যন্ত) / DELETE-এ সরানো
  const cup = p.match(/^\/api\/admin\/courses\/([\w-]+)\/routine$/);
  if (cup && (m === "POST" || m === "DELETE")) {
    const c = db.courses.find((x) => x.id === cup[1]);
    if (!c) return send(res, 404, { error: "মডিউল পাওয়া যায়নি" });
    if (m === "DELETE") { try { fs.unlinkSync(routinePdf(c)); } catch {} delete c.routine; saveDb(); return send(res, 200, { ok: true, item: c }); }
    let buf;
    try { buf = await readRaw(req, 15 * 1024 * 1024); } catch { return send(res, 413, { error: "PDF অনেক বড় — ১৫ MB-এর মধ্যে দিন" }); }
    if (buf.subarray(0, 5).toString() !== "%PDF-") return send(res, 400, { error: "রুটিন হিসেবে শুধু PDF ফাইল দিন" });
    let name = path.basename(str(url.searchParams.get("name"), 120)).replace(/[\\/:*?"<>|]/g, "") || "routine.pdf";
    if (!/\.pdf$/i.test(name)) name += ".pdf";
    fs.writeFileSync(routinePdf(c), buf);
    c.routine = { name, size: buf.length, v: Date.now() };
    saveDb();
    return send(res, 200, { ok: true, item: c });
  }
  // নোটিশের সাথে PDF জোড়া (শরীরে সরাসরি ফাইল, ?name=routine.pdf — ১৫ MB পর্যন্ত) / DELETE-এ সরানো
  const nup = p.match(/^\/api\/admin\/notices\/([\w-]+)\/pdf$/);
  if (nup && (m === "POST" || m === "DELETE")) {
    const n = db.notices.find((x) => x.id === nup[1]);
    if (!n) return send(res, 404, { error: "নোটিশ পাওয়া যায়নি" });
    if (m === "DELETE") { try { fs.unlinkSync(noticePdf(n)); } catch {} delete n.pdf; saveDb(); return send(res, 200, { ok: true, item: n }); }
    let buf;
    try { buf = await readRaw(req, 15 * 1024 * 1024); } catch { return send(res, 413, { error: "PDF অনেক বড় — ১৫ MB-এর মধ্যে দিন" }); }
    if (buf.subarray(0, 5).toString() !== "%PDF-") return send(res, 400, { error: "শুধু PDF ফাইল দিন" });
    let name = path.basename(str(url.searchParams.get("name"), 120)).replace(/[\\/:*?"<>|]/g, "") || "notice.pdf";
    if (!/\.pdf$/i.test(name)) name += ".pdf";
    fs.writeFileSync(noticePdf(n), buf);
    n.pdf = { name, size: buf.length, v: Date.now() };
    saveDb();
    return send(res, 200, { ok: true, item: n });
  }
  const dm = p.match(/^\/api\/admin\/docs\/([\w-]+)\/file$/);
  if (dm && m === "GET") return sendDoc(req, res, db.docs.find((d) => d.id === dm[1]), url);

  // সাধারণ যোগ/বদল/মুছা: /api/admin/c/:collection[/:id]
  const cm = p.match(/^\/api\/admin\/c\/([a-zA-Z]+)(?:\/([\w-]+))?$/);
  if (cm && COLLECTIONS.includes(cm[1])) {
    const [, col, id] = cm;
    if(col==="bookBookings") return send(res,400,{error:"বুকিংয়ের নিজস্ব প্যানেল ব্যবহার করুন"});
    const list = db[col];
    if (m === "DELETE" && id) {
      const i = list.findIndex((x) => x.id === id);
      if (i < 0) return send(res, 404, { error: "পাওয়া যায়নি" });
      if (col === "batches" && db.students.some((s) => s.batchId === id)) return send(res, 400, { error: "এই ব্যাচে শিক্ষার্থী আছে, আগে তাদের অন্য ব্যাচে নিন" });
      if (col === "sessions" && db.batches.some((b) => b.session === list[i].name)) return send(res, 400, { error: "এই সেশনে ব্যাচ আছে, আগে ব্যাচগুলো মুছুন (অথবা সেশনটি বন্ধ করে দিন)" });
      if (col === "courses" && db.enrollments.some((e) => e.courseId === id)) return send(res, 400, { error: "এই মডিউলে শিক্ষার্থী ভর্তি আছে, মুছা যাবে না — চাইলে ওয়েবসাইট থেকে লুকিয়ে রাখুন" });
      if (col === "enrollments" && db.payments.some((x) => x.enrollmentId === id)) return send(res, 400, { error: "এই ভর্তিতে পেমেন্ট আছে — মুছে না দিয়ে \"শেষ\" করে দিন" });
      if (col === "books" && (db.bookBookings.some(s=>s.lines.some(l=>l.bookId===id)) || db.bookSales.some((s) => s.lines.some((l) => l.bookId === id)) || db.bookOrders.some((o) => o.lines.some((l) => l.bookId === id)))) return send(res, 400, { error: "এই বই / শিট বিক্রি বা অর্ডার হয়েছে — মুছে না দিয়ে \"বন্ধ\" করে রাখুন (হিসাব থাকবে)" });
      if (col === "books") db.bookMoves = db.bookMoves.filter((x) => x.bookId !== id);
      const gone = list[i];
      list.splice(i, 1);
      if (col === "students") {
        removePhoto("s", id); removePhoto("o", id); removePhoto("p", id); removePhoto("po", id);
        db.enrollments = db.enrollments.filter((e) => e.studentId !== id);
        db.payments = db.payments.filter((x) => x.studentId !== id);
        dropAdmissionFiles(id); // ভর্তির কাগজপত্রও যাবে, নইলে একই আইডি আবার দিলে নতুন ছাত্রে দেখা যেত
      }
      if (col === "applications") removePhoto("a", id);
      // ডকুমেন্ট মুছলে তার ফাইলও; পরীক্ষা মুছলে তার সব ডকুমেন্ট ও ফাইল
      const dropDoc = (d) => { if (d && d.file) try { fs.unlinkSync(docPath(d)); } catch {} };
      if (col === "docs") dropDoc(gone);
      if (col === "notices" && gone.pdf) try { fs.unlinkSync(noticePdf(gone)); } catch {}
      if (col === "examRoutines" && gone.pdf) try { fs.unlinkSync(examRoutineFile(gone)); } catch {}
      if (col === "ebooks" && gone.pdf) dropFile(ebookPdf(gone));
      if (col === "courses" && gone.routine) try { fs.unlinkSync(routinePdf(gone)); } catch {}
      if (col === "courses") (gone.lessons || []).forEach((l) => dropFile(videoPath(modLessonKey(gone, l), l.file)));
      if (IMG_COLS[col]) dropImg(col, gone);
      if (col === "talentHunts") db.thRegs = db.thRegs.filter((r) => r.huntId !== id); // ট্যালেন্ট হান্ট মুছলে তার রেজিস্ট্রেশনও
      if (col === "quizzes") syncQuizNotice(gone, true);
      if (col === "exams") syncResultNotice(gone, true);
      if (col === "freeClasses") dropFile(videoPath(fcVideoKey(gone), gone.file));
      if (col === "onlineCourses") { (gone.lessons || []).forEach((l) => dropFile(videoPath(lessonKey(gone, l), l.file))); db.ocEnrolls = db.ocEnrolls.filter((e) => e.courseId !== id); }
      if (col === "learners") db.ocEnrolls = db.ocEnrolls.filter((e) => e.learnerId !== id);
      if (col === "exams") { db.docs.filter((d) => d.examId === id).forEach(dropDoc); db.docs = db.docs.filter((d) => d.examId !== id); }
      saveDb();
      return send(res, 200, { ok: true });
    }
    if (m === "POST") {
      if (["applications", "enrollments", "onlineApps", "ratings"].includes(col) && !id) return send(res, 400, { error: "এটা ভর্তি ফর্ম থেকে তৈরি হয়" });
      if (col === "students" && !id) return send(res, 400, { error: "নতুন শিক্ষার্থী ভর্তি ফর্ম থেকে যোগ করুন" });
      const b = await readBody(req);
      let clean;
      try { clean = CLEAN[col](b); } catch (error) { return send(res, 400, { error: error.message }); }
      if (col === "students") {
        if (!clean.name) return send(res, 400, { error: "শিক্ষার্থীর নাম দিন" });
        if (!importValidDate(clean.admissionDate) || clean.admissionDate > today()) return send(res, 400, { error: "সঠিক ভর্তির তারিখ দিন" });
        const bt = db.batches.find((x) => x.id === clean.batchId);
        if (!bt) return send(res, 400, { error: "ক্লাস ব্যাচ বেছে নিন" });
        clean.session = bt.session; // ব্যাচ বদলালে সেশনও সেই অনুযায়ী
        rememberLists(clean);
      }
      if (col === "batches" && !activeSessions().concat(db.sessions.map((s) => s.name)).includes(clean.session)) return send(res, 400, { error: "সেশন বেছে নিন" });
      if (col === "sessions") {
        if (!/^[A-Z]+-\d{2}$/.test(clean.name)) return send(res, 400, { error: "সেশনের নাম এভাবে লিখুন: HSC-29" });
        if (db.sessions.some((s) => s.name === clean.name && s.id !== id)) return send(res, 400, { error: "এই সেশন আগেই আছে" });
        if (id) { const old = list.find((x) => x.id === id); if (old && old.name !== clean.name && db.batches.some((b) => b.session === old.name)) return send(res, 400, { error: "ব্যাচ থাকা অবস্থায় সেশনের নাম বদলানো যাবে না" }); }
      }
      if (col === "closures") {
        if (!clean.batchIds.length) return send(res, 400, { error: "অন্তত একটি ব্যাচ বেছে নিন" });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(clean.from) || !/^\d{4}-\d{2}-\d{2}$/.test(clean.to)) return send(res, 400, { error: "কবে থেকে আর কবে পর্যন্ত — দুটো তারিখই দিন" });
        if (clean.to < clean.from) return send(res, 400, { error: "শেষ তারিখ শুরুর তারিখের আগে হতে পারে না" });
        if (clean.noticeTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(clean.noticeTime)) return send(res, 400, { error: "নোটিশ দেখানোর জন্য সঠিক সময় দিন" });
        if (clean.noticeTime && !clean.noticeFrom) return send(res, 400, { error: "নোটিশ দেখানোর সময় দিলে তারিখও দিন" });
        if (clean.noticeFrom) {
          const date = new Date(clean.noticeFrom + "T00:00:00Z");
          if (!/^\d{4}-\d{2}-\d{2}$/.test(clean.noticeFrom) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== clean.noticeFrom) return send(res, 400, { error: "নোটিশ দেখানোর জন্য সঠিক তারিখ দিন" });
          if (clean.noticeFrom > clean.to) return send(res, 400, { error: "নোটিশ দেখানোর তারিখ বন্ধের শেষ দিনের পরে হতে পারে না" });
        }
      }
      if (col === "exams") {
        if (!clean.title) return send(res, 400, { error: "পরীক্ষার নাম লিখুন" });
        if (EC.sameNameExam(db.exams, clean, id)) return send(res, 400, { error: `"${clean.title}" নামে এই সেশনে আগেই একটা পরীক্ষা আছে — অন্য নাম দিন` });
        if (!clean.subjects.length) return send(res, 400, { error: "কমপক্ষে একটি বিষয় আর তার পূর্ণমান দিন" });
        if (!clean.studentIds.length) return send(res, 400, { error: "কমপক্ষে একজন পরীক্ষার্থী নির্বাচন করুন" });
      }
      if (col === "quizzes") {
        if (!clean.title) return send(res, 400, { error: "কুইজের নাম লিখুন" });
        if (clean.session && !db.sessions.some((s) => s.name === clean.session)) return send(res, 400, { error: "সেশন বেছে নিন" });
        if (clean.live && !clean.questions.length) return send(res, 400, { error: "প্রশ্ন ছাড়া কুইজ চালু করা যাবে না" });
        if (clean.announce && !clean.opensAt) return send(res, 400, { error: "ঘোষণা দিতে হলে কুইজ কবে খুলবে — তারিখ ও সময় দিন" });
        if (clean.opensAt && clean.closesAt && clean.closesAt <= clean.opensAt) return send(res, 400, { error: "বন্ধের সময় খোলার সময়ের পরে হতে হবে" });
      }
      if (col === "homework") {
        if (!clean.title) return send(res, 400, { error: "কী কাজ / কোন পড়া — শিরোনাম লিখুন" });
        if (clean.session && !db.sessions.some((s) => s.name === clean.session)) return send(res, 400, { error: "সেশন বেছে নিন" });
        if (clean.dueDate && clean.dueDate < clean.givenDate) return send(res, 400, { error: "জমার তারিখ দেওয়ার তারিখের আগে হতে পারে না" });
      }
      if (col === "docs") {
        if (!db.exams.some((e) => e.id === clean.examId)) return send(res, 400, { error: "কোন পরীক্ষার ডকুমেন্ট — বেছে নিন" });
        if (!id && !clean.url) return send(res, 400, { error: "লিংক দিন (http… দিয়ে শুরু)" });
        if (clean.category === "script" && !clean.studentId) return send(res, 400, { error: "কোন শিক্ষার্থীর খাতা — বেছে নিন" });
        if (!clean.title) clean.title = clean.kind === "youtube" ? "YouTube ভিডিও" : "লিংক";
      }
      if (col === "payments") {
        if (id) return send(res, 400, { error: "পেমেন্ট বদলাতে তালিকার \"সম্পাদনা\" বোতাম ব্যবহার করুন (কারণ ও ইতিহাস সহ সংরক্ষিত হয়)" });
        if (!db.students.some((s) => s.id === clean.studentId)) return send(res, 400, { error: "শিক্ষার্থী বেছে নিন" });
        if (!(clean.amount > 0 || (clean.amount === 0 && clean.discount > 0))) return send(res, 400, { error: "টাকার পরিমাণ বা ছাড় দিন" });
      }
      if (col === "achievers" && !clean.name) return send(res, 400, { error: "শিক্ষার্থীর নাম লিখুন" });
      if(col==="books" && clean.orderStage==="preorder" && !(clean.preorderPrice>0 && clean.preorderPrice<clean.price))return send(res,400,{error:"প্রি-অর্ডারের দাম নিয়মিত দামের চেয়ে কম দিন"});
      if (col === "books" && !clean.title) return send(res, 400, { error: "বই / শিটের নাম লিখুন" });
      if (col === "faqs" && (!clean.q || !clean.a)) return send(res, 400, { error: "প্রশ্ন আর উত্তর দুটোই লিখুন" });
      if (col === "freeClasses" && !clean.title) return send(res, 400, { error: "ক্লাসের নাম লিখুন" });
      if (col === "onlineCourses") {
        if (!clean.title) return send(res, 400, { error: "কোর্সের নাম লিখুন" });
        // আগে আপলোড করা ভিডিও ধরে রাখা; যে ক্লাস বাদ গেল তার ভিডিও ফাইল মুছে ফেলা
        const old = id && db.onlineCourses.find((x) => x.id === id);
        if (old) {
          const prev = new Map((old.lessons || []).map((l) => [l.id, l]));
          clean.lessons.forEach((l) => { const o = prev.get(l.id); if (o && o.file) l.file = o.file; });
          for (const o of old.lessons || []) if (!clean.lessons.some((l) => l.id === o.id)) dropFile(videoPath(lessonKey(old, o), o.file));
        }
      }
      if (col === "learners") {
        if (clean.pin === undefined) delete clean.pin;
        if (!/^01\d{9}$/.test(clean.phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন" });
        if (db.learners.some((x) => x.phone === clean.phone && x.id !== id)) return send(res, 400, { error: "এই মোবাইলে আরেকটা অ্যাকাউন্ট আছে" });
        if (!id) return send(res, 400, { error: "শিক্ষার্থী ওয়েবসাইটের ভর্তির ফর্ম থেকে যোগ হয়" });
      }
      if (col === "talentHunts") {
        if (!clean.title) return send(res, 400, { error: "ট্যালেন্ট হান্টের নাম লিখুন" });
        if (!clean.subjects.length) return send(res, 400, { error: "কমপক্ষে একটি বিষয় আর তার পূর্ণমান দিন" });
        if (!/^\d{2}$/.test(clean.code) && !(id && huntById(id)?.code===clean.code)) return send(res,400,{error:"রোলের শুরুতে ২ সংখ্যার কোড দিন—যেমন 27 বা 28"});
        if (!clean.sessions.length && !(id && !talentSessions(huntById(id)).length)) return send(res,400,{error:"কমপক্ষে একটি সেশন বেছে নিন"});
        const old = id && huntById(id);
        if (old && old.code !== clean.code && regsOf(id).length) return send(res, 400, { error: "রেজিস্ট্রেশন হয়ে যাওয়ার পর কোড বদলানো যায় না (রোল বদলে যাবে)" });
      }
      if (col === "thRegs") {
        if (!clean.name) return send(res, 400, { error: "নাম লিখুন" });
        if (clean.phone && !/^01\d{9}$/.test(clean.phone)) return send(res, 400, { error: "মোবাইল নম্বর ঠিক নেই" });
        if (!id) {
          const h = huntById(str(b.huntId, 60));
          if (!h) return send(res, 400, { error: "কোন ট্যালেন্ট হান্ট — বেছে নিন" });
          if (clean.phone && regsOf(h.id).some((r) => r.phone === clean.phone)) return send(res, 400, { error: "এই মোবাইলে আগেই রেজিস্ট্রেশন আছে" });
          let item;try{item=addReg(h,clean,"manual");}catch(error){return send(res,400,{error:error.message});}
          if (clean.phone) upsertLead({ name: clean.name, phone: clean.phone, batch: clean.klass, institution: clean.college, course: clean.course }, { type: "talent", ref: item.id, campaign: h.title });
          saveDb();
          return send(res, 200, { ok: true, item });
        }
      }
      if (col === "leads") {
        if (!clean.name) return send(res, 400, { error: "শিক্ষার্থীর নাম লিখুন" });
        if (!/^01\d{9}$/.test(clean.phone)) return send(res, 400, { error: "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ সংখ্যা)" });
        if (clean.guardianPhone && !/^01\d{9}$/.test(clean.guardianPhone)) return send(res, 400, { error: "অভিভাবকের মোবাইল নম্বর ঠিক নেই" });
        const dup = db.leads.find((l) => l.phone === clean.phone && l.id !== id);
        if (dup) return send(res, 400, { error: `এই মোবাইলে আগেই আছে — ${dup.leadNo} ${dup.name}` });
        if (!id) {
          const item = { id: uid("lea"), leadNo: nextLeadNo(), ...clean, sources: [cleanSource(b.source)], createdAt: new Date().toISOString() };
          db.leads.push(item); saveDb();
          return send(res, 200, { ok: true, item });
        }
      }
      if (["courses", "batches", "exams", "notices", "teachers"].includes(col)) {
        const key = { courses: "name", batches: "name", exams: "title", notices: "title", teachers: "name" }[col];
        if (!clean[key]) return send(res, 400, { error: "নাম/শিরোনাম দিন" });
      }
      if (id) {
        const item = list.find((x) => x.id === id);
        if (!item) return send(res, 404, { error: "পাওয়া যায়নি" });
        if (col === "enrollments") { clean.discount = Math.min(Math.max(0, clean.discount), num(item.fee)); if (!clean.startDate) delete clean.startDate; }
        const startChanged = col === "enrollments" && clean.startDate && clean.startDate !== item.startDate;
        const admissionChanged = col === "students" && clean.admissionDate !== item.admissionDate;
        const previousContact = col === "students" ? { ...item } : null;
        Object.assign(item, clean, { updatedAt: new Date().toISOString() });
        if (startChanged) setFirstMonth(item); // শুরুর তারিখ বদলালে প্রথম মাসের ক্লাস আবার গোনা
        if (admissionChanged) for (const enrollment of db.enrollments.filter(e => e.studentId === item.id && e.admissionLinked)) { enrollment.startDate = item.admissionDate; setFirstMonth(enrollment); }
        if (col === "onlineApps" && item.status === "approved") { const had = item.studentId, st = admitOnline(item); if (st && !had && autoSmsOn("admission")) await smsStudentLogin(st,true); } // অনলাইন মডিউলে ভর্তি নিশ্চিত → আইডি + PIN, SMS-এ
        if (col === "quizzes") syncQuizNotice(item);
        if (col === "exams" && Object.keys(item.published || {}).length) syncResultNotice(item);
        if (col === "ebooks") ebookSyncBuyers(item);
        saveDb();
        return send(res, 200, { ok: true, item });
      }
      const item = { id: col === "sessions" ? clean.name : uid(col.slice(0, 3)), ...(col === "students" ? { status: "active", note: "" } : {}), ...(col === "homework" ? { checks: {} } : {}), ...(col === "quizzes" ? { attempts: {} } : {}), ...(col === "books" ? { stock: 0 } : {}), ...clean, createdAt: new Date().toISOString() };
      if (col === "payments") {
        item.receiptNo = nextReceiptNo();
        if (item.amount > 0) item.receiptToken = receiptToken();
      }
      list.push(item);
      if (col === "quizzes") syncQuizNotice(item);
      if (col === "ebooks") ebookSyncBuyers(item);
      saveDb();
      if (col === "payments") inBackground(notifyPaymentReceipts([item]), "পেমেন্টের SMS");
      return send(res, 200, { ok: true, item });
    }
  }
  return send(res, 404, { error: "পাওয়া যায়নি" });
}

function repairHsc27FullCourseFee() {
  const key = "hsc27-full-course-session-fee-20261206";
  if (db.meta?.repairs?.[key]) return false;
  const courses = db.courses.filter(c => c.feeType === "once" && c.mode !== "online" && String(c.name || "").replace(/\s/g, "") === "আইসিটিফুলকোর্স");
  if (!courses.length) return false;
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-hsc27-full-fee-${Date.now()}.json`));
  try {
    let count = 0;
    for (const course of courses) {
      course.sessionFees = { ...(course.sessionFees || {}), "HSC-27":4200 };
      for (const e of db.enrollments.filter(e => e.courseId === course.id && num(e.fee) === 5000 && db.students.some(s => s.id === e.studentId && s.session === "HSC-27"))) {
        const oldNet = Math.max(0, num(e.fee) - num(e.discount));
        e.feeCorrectionHistory = [...(e.feeCorrectionHistory || []), { fee:e.fee, discount:e.discount, at:new Date().toISOString(), reason:key }];
        e.fee = 4200; e.discount = Math.max(0, 4200 - oldNet); delete e.discountPct;
        e.updatedAt = new Date().toISOString(); count++;
      }
    }
    db.meta ||= {}; db.meta.repairs ||= {}; db.meta.repairs[key] = { count, at:new Date().toISOString() };
    saveDb(); return true;
  } catch(error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}
repairHsc27FullCourseFee();

function installRegularMonthlyFees() {
  const key = "regular-monthly-fees-202608-202611";
  if (db.meta?.repairs?.[key]) return false;
  const course = db.courses.find(c => c.id === "mod01" && c.feeType === "monthly");
  if (!course || course.monthlyFees?.length) return false;
  const original = JSON.stringify(db);
  fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-monthly-fees-${Date.now()}.json`));
  try {
    course.monthlyFees = [{ from: "2026-08", to: "2026-11", fee: 800 }];
    db.meta ||= {}; db.meta.repairs ||= {};
    db.meta.repairs[key] = { at: new Date().toISOString() };
    saveDb(); console.info("Regular monthly fee schedule installed"); return true;
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}
// একবারের সংস্কার: আগে তৈরি স্বয়ংক্রিয় ফলাফল / কুইজের নোটিশ থেকে "জরুরি" (📌) তুলে দেওয়া। অ্যাডমিন নিজে যেটা জরুরি করেছেন (সাধারণ নোটিশ) সেটা ছোঁয়া হয় না।
function unpinAutoNotices() {
  const key = "auto-notices-unpinned-202611";
  if (db.meta?.repairs?.[key]) return false;
  const auto = (db.notices || []).filter((n) => (n.resultExamId || n.quizId) && n.important);
  const original = JSON.stringify(db);
  try {
    if (auto.length) fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-unpin-notices-${Date.now()}.json`));
    for (const n of auto) n.important = false;
    db.meta ||= {}; db.meta.repairs ||= {};
    db.meta.repairs[key] = { at: new Date().toISOString(), count: auto.length };
    saveDb(); if (auto.length) console.info(`Auto notices unpinned: ${auto.length}`); return true;
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}
repairConfirmedAdmissionStart();
renumberStudentsByAdmission();
installRegularMonthlyFees();

// একবারের সাফাই: যে ছাত্র আর নেই তার পড়ে-থাকা ভর্তি-সংযুক্তি। আগে ডেটার ব্যাকআপ, ফাইলগুলোও ব্যাকআপ ফোল্ডারে কপি।
function dropOrphanAdmissionFiles() {
  const key = "orphan-admission-files-202611";
  if (db.meta?.repairs?.[key]) return false;
  const ids = new Set((db.students || []).map((s) => s.id));
  const orphans = (db.admissionAttachments || []).filter((item) => !ids.has(item.studentId));
  const original = JSON.stringify(db);
  try {
    if (orphans.length) {
      const stamp = Date.now();
      fs.copyFileSync(DB_FILE, path.join(BACKUPS, `before-orphan-admission-files-${stamp}.json`));
      for (const item of orphans) {
        const file = path.join(ADMISSION_FILES, item.id + item.ext);
        try { if (fs.existsSync(file)) { fs.copyFileSync(file, path.join(BACKUPS, `orphan-${stamp}-${item.id}${item.ext}`)); fs.unlinkSync(file); } } catch {}
      }
      db.admissionAttachments = db.admissionAttachments.filter((item) => ids.has(item.studentId));
    }
    db.meta ||= {}; db.meta.repairs ||= {};
    db.meta.repairs[key] = { at: new Date().toISOString(), count: orphans.length };
    saveDb(); if (orphans.length) console.info(`Orphan admission files removed: ${orphans.length}`); return true;
  } catch (error) { db = JSON.parse(original); writeJsonAtomic(DB_FILE, db); throw error; }
}
dropOrphanAdmissionFiles();
unpinAutoNotices();

// ---------- ফাইল পরিবেশন ----------
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm", ".mp4": "video/mp4", ".webm": "video/webm",
};
const ROUTES = { "/": "/index.html", "/admin": "/admin.html", "/moderator": "/moderator.html", "/student": "/student.html", "/login": "/student.html", "/apply": "/apply.html", "/quiz": "/quiz.html", "/talent-hunt": "/talent.html", "/courses": "/learn.html", "/course": "/learn.html", "/free-classes": "/learn.html", "/module": "/module.html", "/online-apply": "/online-apply.html", "/admission": "/admission.html", "/daily": "/daily.html", "/books": "/books.html" };

function serveStatic(req, res, url) {
  if (url.pathname === "/learn" || url.pathname === "/learn/") { res.writeHead(302, { Location: "/free-classes" + url.search }); return res.end(); }
  const rel = ROUTES[url.pathname] || decodeURIComponent(url.pathname);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("পাওয়া যায়নি"); }
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    // ভিডিওর জন্য অংশবিশেষ পাঠানো (Range) — ব্রাউজার লুপ / সামনে-পিছনে করতে পারে
    const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (rg && type.startsWith("video/")) {
      const start = rg[1] ? Number(rg[1]) : Math.max(0, st.size - Number(rg[2])), end = rg[1] && rg[2] ? Math.min(Number(rg[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Cache-Control": "no-cache" });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache", ...(type.startsWith("video/") ? { "Accept-Ranges": "bytes", "Content-Length": st.size } : {}) });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin"); // অন্য সাইট শুধু ডোমেইন পায় — YouTube এমবেডের জন্য দরকার (না পেলে Error 153)
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: "সার্ভারে সমস্যা হয়েছে" });
  }
});

syncPauses(); setInterval(syncPauses, 60e3).unref(); // সামনের তারিখের বন্ধ / চালু সময়মতো কার্যকর

// Panel-only New Year greeting, Bangladesh time; no SMS or public notice.
const NEW_YEAR_START=Date.parse('2027-01-01T00:01:00+06:00'),NEW_YEAR_END=Date.parse('2027-01-02T00:00:00+06:00');
function newYearPanelNotice(student,now=Date.now()){
 if(now<NEW_YEAR_START||now>=NEW_YEAR_END)return null;
 const combined=birthdayToday(student.dob,'2027-01-01'),name=nameBn(student);
 const body=combined?
 'প্রিয় '+name+',\n\nনতুন বছর ও তোমার জন্মদিনের এই বিশেষ দিনে জানাই দ্বিগুণ আনন্দের শুভেচ্ছা।\n\nমহান সৃষ্টিকর্তা তোমাকে সুস্থ রাখুন, জ্ঞান ও প্রজ্ঞায় সমৃদ্ধ করুন এবং জীবনের প্রতিটি ক্ষেত্রে সফলতা দান করুন। একজন মেধাবী, নৈতিক ও মানবিক মানুষ হিসেবে নিজেকে প্রতিষ্ঠিত করো—এই প্রত্যাশা রইল।\n\nতোমার সুন্দর ও উজ্জ্বল ভবিষ্যতের জন্য আন্তরিক শুভকামনা ও ভালোবাসা।\n\n**শুভ জন্মদিন ও শুভ নববর্ষ ২০২৭!** 🎂❤️':
 'প্রিয় '+name+',\n\nনতুন বছর তোমার জীবনে বয়ে আনুক সাফল্য, সমৃদ্ধি ও নতুন সম্ভাবনা। মহান সৃষ্টিকর্তা তোমাকে সুস্থ রাখুন, জ্ঞান ও প্রজ্ঞায় সমৃদ্ধ করুন এবং তোমার স্বপ্ন পূরণের পথ সুগম করুন।\n\nএকজন মেধাবী, নৈতিক ও মানবিক মানুষ হিসেবে নিজেকে প্রতিষ্ঠিত করো এই প্রত্যাশা রইল।\n\nতোমার উজ্জ্বল ভবিষ্যতের জন্য আন্তরিক শুভকামনা ও ভালোবাসা।\n\n**Happy New Year 2027!**';
 return {id:'new-year-2027-'+student.id,birthday:true,newYear:true,combined,title:combined?'শুভ জন্মদিন ও শুভ নববর্ষ ২০২৭! 🎂❤️':'Happy New Year 2027! 🎉',body,date:'2027-01-01',until:'2027-01-01',public:false,studentIds:[student.id],important:true};
}
const PANEL_OCCASIONS=[
 {day:'02-14',title:'বিশ্ব ভালোবাসা দিবসের আন্তরিক শুভেচ্ছা। ❤️',icon:'❤️',body:'ভালোবাসা দিবসে তোমার প্রতি রইল আন্তরিক স্নেহ ও শুভকামনা। ভালোবাসা, সম্মান ও মানবিকতায় সমৃদ্ধ হোক তোমার জীবন। মহান সৃষ্টিকর্তা তোমাকে সুস্থ রাখুন এবং তোমার সকল সুন্দর স্বপ্ন পূরণ করুন।\n\n**বিশ্ব ভালোবাসা দিবসের আন্তরিক শুভেচ্ছা।** ❤️'},
 {day:'02-21',title:'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস',icon:'২১',body:'মহান শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবসে সকল ভাষাশহীদের প্রতি জানাই বিনম্র শ্রদ্ধা। মাতৃভাষার প্রতি ভালোবাসা, দেশপ্রেম ও মানবিক মূল্যবোধে সমৃদ্ধ হোক তোমার জীবন।\n\nএকুশের চেতনায় তোমার জ্ঞান, মনন ও ব্যক্তিত্ব বিকশিত হোক এই প্রত্যাশা রইল।\n\n**মহান একুশে ফেব্রুয়ারিতে রইল আন্তরিক শুভকামনা।**'},
 {day:'03-26',title:'মহান স্বাধীনতা দিবসের আন্তরিক শুভেচ্ছা।',icon:'🇧🇩',body:'মহান স্বাধীনতা দিবসে স্বাধীনতার জন্য আত্মত্যাগকারী সকল বীর শহীদের প্রতি জানাই গভীর শ্রদ্ধা।\n\nমুক্তিযুদ্ধের চেতনা, দেশপ্রেম ও মানবিক মূল্যবোধে অনুপ্রাণিত হয়ে একজন আদর্শ ও দায়িত্বশীল নাগরিক হিসেবে নিজেকে প্রতিষ্ঠিত করো এই প্রত্যাশা রইল।\n\n**মহান স্বাধীনতা দিবসের আন্তরিক শুভেচ্ছা।**'},
 {day:'04-14',title:'শুভ বাংলা নববর্ষ ১৪৩৪। 🌸',icon:'🌸',body:'বাংলা নববর্ষ তোমার জীবনে বয়ে আনুক সুখ, শান্তি, সমৃদ্ধি ও নতুন সম্ভাবনা। অতীতের সকল গ্লানি ভুলে নতুন উদ্যমে এগিয়ে যাও তোমার স্বপ্ন পূরণের পথে।\n\nমহান সৃষ্টিকর্তা তোমাকে সুস্থ রাখুন এবং জীবনের প্রতিটি ক্ষেত্রে সফলতা দান করুন।\n\n**শুভ বাংলা নববর্ষ ১৪৩৪।** 🌸'},
 {day:'12-16',title:'মহান বিজয় দিবসের আন্তরিক শুভেচ্ছা।',icon:'🇧🇩',body:'মহান বিজয় দিবসে দেশের স্বাধীনতার জন্য আত্মত্যাগকারী সকল বীর শহীদ ও মুক্তিযোদ্ধার প্রতি জানাই গভীর শ্রদ্ধা।\n\nবিজয়ের চেতনায় অনুপ্রাণিত হয়ে জ্ঞান, সততা ও দেশপ্রেমে সমৃদ্ধ একজন আদর্শ নাগরিক হিসেবে নিজেকে প্রতিষ্ঠিত করো এই প্রত্যাশা রইল।\n\n**মহান বিজয় দিবসের আন্তরিক শুভেচ্ছা।**'},
 {day:'mothers-day',title:'বিশ্ব মা দিবসের আন্তরিক শুভেচ্ছা। ❤️',icon:'❤️',showDate:true,body:'বিশ্ব মা দিবসে পৃথিবীর সকল মায়ের প্রতি রইল গভীর শ্রদ্ধা ও ভালোবাসা। মায়ের ত্যাগ, ভালোবাসা ও অবদানকে সর্বদা সম্মান করো। তোমার সাফল্য ও সুন্দর আচরণই হোক মায়ের শ্রেষ্ঠ প্রাপ্তি।\n\nমহান সৃষ্টিকর্তা সকল মাকে সুস্থ ও ভালো রাখুন।\n\n**বিশ্ব মা দিবসের আন্তরিক শুভেচ্ছা।** ❤️'},
 {day:'fathers-day',title:'বিশ্ব বাবা দিবসের আন্তরিক শুভেচ্ছা। ❤️',icon:'❤️',showDate:true,body:'বিশ্ব বাবা দিবসে পৃথিবীর সকল বাবার প্রতি রইল গভীর শ্রদ্ধা ও ভালোবাসা। বাবার নিঃস্বার্থ ত্যাগ, পরিশ্রম ও ভালোবাসাকে সর্বদা সম্মান করো। তোমার সাফল্য ও সুন্দর আচরণই হোক বাবার গর্বের কারণ।\n\nমহান সৃষ্টিকর্তা সকল বাবাকে সুস্থ ও ভালো রাখুন।\n\n**বিশ্ব বাবা দিবসের আন্তরিক শুভেচ্ছা।** ❤️'}
];
function panelOccasionDay(rule,year){
 if(!['mothers-day','fathers-day'].includes(rule.day))return rule.day;
 const month=rule.day==='mothers-day'?4:5,week=rule.day==='mothers-day'?2:3;
 const firstSunday=1+(7-new Date(Date.UTC(year,month,1)).getUTCDay())%7;
 return String(month+1).padStart(2,'0')+'-'+String(firstSunday+7*(week-1)).padStart(2,'0');
}
function occasionPanelNotice(student,now=Date.now()){
 const date=new Date(now+6*3600000).toISOString().slice(0,10),rule=PANEL_OCCASIONS.find(r=>panelOccasionDay(r,Number(date.slice(0,4)))===date.slice(5));
 if(!rule||now<Date.parse(date+'T00:01:00+06:00'))return null;
 return {id:'occasion-'+date+'-'+student.id,occasion:true,occasionDay:rule.day,title:rule.title,icon:rule.icon,occasionDate:rule.showDate?new Date(date+'T12:00:00+06:00').toLocaleDateString('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric',weekday:'long'}):'',body:'প্রিয় '+nameBn(student)+',\n\n'+rule.body,date,until:date,public:false,studentIds:[student.id],important:true};
}
function panelGreetingSchedule(now=Date.now()){
 const year=new Date(now+6*3600000).getUTCFullYear(),boundaries=[NEW_YEAR_START,NEW_YEAR_END];
 for(const y of [year,year+1])for(const rule of PANEL_OCCASIONS){const date=y+'-'+panelOccasionDay(rule,y);boundaries.push(Date.parse(date+'T00:01:00+06:00'),Date.parse(date+'T00:00:00+06:00')+86400000);}
 return {now,boundaries:boundaries.filter(time=>time>now).sort((a,b)=>a-b)};
}
function panelNotices(student,now=Date.now()){
 const greeting=newYearPanelNotice(student,now);
 const notices=activeNotices(false).filter(n=>n.studentIds?n.studentIds.includes(student.id):(!(n.batchIds||[]).length&&!(n.sessions||[]).length)||(n.batchIds||[]).includes(student.batchId)||(n.sessions||[]).includes(student.session));
 const occasion=occasionPanelNotice(student,now);
 return [...(occasion?[occasion]:[]),...(greeting?[greeting,...notices.filter(n=>!n.birthday)]:notices)];
}
// ---------- জন্মদিনের শুভেচ্ছা ----------
// প্রতিদিন রাত ১২:০১-এ, জন্মদিন আজ এমন সক্রিয় ও নিষ্ক্রিয় শিক্ষার্থীকে: নিজের নোটিশে আর SMS-এ — বছরে একবারই (সার্ভার দেরিতে চালু হলেও সেদিনই যায়)
const BIRTHDAY_BODY = "Wishing you happiness, success, and a wonderful year ahead. Keep learning, keep smiling, and keep moving toward your dreams.\n\nBest wishes,\nMd Shahin Miah (Mentor-ICT)";
const firstName = (s) => { const en = str(s.nameEn, 120).split(/[\s.]+/).filter((w) => w && !/^(md|mohammad|mohammed|muhammad|mohammod|mst|mosammat|mosammad|most|mrs?|miss|ms)$/i.test(w)); return en[0] || s.nameEn || s.name || ""; };
// প্যানেলের জন্মদিনের নোটিশ: শুভেচ্ছা বাংলায়, শিক্ষার্থীর পুরো বাংলা নামে (SMS ইংরেজিতেই থাকে — বাংলা অক্ষরে SMS-এর খরচ বেশি)
const BIRTHDAY_BODY_BN = "তোমার জীবনের প্রতিটি দিন আনন্দ, সাফল্য ও সুন্দর মুহূর্তে ভরে উঠুক। তোমার স্বপ্নগুলো হোক আরও বড়, আর সেই স্বপ্ন পূরণের পথে প্রতিটি পদক্ষেপ হোক আত্মবিশ্বাস ও দৃঢ়তায় পরিপূর্ণ। সবসময় শেখার আগ্রহ ধরে রেখো, নিজের ওপর বিশ্বাস রেখো এবং হাসিমুখে এগিয়ে চলো তোমার কাঙ্ক্ষিত লক্ষ্যের দিকে।\n\nএকজন শিক্ষক হিসেবে তোমার সুন্দর ভবিষ্যৎ, সুস্বাস্থ্য ও উজ্জ্বল সাফল্য কামনা করি। জীবনে অনেক বড় হও, একজন ভালো মানুষ হও এটাই আমার প্রত্যাশা।\n\nঅনেক অনেক দোয়া, ভালোবাসা ও শুভকামনা রইল। ❤️\n\nশুভেচ্ছান্তে,\nমো. শাহিন মিয়া\nতোমার আইসিটি শিক্ষক ও মেন্টর\nShahin’s ICT Care";
const BIRTHDAY_BODIES_OLD = [BIRTHDAY_BODY, "তোমার জন্মদিনে অনেক অনেক শুভেচ্ছা ও ভালোবাসা। তুমি সুখী হও, সফল হও — সামনের বছরটা হোক আনন্দ আর নতুন অর্জনে ভরা। পড়াশোনা চালিয়ে যাও, স্বপ্নের পথে এগিয়ে যাও।\n\nশুভেচ্ছান্তে,\nমো. শাহিন মিয়া (মেন্টর — আইসিটি)", "তোমার জীবনের প্রতিটি দিন আনন্দ, সাফল্য ও সুন্দর মুহূর্তে ভরে উঠুক। তোমার স্বপ্নগুলো হোক আরও বড়, আর সেই স্বপ্ন পূরণের পথে প্রতিটি পদক্ষেপ হোক আত্মবিশ্বাস ও দৃঢ়তায় পরিপূর্ণ।\n\nসবসময় শেখার আগ্রহ ধরে রেখো, নিজের ওপর বিশ্বাস রেখো এবং হাসিমুখে এগিয়ে চলো তোমার কাঙ্ক্ষিত লক্ষ্যের দিকে।\n\nএকজন শিক্ষক হিসেবে তোমার সুন্দর ভবিষ্যৎ, সুস্বাস্থ্য ও উজ্জ্বল সাফল্য কামনা করি। জীবনে অনেক বড় হও, একজন ভালো মানুষ হও—এটাই আমার প্রত্যাশা।\n\nঅনেক অনেক দোয়া, ভালোবাসা ও শুভকামনা রইল। ❤️\n\nশুভেচ্ছান্তে,\nমো. শাহিন মিয়া\nতোমার আইসিটি শিক্ষক ও মেন্টর\nShahin’s ICT Care"]; // আগের সংস্করণের লেখা (ইংরেজি আর আগের দুটো বাংলা) — এগুলো দিয়ে বানানো নোটিশ নতুন লেখায় বদলে যায়
const nameBn = (s) => str(s.name, 120) || firstName(s);
const birthdayTitle = (s) => `শুভ জন্মদিন, ${nameBn(s)}! 🎉💖`;
const birthdayToday = (dob, day) => { const md = String(dob || "").slice(5), now = day.slice(5), y = Number(day.slice(0, 4)); return /^\d{4}-\d{2}-\d{2}$/.test(dob || "") && (md === now || (md === "02-29" && now === "02-28" && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)))); };
async function sendBirthdays() {
  const clock = new Date(); if (clock.getHours() === 0 && clock.getMinutes() < 1) return; // ১২:০১ থেকে
  const day = today(), year = day.slice(0, 4), list = db.students.filter((s) => s.lastBirthday !== year && birthdayToday(s.dob, day));
  const smsList = db.students.filter(s=>birthdayToday(s.dob,day) && (s.lastBirthdaySms ?? s.lastBirthday) !== year);
  const stale = db.notices.filter((n) => n.birthday && n.until < day);
  // আগের (ইংরেজি) জন্মদিনের নোটিশ থাকলে প্যানেলের জন্য বাংলা নাম আর বাংলা শুভেচ্ছায় বদলে দেওয়া — সেদিনের জন্যই, নতুন করে পাঠানো হয় না
  let upgraded = false;
  for (const n of db.notices) if (n.birthday && BIRTHDAY_BODIES_OLD.includes(n.body) && (n.studentIds || []).length === 1) { const st = db.students.find((x) => x.id === n.studentIds[0]); if (st) { n.title = birthdayTitle(st); n.body = BIRTHDAY_BODY_BN; upgraded = true; } }
  if (upgraded) saveDb();
  if (!list.length && !stale.length && !smsList.length) return;
  db.notices = db.notices.filter((n) => !stale.includes(n)); // আগের দিনের শুভেচ্ছা নোটিশ রাখার দরকার নেই
  for (const s of list) {
    const title = birthdayTitle(s);
    if (s.lastBirthdaySms === undefined) s.lastBirthdaySms = s.lastBirthday || "";
    s.lastBirthday = year; // আগে চিহ্ন, যাতে পরের মিনিটের চেকে আবার না যায়
    db.notices.push({ id: uid("not"), birthday: true, studentIds: [s.id], title, body: BIRTHDAY_BODY_BN, date: day, until: day, public: false, important: true, createdAt: new Date().toISOString() });
  }
  saveDb();
  if (!autoSmsWindow("birthday",clock.getHours())) return;
  for (const s of smsList) {
    const phone = [s.phone, s.guardianPhone].map(phoneOf).find((n) => /^01\d{9}$/.test(n));
    if (!autoSmsPhones("birthday",s,[phone]).length) continue;
    if (!autoSmsAllowed("birthday",s)) continue;
    s.lastBirthdaySms=year;
    try { for(const target of autoSmsPhones("birthday",s,[phone])) await sendSms(target,autoSmsText("birthday",s,{"নাম":firstName(s)}), `জন্মদিনের শুভেচ্ছা — ${s.id}`, "Birthday", () => autoSmsAllowed("birthday",s)); }
    catch (e) { console.error("জন্মদিনের SMS:", s.id, e.message); }
  }
  saveDb();
}
const birthdayTick = () => sendBirthdays().catch((e) => console.error("জন্মদিন:", e.message));
birthdayTick(); setInterval(birthdayTick, 60e3).unref();

// ---------- অনুপস্থিতির SMS ----------
// প্রতিদিন সন্ধ্যা ৭টা থেকে রাত ১০টার মধ্যে: আজকের হাজিরায় অনুপস্থিত সক্রিয় শিক্ষার্থীর অভিভাবককে, দিনে একবার (হাজিরা দেরিতে দিলে বা সার্ভার দেরিতে চালু হলে তখনই যায়)
const ABSENT_FROM = 19, ABSENT_UNTIL = 22;
let absentBusy = false;
function absentStudent(day, sid) {
  const student = db.students.find((s) => s.id === sid);
  if (!student?.batchId || student.status === "inactive") return;
  if (db.attendance[day + "|" + student.batchId]?.[sid] !== "A") return;
  const present = Object.entries(db.attendance).some(([key, marks]) => key.startsWith(day + "|") && marks[sid] === "P");
  if (!present) return student;
}

async function sendAbsentSms() {
  const hour = new Date().getHours();
  if (!autoSmsOn("absence") || absentBusy || !autoSmsWindow("absence",hour) || !smsOn()) return;
  const day = today(), sent = (db.absentSent || {})[day] || [], ids = new Set();
  for (const [key, marks] of Object.entries(db.attendance)) if (key.startsWith(day + "|")) for (const [sid, st] of Object.entries(marks)) if (st === "A" && !sent.includes(sid)) ids.add(sid);
  if (!ids.size) return;
  absentBusy = true;
  try {
    const date = new Date(day + "T00:00").toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
    db.absentSent = { [day]: sent }; // আগের দিনগুলোর হিসাব রাখার দরকার নেই
    for (const sid of ids) {
      const s = absentStudent(day, sid);
      if (!autoAbsenceAllowed(s)) continue;
      sent.push(s.id); // আগে চিহ্ন, যাতে পরের মিনিটে আবার না যায়
      const phone = [s.guardianPhone, s.fatherPhone, s.motherPhone].map(phoneOf).find((n) => /^01\d{9}$/.test(n));
      if (!autoSmsPhones("absence",s,[phone]).length) { console.error("অনুপস্থিতির SMS: অভিভাবকের নম্বর নেই", s.id); continue; }
      try { for(const target of autoSmsPhones("absence",s,[phone])) await sendSms(target,autoSmsText("absence",s,{"তারিখ":date}), `অনুপস্থিত — ${s.id}, ${day}`, "Absent", () => autoAbsenceAllowed(absentStudent(day, sid))); }
      catch (e) { console.error("অনুপস্থিতির SMS:", s.id, e.message); }
    }
    saveDb();
  } finally { absentBusy = false; }
}
const absentTick = () => sendAbsentSms().catch((e) => console.error("অনুপস্থিতি:", e.message));
absentTick(); setInterval(absentTick, 60e3).unref();

// ---------- মাস শেষের অগ্রগতির SMS ----------
// মাসের শেষ দিন রাত ৮টা থেকে ১০টার মধ্যে, সক্রিয় শিক্ষার্থীর অভিভাবককে, মাসে একবার
// মোট ক্লাস = উপস্থিত + অনুপস্থিত দিন (ছুটি বাদ); পড়া আর বাড়ির কাজ যাচাইয়ের হিসাবে: করেছে ÷ (করেছে + করেনি), অনুপস্থিত গোনা হয় না
const MONTHLY_FROM = 20, MONTHLY_UNTIL = 22;
const bnNum = (n) => Number(n).toLocaleString("bn-BD", { useGrouping: false });
function monthProgress(s, month) {
  let classes = 0, present = 0, absent = 0;
  for(const row of attendanceFor(s.id))if(row.date.startsWith(month)&&(row.status==="P"||row.status==="A")){classes++;if(row.status==="P")present++;else absent++;}
  const tally = (kind) => { let done = 0, total = 0; for (const h of db.homework) if (h.kind === kind && String(h.dueDate || h.givenDate).startsWith(month)) { const c = (h.checks || {})[s.id]; if (c === "done") { done++; total++; } else if (c === "not") total++; } return { done, total }; };
  return { classes, present, absent, lesson: tally("lesson"), homework: tally("homework") };
}
let monthlyBusy = false;
async function sendMonthlyProgress() {
  const now = new Date(), hour = now.getHours(), tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (!autoSmsOn("progress") || monthlyBusy || tomorrow.getDate() !== 1 || !autoSmsWindow("progress",hour) || !smsOn()) return;
  const month = today().slice(0, 7), sent = (db.monthlySent || {})[month] || [];
  const list = db.students.filter((s) => s.status !== "inactive" && !sent.includes(s.id));
  if (!list.length) return;
  monthlyBusy = true;
  try {
    db.monthlySent = { [month]: sent };
    for (const s of list) {
      if(!autoSmsAllowed("progress",s)) continue;
      sent.push(s.id); // আগে চিহ্ন, যাতে পরের মিনিটে আবার না যায়
      const p = monthProgress(s, month);
      if (!p.classes) continue; // এই মাসে ক্লাসের হিসাব নেই
      const phone = [s.guardianPhone, s.fatherPhone, s.motherPhone].map(phoneOf).find((n) => /^01\d{9}$/.test(n));
      if (!autoSmsPhones("progress",s,[phone]).length) { console.error("অগ্রগতির SMS: অভিভাবকের নম্বর নেই", s.id); continue; }
      const work = p.homework.total ? ` এবং ${bnNum(p.homework.total)}টি বাড়ির কাজের মধ্যে ${bnNum(p.homework.done)}টি সম্পন্ন করেছে` : "";
      try { for(const target of autoSmsPhones("progress",s,[phone])) await sendSms(target, autoSmsText("progress",s,{"মোটক্লাস":bnNum(p.classes),"উপস্থিত":bnNum(p.present),"অনুপস্থিত":bnNum(p.absent),"মোটপড়া":bnNum(p.lesson.total),"পেরেছে":bnNum(p.lesson.done),"মোটকাজ":bnNum(p.homework.total),"কাজকরেছে":bnNum(p.homework.done),"বাড়িরকাজ":work}), `মাসের অগ্রগতি — ${s.id}, ${month}`, "Monthly", () => autoSmsAllowed("progress",s)); }
      catch (e) { console.error("অগ্রগতির SMS:", s.id, e.message); }
    }
    saveDb();
  } finally { monthlyBusy = false; }
}
const monthlyTick = () => sendMonthlyProgress().catch((e) => console.error("মাসের অগ্রগতি:", e.message));
monthlyTick(); setInterval(monthlyTick, 60e3).unref();

// ---------- মাসের ১ তারিখের বকেয়ার SMS ----------
// ১ তারিখ সকাল ১০টা থেকে রাত ১০টার মধ্যে (সার্ভার দেরিতে চালু হলে তখনই), মাসে একবার: যেকোনো মডিউলে (মাসিক, এককালীন, অধ্যায়ভিত্তিক …) বকেয়া আছে এমন শিক্ষার্থী ও অভিভাবকের নম্বরে — পড়া বন্ধ হয়ে গেলেও বকেয়া থাকলে যায়
const FEE_FROM = 10, FEE_UNTIL = 22;
let feeBusy = false;
async function sendFeeDue() {
  const now = new Date(), hour = now.getHours();
  if (!autoSmsOn("dues") || feeBusy || now.getDate() !== autoSmsRule("dues").day || !autoSmsWindow("dues",hour) || !smsOn()) return;
  const month = today().slice(0, 7), sent = (db.feeSent || {})[month] || [];
  const list = db.students.filter((s) => !sent.includes(s.id)); // পড়া বন্ধ হলেও বকেয়া থাকলে যায়
  if (!list.length) return;
  feeBusy = true;
  try {
    db.feeSent = { [month]: sent };
    for (const s of list) {
      if(!autoSmsAllowed("dues",s)) continue;
      sent.push(s.id); // আগে চিহ্ন, যাতে পরের মিনিটে আবার না যায়
      const due = feeSummary(s).balance;
      if (due <= 0) continue;
      const phones = [...new Set([s.phone, s.guardianPhone].map(phoneOf).filter((n) => /^01\d{9}$/.test(n)))];
      if (!autoSmsPhones("dues",s,phones).length) { console.error("বকেয়ার SMS: মোবাইল নম্বর নেই", s.id); continue; }
      const text = `সম্মানিত অভিভাবক, ${s.name}-এর বেতন বাবদ মোট ${Number(due).toLocaleString("bn-BD")} টাকা বকেয়া রয়েছে। অনুগ্রহ করে ৩টি ক্লাসের মধ্যে পরিশোধ করবেন। — Shahin Sir`;
      for (const phone of autoSmsPhones("dues",s,phones)) {
        try { await sendSms(phone, autoSmsText("dues",s,{"বকেয়া":Number(due).toLocaleString("bn-BD")}), `বকেয়া — ${s.id}, ${month}`, "Fee", () => autoSmsAllowed("dues",s)); }
        catch (e) { console.error("বকেয়ার SMS:", s.id, e.message); }
      }
    }
    saveDb();
  } finally { feeBusy = false; }
}
const feeTick = () => sendFeeDue().catch((e) => console.error("বকেয়া:", e.message));
feeTick(); setInterval(feeTick, 60e3).unref();
server.listen(PORT, HOST, () => {
  console.log(`Shahin's ICT Care চালু হয়েছে: http://${HOST}:${PORT}`);
  console.log(`অ্যাডমিন প্যানেল: http://${HOST}:${PORT}/admin`);
  console.log(`শিক্ষার্থী প্যানেল: http://${HOST}:${PORT}/student`);
});
