import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname), src = fs.readFileSync(path.join(ROOT, 'server.mjs'), 'utf8');
// আলাদা ফোল্ডারে আসল সার্ভার চালিয়ে দেখা (ADMIN_LOCK চালু)
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sic-mod-')), PORT = 18000 + Math.floor(Math.random() * 2000), BASE = `http://127.0.0.1:${PORT}`;
let child, admin = '', mod = '', modId = '';
const call = async (p, { method, body, cookie } = {}) => {
  const r = await fetch(BASE + p, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let data = {}; try { data = JSON.parse(text); } catch {}
  return { status: r.status, data, text, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const asMod = (p, o = {}) => call(p, { ...o, cookie: mod }), asAdmin = (p, o = {}) => call(p, { ...o, cookie: admin });
const db = async () => (await asAdmin('/api/admin/db')).data;
test.before(async () => {
  for (const f of ['server.mjs', 'seed.mjs']) fs.copyFileSync(path.join(ROOT, f), path.join(DIR, f));
  fs.cpSync(path.join(ROOT, 'public'), path.join(DIR, 'public'), { recursive: true, filter: (s) => !/\/(fonts|images|vendor)$/.test(s) });
  child = spawn(process.execPath, ['server.mjs'], { cwd: DIR, env: { ...process.env, PORT: String(PORT), ADMIN_LOCK: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { await call('/api/mod/status'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  admin = (await call('/api/admin/setup', { body: { pin: '482913', email: 'a@example.com', password: 'longpassword' } })).cookie;
  assert.match(admin, /^sic_admin=/);
});
test.after(() => { child?.kill(); fs.rmSync(DIR, { recursive: true, force: true }); });

test('only the admin can add a moderator; weak or malformed PINs are refused; no hash leaves the server', async () => {
  const body = { name: 'রহিম', phone: '01711111111', pin: '739251' };
  assert.equal((await call('/api/admin/moderators', { body })).status, 401);
  for (const pin of ['123456', '111111', '12', '']) assert.equal((await asAdmin('/api/admin/moderators', { body: { ...body, pin } })).status, 400, pin);
  const r = await asAdmin('/api/admin/moderators', { body }); assert.equal(r.status, 200); modId = r.data.item.id;
  assert.equal((await asAdmin('/api/admin/moderators', { body })).status, 400);
  for (const p of ['/api/admin/moderators', '/api/admin/db', '/api/admin/backup']) assert.doesNotMatch((await asAdmin(p)).text, /739251|"pinHash"|"salt"/, p);
});
test('login needs the right PIN', async () => {
  assert.equal((await call('/api/mod/db')).status, 401);
  const seen = await asAdmin(`/api/admin/moderators/${modId}/pin`); assert.equal(seen.data.pin, '739251'); assert.equal((await call(`/api/admin/moderators/${modId}/pin`)).status, 401);
  assert.equal((await call('/api/mod/login', { body: { phone: '01711111111', pin: '739252' } })).status, 401);
  const r = await call('/api/mod/login', { body: { phone: '০১৭১১১১১১১১', pin: '739251' } }); assert.equal(r.status, 200); mod = r.cookie; assert.match(mod, /^sic_mod=/);
});
test('a moderator cookie opens nothing under /api/admin, even renamed', async () => {
  const routes = [...new Set([...src.matchAll(/p ?=== ?["'](\/api\/admin\/[^"']+)["']/g)].map((x) => x[1]))].filter((p) => !/\/(status|setup|pin|login|logout|security\/verify)$/.test(p));
  assert.ok(routes.length > 40);
  for (const p of [...routes, '/api/admin/moderators', `/api/admin/moderators/${modId}`, '/api/admin/c/payments', '/api/admin/c/students/270001', '/api/admin/photo/s/270001', '/api/admin/books/sales/x/pay', '/api/admin/books/bookings'])
    for (const cookie of [mod, mod.replace('sic_mod', 'sic_admin')]) for (const o of [{}, { body: {} }, { method: 'DELETE' }]) assert.equal((await call(p, { ...o, cookie })).status, 401, p);
});
test('every other moderator address is refused', async () => {
  for (const p of ['books/stock', 'books/settings', 'books/sales/x', 'books/sales/x/change-return', 'students', 'student/270001', 'payments', 'call-sms', 'due-sms', 'students/270001/pause', 'c/books', 'settings'])
    for (const o of [{ body: {} }, { method: 'DELETE' }, { method: 'PUT' }]) assert.ok([403, 404].includes((await asMod('/api/mod/' + p, o)).status), p);
});
test('the data sent has no PIN, collection totals, settings or book cost', async () => {
  const r = await asMod('/api/mod/db'); assert.equal(r.status, 200);
  const s = r.data.students[0]; assert.ok(r.data.students.length);
  for (const k of ['pin', 'address', 'birthDate', 'enrollments']) assert.ok(!(k in s), k);
  assert.ok(r.data.students.every((x) => x.status !== 'inactive' && !('items' in x.fees)));
  assert.deepEqual(Object.keys(r.data.settings).filter((k) => !['name', 'shortName', 'nameBn', 'phone', 'address', 'email'].includes(k)), []);
  assert.ok(Array.isArray(r.data.bookSales) && Array.isArray(r.data.bookMoves) && Array.isArray(r.data.bookOrders));
  assert.ok([...r.data.books, ...r.data.bookMoves].every((x) => !('cost' in x)));
  assert.ok(r.data.inactiveStudents.every((x) => x.status === 'inactive' && !('pin' in x)));
  for (const k of ['enrollments', 'exams', 'leads', 'applications', 'quizGuests', 'onlineApps']) assert.ok(!(k in r.data), k);
});
test('calls are saved with the moderator name; studies cannot be stopped; others\' records stay', async () => {
  const sid = (await asMod('/api/mod/db')).data.students[0].id, date = new Date().toISOString().slice(0, 10);
  const a = await asMod('/api/mod/absence-call', { body: { studentId: sid, date, status: 'talked', reason: 'আর পড়বে না', stopStudying: true } });
  assert.equal(a.data.item.by, 'রহিম');
  let d = await db(); assert.notEqual(d.students.find((x) => x.id === sid).status, 'inactive');
  assert.equal((await asMod('/api/mod/due-call', { body: { studentId: sid, status: 'later', followUp: '2030-01-01', note: 'x' } })).data.item.by, 'রহিম');
  await asAdmin('/api/admin/due-call', { body: { studentId: sid, status: 'talked' } });
  assert.equal((await asMod('/api/mod/due-call', { body: { studentId: sid, status: '' } })).status, 403);
  d = await db(); assert.equal(d.dueCalls[sid].status, 'talked');
});
test('a sale uses the list price and today; discount, free, price and date from the moderator are ignored', async () => {
  const book = (await asAdmin('/api/admin/c/books', { body: { title: 'ICT', kind: 'book', price: 200, active: true } })).data.item;
  await asAdmin('/api/admin/books/stock', { body: { bookId: book.id, qty: 5 } });
  const r = await asMod('/api/mod/books/sale', { body: { buyerType: 'outside', name: 'ক্রেতা', phone: '01722222222', items: [{ bookId: book.id, qty: 2, price: 1 }], paid: 500, discount: 300, free: true, delivery: 50, date: '2020-01-01' } });
  assert.equal(r.status, 200, r.text); const s = r.data.item;
  assert.deepEqual([s.total, s.discount, s.free, s.delivery, s.payments[0].amount, s.soldBy, s.changeHeld], [400, 0, false, 0, 400, 'রহিম', undefined]);
  assert.notEqual(s.date, '2020-01-01');
  assert.equal((await db()).books.find((b) => b.id === book.id).stock, 3);
  // বুকিং: শুধু বই দেওয়া যায়
  const bk = (await asAdmin('/api/admin/books/bookings', { body: { name: 'করিম', phone: '01733333333', items: [{ bookId: book.id, qty: 1, price: 150 }], advance: 100 } })).data.item;
  for (const action of ['edit', 'cancel', 'refund', 'resendSms', '']) assert.equal((await asMod(`/api/mod/books/bookings/${bk.id}`, { body: { action, reason: 'x', revision: 0, items: [{ bookId: book.id, qty: 1, price: 1 }] } })).status, 403, action);
  const dl = await asMod(`/api/mod/books/bookings/${bk.id}`, { body: { action: 'deliver', amount: 50 } }); assert.equal(dl.status, 200, dl.text);
  assert.deepEqual([dl.data.item.status, dl.data.item.deliveredBy, dl.data.sale.total, dl.data.sale.soldBy], ['delivered', 'রহিম', 150, 'রহিম']);
  assert.equal((await asMod(`/api/mod/books/bookings/${bk.id}`, { body: { action: 'deliver' } })).status, 400);
  assert.equal((await db()).books.find((b) => b.id === book.id).stock, 2);
});
test('stock, bookings, orders: a moderator can sell, collect and hand over, never edit, cancel or refund', async () => {
  const book = (await asAdmin('/api/admin/c/books', { body: { title: 'Sheet', kind: 'sheet', price: 100, cost: 40, active: true, online: true } })).data.item;
  await asAdmin('/api/admin/books/stock', { body: { bookId: book.id, qty: 10, cost: 400 } });
  assert.ok(!('cost' in (await asMod('/api/mod/db')).data.books.find((b) => b.id === book.id)));
  // বাকি রেখে বিক্রি, পরে জমা: তারিখ আজ, বেশি নয়
  const sale = (await asMod('/api/mod/books/sale', { body: { buyerType: 'outside', name: 'ক', items: [{ bookId: book.id, qty: 1 }], paid: 30 } })).data.item;
  assert.equal((await asMod(`/api/mod/books/sales/${sale.id}/pay`, { body: { amount: 71 } })).status, 400);
  const paid = (await asMod(`/api/mod/books/sales/${sale.id}/pay`, { body: { amount: 70, date: '2020-01-01' } })).data.item;
  assert.equal(paid.payments[1].by, 'রহিম'); assert.notEqual(paid.payments[1].date, '2020-01-01');
  assert.equal((await asMod(`/api/mod/books/sales/${sale.id}`, { method: 'DELETE' })).status, 403);
  // প্রি-বুকিং: তালিকার দাম, তারিখ আজ
  const bk = (await asMod('/api/mod/books/bookings', { body: { name: 'খ', phone: '01733333333', items: [{ bookId: book.id, qty: 2, price: 1 }], advance: 50, date: '2020-01-01' } })).data.item;
  assert.deepEqual([bk.total, bk.advance, bk.bookedBy], [200, 50, 'রহিম']); assert.notEqual(bk.date, '2020-01-01');
  assert.equal((await asMod(`/api/mod/books/bookings/${bk.id}`, { body: { action: 'ready' } })).data.item.status, 'ready');
  // অনলাইন অর্ডার: বই দিলে বাকি টাকা জমা; বাতিল, ফেরত, যাচাই, আবার খোলা নিষেধ
  const o = await call('/api/books/order', { body: { name: 'গাজী', phone: '01744444444', pickup: true, division: 'ঢাকা', district: 'ঢাকা', items: [{ id: book.id, qty: 1 }], paymentMode: 'cod' } });
  const list = (await db()).bookOrders; if (!list.length) return assert.fail('order not created: ' + o.status + o.text);
  const id = list.at(-1).id;
  for (const action of ['cancel', 'refundPayment', 'verifyPayment', 'rejectPayment', 'reopen', '']) assert.equal((await asMod(`/api/mod/books/orders/${id}`, { body: { action } })).status, 403, action);
  const d = await asMod(`/api/mod/books/orders/${id}`, { body: { action: 'deliver', method: 'বিকাশ', discount: 90 } }); assert.equal(d.status, 200, d.text);
  const done = (await db()).bookSales.find((x) => x.orderId === id);
  assert.deepEqual([d.data.item.status, d.data.item.deliveredBy, done.discount, done.soldBy, done.payments[0].amount, done.payments[0].method], ['delivered', 'রহিম', 0, 'রহিম', 100, 'বিকাশ']);
  assert.equal((await asMod(`/api/mod/books/orders/${id}`, { body: { action: 'ship' } })).status, 400);
});
test('students are view only: list without PINs, one student with PIN, the panel opens by GET alone', async () => {
  const l = await asMod('/api/mod/students'); assert.equal(l.status, 200); assert.doesNotMatch(l.text, /"pin"/);
  const sid = l.data.students[0].id, one = await asMod('/api/mod/student/' + sid), real = (await db()).students.find((x) => x.id === sid);
  assert.equal(one.data.profile.pin, real.pin); assert.equal((await asMod('/api/mod/student/nope')).status, 404);
  for (const p of ['/api/mod/students', '/api/mod/student/' + sid, '/api/student/me?as=' + sid]) assert.equal((await call(p)).status, 401, p);
  const me = await asMod('/api/student/me?as=' + sid); assert.equal(me.status, 200); assert.ok(me.data.fees && me.data.attendance && !('pin' in me.data.profile));
  for (const p of ['profile', 'photo-request', 'photo-adjust', 'rating']) assert.notEqual((await asMod(`/api/student/${p}?as=${sid}`, { body: { name: 'x', stars: 5 } })).status, 200, p);
});
test('turning a moderator off or changing the PIN logs them out at once', async () => {
  await asAdmin(`/api/admin/moderators/${modId}`, { body: { pin: '602817' } }); assert.equal((await asMod('/api/mod/db')).status, 401);
  mod = (await call('/api/mod/login', { body: { phone: '01711111111', pin: '602817' } })).cookie; assert.equal((await asMod('/api/mod/db')).status, 200);
  await asAdmin(`/api/admin/moderators/${modId}`, { body: { active: false } }); assert.equal((await asMod('/api/mod/db')).status, 401);
  assert.equal((await call('/api/mod/login', { body: { phone: '01711111111', pin: '602817' } })).status, 401);
});
test('repeated wrong PINs are blocked', async () => {
  let last; for (let i = 0; i < 8; i++) last = await call('/api/mod/login', { body: { phone: '01711111111', pin: '000001' } });
  assert.equal(last.status, 429);
});
test('admin devices: listed without tokens, one or all others can be logged out', async () => {
  const login = async (ua) => { const t = (await call('/api/admin/pin', { body: { pin: '482913' } })).data.ticket;
    const r = await fetch(BASE + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify({ ticket: t, email: 'a@example.com', password: 'longpassword' }) }); return r.headers.get('set-cookie').split(';')[0]; };
  // আগের পরীক্ষার ভুল PIN-এর ব্লক এই IP-তে; আলাদা IP দেখিয়ে এড়ানো
  const real = global.fetch; global.fetch = (u, o = {}) => real(u, { ...o, headers: { ...o.headers, 'X-Forwarded-For': '10.0.0.9' } });
  try {
    const a = await login('Mozilla/5.0 (Linux; Android 10; K) Chrome/130 Mobile'), b = await login('Mozilla/5.0 (Windows NT 10.0) Chrome/130');
    await call('/api/admin/devices/here', { cookie: a, body: { app: true, model: 'SM-A155F', platform: 'Android 14' } });
    assert.equal((await call('/api/admin/devices')).status, 401);
    const r = await asAdmin('/api/admin/devices'), dev = r.data.list.find((x) => x.model === 'SM-A155F');
    assert.equal(r.data.list.length, 3); assert.deepEqual(r.data.list.map((x) => x.current), [true, false, false]); assert.equal(dev.app, true); assert.equal(dev.ip, '10.0.0.9');
    for (const c of [admin, a, b]) assert.ok(!r.text.includes(c.split('=')[1])); assert.ok(r.data.list.every((x) => x.id.length === 16));
    assert.equal((await asAdmin('/api/admin/devices/logout', { body: { id: '' } })).status, 404);
    assert.equal((await asAdmin('/api/admin/devices/logout', { body: { id: dev.id } })).data.removed, 1);
    assert.equal((await call('/api/admin/devices', { cookie: a })).status, 401); assert.equal((await call('/api/admin/devices', { cookie: b })).status, 200);
    assert.equal((await asAdmin('/api/admin/devices/logout', { body: { others: true } })).data.removed, 1);
    assert.equal((await call('/api/admin/devices', { cookie: b })).status, 401); assert.equal((await asAdmin('/api/admin/devices')).data.list.length, 1);
  } finally { global.fetch = real; }
});
test('the page is routed on both servers and kept out of search', () => {
  for (const f of ['server.mjs', 'cloudflare/src/worker.mjs']) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), /"\/moderator": "\/moderator\.html"/);
  assert.match(fs.readFileSync(path.join(ROOT, 'cloudflare/wrangler.jsonc'), 'utf8'), /"\/moderator"/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/moderator.html'), 'utf8'), /noindex/);
});
test('the moderator page installs as its own app, separate from the admin app', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8'), a = JSON.parse(read('admin.webmanifest')), m = JSON.parse(read('moderator.webmanifest'));
  assert.deepEqual([m.id, m.scope, m.start_url], ['/moderator', '/moderator', '/moderator?source=app']);
  assert.notEqual(m.id, a.id); assert.match(read('moderator.html'), /rel="manifest" href="\/moderator\.webmanifest"/); assert.match(read('moderator.html'), /data-moderator-app="true"/);
});
test('the shared blood bank page is a hoisted function in the admin panel (PAGES uses it before its place in the file)', () => {
  const js = fs.readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8');
  assert.match(js, /function bloodBank\(c\)/); assert.doesNotMatch(js, /(const|let) bloodBank/);
});
