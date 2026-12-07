import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// নকল DOM: পাতার CSS/JS তালিকা দিয়ে স্ক্রিপ্টটা চালানো
function load(openUrls, serverUrls) {
  const doc = (urls) => ({ querySelectorAll: () => urls.map((u) => ({ getAttribute: (n) => (n === "src" ? (u.includes(".js") ? u : null) : u) })) });
  const added = [], listeners = {};
  let reloads = 0, fetches = 0;
  const element = () => { const buttons = { "[data-go]": {}, "[data-later]": {} }; return { buttons, setAttribute() {}, querySelector: (q) => buttons[q], remove() { added.splice(added.indexOf(this), 1); } }; };
  const document = { ...doc(openUrls), hidden: false, body: { append: (n) => added.push(n) }, createElement: element, addEventListener: (n, fn) => (listeners[n] = fn) };
  const c = { document, window: { addEventListener() {} }, setInterval() {}, Date, location: { reload: () => reloads++ },
    fetch: async () => { fetches++; return { ok: true, text: async () => "html" }; }, DOMParser: class { parseFromString() { return doc(serverUrls); } } };
  vm.createContext(c);
  vm.runInContext(read('js/admin-update-notice.js'), c);
  return { api: c.window.SICUpdateNotice, added, reloads: () => reloads, fetches: () => fetches };
}
const open = ['/css/app.css?v=a1', '/js/admin.js?v=b1'];

test('Same versions: no notice', async () => {
  const t = load(open, [...open]);
  await t.api.check();
  assert.equal(t.fetches(), 1); assert.equal(t.added.length, 0);
});
test('A changed or new file shows one notice, and it reloads only when pressed', async () => {
  for (const latest of [['/css/app.css?v=a2', '/js/admin.js?v=b1'], [...open, '/js/admin-new.js?v=1']]) {
    const t = load(open, latest);
    await t.api.check();
    assert.equal(t.added.length, 1); assert.equal(t.reloads(), 0);
    t.added[0].buttons['[data-go]'].onclick();
    assert.equal(t.reloads(), 1);
  }
});
test('✕ hides it and it does not come straight back', async () => {
  const t = load(open, ['/js/admin.js?v=zz']);
  await t.api.check();
  t.added[0].buttons['[data-later]'].onclick();
  assert.equal(t.added.length, 0);
  await t.api.check();
  assert.equal(t.added.length, 0);
});
test('An empty or broken server page never raises a false alarm', () => {
  const t = load(open, []);
  assert.equal(t.api.isNewer(open, []), false);
});
test('The admin page loads the notice script, and the service worker never caches it', () => {
  assert.match(read('admin.html'), /\/js\/admin-update-notice\.js\?v=[0-9a-f]+/);
  assert.match(read('sw.js'), /p\.startsWith\("\/js\/admin"\)/);
});
