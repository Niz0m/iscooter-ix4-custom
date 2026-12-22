// Connexion Bluetooth avec un faux appareil : une seule connexion à la fois, une seule boucle, attente croissante.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLink, makeWatch, bleError, BACKOFF } from '../app/ble.js';
import { buildFrame, makeFramer } from '../app/protocol.js';

const tick = () => new Promise((r) => setImmediate(r));
function fakeDevice({ fail = 0 } = {}) {
  const calls = { connect: 0, inFlight: 0, maxInFlight: 0, notify: 0, written: [] };
  const ch = new EventTarget();
  ch.startNotifications = async () => { calls.notify++; };
  ch.writeValueWithoutResponse = async (u8) => { calls.written.push(u8); };
  const svc = { getCharacteristic: async () => ch };
  const dev = { name: 'iX4-test', calls, ch, fail,
    gatt: {
      connected: false,
      async connect() {
        calls.connect++; calls.inFlight++; calls.maxInFlight = Math.max(calls.maxInFlight, calls.inFlight);
        await tick(); calls.inFlight--;
        if (dev.fail-- > 0) throw Object.assign(new Error('hors de portée'), { name: 'NetworkError' });
        dev.gatt.connected = true; return { getPrimaryService: async () => svc };
      },
      disconnect() { if (!dev.gatt.connected) return; dev.gatt.connected = false; setImmediate(() => dev.ongattserverdisconnected?.()); },
    },
    drop() { dev.gatt.connected = false; dev.ongattserverdisconnected?.(); }, // perte de liaison (hors de portée)
    push(bytes) { const e = new Event('characteristicvaluechanged'); ch.value = new DataView(new Uint8Array(bytes).buffer); ch.dispatchEvent(e); },
  };
  return dev;
}
function setup(opts) {
  const states = [], frames = [], waits = [];
  const link = makeLink({ onValue: (u8) => frames.push([...u8]), onState: (s, n) => states.push(n ? `${s}${n}` : s), sleep: async (ms) => { waits.push(ms); await tick(); }, ...opts });
  return { link, states, frames, waits };
}

test('connexion : notifications actives, écriture possible, trames reçues', async () => {
  const d = fakeDevice(), { link, states, frames } = setup();
  await link.open(d);
  assert.ok(link.connected()); assert.deepEqual(states, ['wait', 'on']); assert.equal(d.calls.notify, 1);
  await link.write(new Uint8Array([1, 2])); assert.equal(d.calls.written.length, 1);
  const f = [...buildFrame(0x20, 0x03, Array(18).fill(7))];
  d.push(f.slice(0, 20)); assert.equal(frames.length, 0); d.push(f.slice(20)); assert.deepEqual(frames, [f]); // coupée en deux par le Bluetooth
});

test('deux demandes en même temps : une seule connexion GATT en cours', async () => {
  const d = fakeDevice(), { link } = setup();
  await Promise.all([link.open(d), link.open(d), link.reconnect()]);
  assert.equal(d.calls.maxInFlight, 1); assert.equal(d.calls.connect, 1); assert.ok(link.connected());
});

test('liaison perdue : une seule boucle, attente 1 → 2 → 4 s, puis reconnexion', async () => {
  const d = fakeDevice(), { link, states, waits } = setup();
  await link.open(d);
  d.fail = 3; d.drop();
  const again = link.reconnect(); // appel en double pendant la boucle : même boucle
  assert.equal(again, link.reconnect());
  assert.equal(await again, true);
  assert.deepEqual(waits, BACKOFF.slice(0, 3));
  assert.equal(d.calls.maxInFlight, 1);
  assert.deepEqual(states.slice(2), ['lost', 'retry1', 'retry2', 'retry3', 'retry4', 'on']);
  assert.equal(link.tries, 0); assert.equal(d.calls.notify, 2); // notifications refaites après reconnexion
});

test('après reconnexion, chaque trame n\'arrive qu\'une fois', async () => {
  const d = fakeDevice(), { link, frames } = setup();
  await link.open(d); d.drop(); await link.reconnect();
  d.push([7]); assert.deepEqual(frames, [[7]]);
});

test('attente plafonnée à 10 s', async () => {
  const d = fakeDevice(), { link, waits } = setup();
  await link.open(d); d.fail = 8; d.drop(); await link.reconnect();
  assert.deepEqual(waits, [1000, 2000, 4000, 8000, 10000, 10000, 10000, 10000]);
});

test('déconnexion voulue : pas de reconnexion, pas d\'alerte « perdue »', async () => {
  const d = fakeDevice(), { link, states } = setup();
  await link.open(d); link.close(); await tick(); await tick();
  assert.equal(link.connected(), false); assert.equal(link.retrying, false);
  assert.ok(!states.includes('lost')); assert.equal(states.at(-1), 'off');
  await assert.rejects(link.write(new Uint8Array([1])), (e) => e.key === 'notLinked');
});

test('arrêt pendant la boucle : elle s\'arrête', async () => {
  const d = fakeDevice(), { link } = setup();
  await link.open(d); d.fail = 100; d.drop();
  const p = link.reconnect(); await tick(); link.close();
  assert.equal(await p, false); assert.ok(d.calls.connect < 10);
});

test('appli cachée : la boucle attend son retour', async () => {
  let show; const d = fakeDevice();
  const { link } = setup({ visible: () => (show ? null : new Promise((r) => { show = r; })) });
  await link.open(d); d.drop();
  const p = link.reconnect(); await tick();
  const before = d.calls.connect; show(); await p;
  assert.equal(before, 1); assert.equal(d.calls.connect, 2);
});

test('type d\'erreur → message', () => {
  assert.equal(bleError({ name: 'NotFoundError' }), 'cancel');
  assert.equal(bleError({ name: 'SecurityError' }), 'security');
  assert.equal(bleError({ name: 'NetworkError' }), 'network');
  assert.equal(bleError(new Error('x')), 'other');
});

test('attache à moitié faite (caractéristique introuvable) : pas « connecté », refaite par la boucle', async () => {
  const d = fakeDevice(), { link } = setup();
  const svc = { getCharacteristic: async () => { throw Object.assign(new Error('introuvable'), { name: 'NotFoundError' }); } };
  const real = d.gatt.connect.bind(d.gatt);
  let n = 0;
  d.gatt.connect = async () => { const s = await real(); return n++ ? s : { getPrimaryService: async () => svc }; };
  await assert.rejects(link.open(d));
  assert.equal(link.connected(), false); // GATT ouvert mais rien d'utilisable
  assert.equal(await link.reconnect(), true);
  assert.ok(link.connected());
  await link.write(new Uint8Array([1]));
});

test('« Déconnecter » pendant la connexion : jamais « connecté » ensuite', async () => {
  const d = fakeDevice(), { link, states } = setup();
  const p = link.open(d); link.close();
  await assert.rejects(p, (e) => bleError(e) === 'cancel');
  assert.equal(link.connected(), false); assert.equal(d.gatt.connected, false); assert.ok(!states.includes('on'));
});

/* ---------- chien de garde : liaison ouverte mais trottinette muette ---------- */
// Fait tourner le chien de garde toutes les 500 ms de t0 à t1 ; renvoie [instant, signal].
const run = (w, t0, t1, step = 500) => { const out = []; for (let t = t0; t <= t1; t += step) { const x = w.check(t); if (x) out.push([t, x]); } return out; };

test('silence : valeurs figées signalées à 2,5 s, liaison refaite à 8 s, une seule fois', () => {
  const w = makeWatch(); w.start(0);
  assert.deepEqual(run(w, 0, 30000), [[3000, 'stall'], [8500, 'restart']]);
  assert.ok(w.stalled); assert.equal(w.frame(30100), true); assert.ok(!w.stalled); assert.equal(w.frame(30400), false);
});
test('trames régulières : aucun signal ; avant la connexion et après « Déconnecter » non plus', () => {
  const w = makeWatch(); assert.deepEqual(run(w, 0, 20000), []); assert.equal(w.frame(5), false);
  w.start(0); for (let t = 0; t < 60000; t += 300) { w.frame(t); assert.equal(w.check(t + 100), null); }
  w.stop(); assert.deepEqual(run(w, 60000, 90000), []);
});
test('toujours muette après reconnexion : 3 essais, puis on arrête d\'insister ; une donnée réarme', () => {
  const w = makeWatch(); let n = 0;
  for (let k = 0; k < 6; k++) { w.start(k * 20000); n += run(w, k * 20000, k * 20000 + 15000).filter(([, x]) => x === 'restart').length; }
  assert.equal(n, 3);
  w.start(200000); w.frame(200100); assert.equal(run(w, 200500, 215000).filter(([, x]) => x === 'restart').length, 1);
});
test('appli endormie par le téléphone : au réveil, pas de fausse coupure avant d\'avoir laissé venir les trames', () => {
  const w = makeWatch(); w.start(0); w.frame(1000); w.check(1200);
  assert.equal(w.check(600000), null); // 10 min de sommeil
  assert.deepEqual(run(w, 600500, 604000), [[603000, 'stall']]);
});
test('raccrocher une liaison muette : la boucle reconnecte, un seul appareil à la fois', async () => {
  const d = fakeDevice(), { link, states } = setup();
  link.restart(); assert.equal(d.calls.connect, 0); // pas connecté : rien
  await link.open(d); link.restart();
  for (let i = 0; i < 20 && !link.connected(); i++) await tick();
  assert.ok(link.connected()); assert.equal(d.calls.connect, 2); assert.equal(d.calls.maxInFlight, 1); assert.equal(states.at(-1), 'on');
});
test('appli cachée : la liaison muette n\'est pas coupée (elle ne pourrait pas revenir), elle l\'est au retour à l\'écran', () => {
  const w = makeWatch(); w.start(0); const out = [];
  for (let t = 0; t <= 20000; t += 500) { const x = w.check(t, t < 15000); if (x) out.push([t, x]); }
  assert.deepEqual(out, [[3000, 'stall'], [15000, 'restart']]);
});

test('trames recollées : coupées, collées, bout perdu, faux début dans les données', () => {
  const A = [...buildFrame(0x20, 0x03, Array.from({ length: 18 }, (_, i) => i))], B = [...buildFrame(0x21, 0x03, [0x1a, 0xa1, 200, 1, 2, 0x1a])];
  const run = (...parts) => { const f = makeFramer(); return parts.flatMap((p) => f(Uint8Array.from(p))).map((x) => [...x]); };
  assert.deepEqual(run(A, B), [A, B]);
  for (let k = 2; k < A.length; k++) assert.deepEqual(run(A.slice(0, k), A.slice(k)), [A]); // coupée n'importe où
  assert.deepEqual(run([...A, ...B.slice(0, 7)], B.slice(7)), [A, B]);
  assert.deepEqual(run(A.slice(0, 20), B, A), [A.slice(0, 20), B, A]); // fin perdue : seule cette trame l'est, et le bout reste dans le journal
  assert.deepEqual(run(A.slice(0, 20), A.slice(0, 20), A.slice(20)), [A.slice(0, 20), A]);
  const long = [...A]; long[4] = 60;
  assert.deepEqual(run(long, B), [long, B]); // longueur abîmée : la bonne trame suivante n'attend pas
  assert.deepEqual(run([1, 2, 3], A), [[1, 2, 3], A]); // message inconnu : gardé pour le journal
  let seed = 7; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n, all = Array.from({ length: 60 }, (_, i) => (i % 2 ? A : B)), bytes = all.flat(), parts = [];
  for (let i = 0; i < bytes.length;) { const n = 2 + rnd(19); parts.push(bytes.slice(i, i + n)); i += n; }
  assert.deepEqual(run(...parts), all); // découpage au hasard
});
