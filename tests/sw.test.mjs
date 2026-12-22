// Service Worker avec un faux cache : page et scripts viennent toujours de la même version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load({ online = true } = {}) {
  const on = {}, puts = [], fetched = [], hit = (r) => ({ './': 'page en cache', 'about.html': 'about en cache' })[r.url ?? r];
  const cache = { match: async (r) => hit(r), put: async (r) => { puts.push(r.url); }, addAll: async () => {} };
  vm.runInNewContext(readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), {
    URL, location: { origin: 'https://x' }, Request: class { constructor(url) { this.url = url; } },
    self: { addEventListener: (k, f) => { on[k] = f; }, clients: {}, skipWaiting() {} },
    caches: { open: async () => cache, match: async () => undefined },
    fetch: async (r) => { fetched.push(r.url); if (!online) throw new Error('hors ligne'); return { ok: true, clone: () => 'copie', net: true }; },
  });
  const go = async (path, mode = 'navigate') => { let r; on.fetch({ request: { url: `https://x${path}`, method: 'GET', mode }, respondWith: (p) => { r = p; }, waitUntil() {} }); return r; };
  return { go, puts, fetched };
}

test('page en cache : servie sans la remplacer par celle d\'une autre version', async () => {
  const s = load();
  assert.equal(await s.go('/?demo=1'), 'page en cache'); assert.equal(await s.go('/about.html'), 'about en cache');
  assert.deepEqual([s.puts, s.fetched], [[], []]);
});
test('page inconnue : réseau, et page d\'accueil sans réseau', async () => {
  assert.ok((await load().go('/autre.html')).net);
  assert.equal(await load({ online: false }).go('/autre.html'), 'page en cache');
});
test('version.json : jamais pris dans le cache', async () => { assert.equal(await load().go('/version.json', 'cors'), undefined); });
