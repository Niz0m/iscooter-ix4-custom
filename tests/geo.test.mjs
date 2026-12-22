import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distKm, nextFix, routeUrl, backKm, tooFar, noteCharge, nextHome, makeGpsCheck, sunAlt, isNight } from '../app/geo.js';

const A = { lat: 0, lon: 0 };
test('distance : 1 degré = 111,2 km, 0 au même point', () => {
  assert.ok(Math.abs(distKm(A, { lat: 1, lon: 0 }) - 111.19) < 0.05); assert.equal(distKm(A, A), 0);
  assert.ok(Math.abs(distKm({ lat: 60, lon: 0 }, { lat: 60, lon: 1 }) - 55.6) < 0.1); // les méridiens se resserrent
});
test('dernière position : la plus précise gagne sur place, un vrai déplacement gagne toujours', () => {
  const old = { ...A, acc: 8, at: 1 };
  assert.deepEqual(nextFix(null, { ...A, acc: 500, at: 2 }), null); // trop floue
  assert.deepEqual(nextFix(old, { lat: 0.0003, lon: 0, acc: 60, at: 2 }), old); // intérieur : 33 m, à 60 m près
  assert.equal(nextFix(old, { lat: 0.0003, lon: 0, acc: 60, at: 700e3 }).acc, 60); // précise mais vieille : remplacée
  assert.equal(nextFix(old, { lat: 0.002, lon: 0, acc: 60, at: 2 }).lat, 0.002); // 220 m : on a bougé
  assert.equal(nextFix(old, { lat: 0.0001, lon: 0, acc: 12, at: 2 }).lat, 0.0001); // bonne précision : suivie
});
test('itinéraire : point exact, à pied', () => {
  const u = new URL(routeUrl({ lat: -1.5, lon: 2.25 }));
  assert.equal(u.host, 'www.google.com'); assert.equal(u.searchParams.get('destination'), '-1.500000,2.250000'); assert.equal(u.searchParams.get('travelmode'), 'walking');
});

test('retour : 1,3 fois la ligne droite ; alerte quand l\'autonomie basse devient juste, sans clignoter', () => {
  assert.ok(Math.abs(backKm(A, { lat: 0.1, lon: 0 }) - 14.45) < 0.05); assert.equal(backKm(null, A), null);
  assert.equal(tooFar(false, 8, 10), false); assert.equal(tooFar(false, 9, 10), true);
  assert.equal(tooFar(true, 8, 10), true); assert.equal(tooFar(true, 7, 10), false);
  assert.equal(tooFar(false, 0.9, 0.5), false); assert.equal(tooFar(true, 0.9, 0.5), true); // tout près
  assert.equal(backKm({ lat: 3, lon: 0 }, A), null); assert.ok(backKm({ lat: 3, lon: 0, pin: true }, A) > 400); // transportée en voiture
});
test('point de départ : change après une charge, jamais en roulant, et jamais s\'il est choisi', () => {
  const M = 60e3, f = (lat, acc = 10) => ({ lat, lon: 0, acc });
  let h = noteCharge(null, 80, 0); assert.equal(backKm(h, A), null); // batterie connue avant le GPS
  assert.equal(nextHome(null, f(1), 0), null); assert.equal(nextHome(h, f(1, 150), 0).lat, undefined); // position trop floue
  h = nextHome(h, f(1), 0); assert.equal(h.lat, 1);
  h = nextHome(noteCharge(h, 50, 10 * M), f(2), 10 * M); assert.equal(h.lat, 1); // batterie qui baisse
  h = nextHome(noteCharge(h, 59, 11 * M), f(2), 11 * M); assert.equal(h.lat, 1); // remonte à l'arrêt : pas une charge
  const full = noteCharge(h, 100, 100 * M); assert.equal(nextHome(full, f(2), 101 * M).lat, 2); // rechargée ailleurs
  assert.equal(nextHome(nextHome(full, f(2), 101 * M), f(3), 102 * M).lat, 2); // une seule fois par charge
  const late = nextHome(full, f(2), 106 * M); assert.equal(late.lat, 1); assert.equal(late.due, undefined); // GPS trop tard : l'ancien départ reste
  assert.equal(nextHome({ ...full, pin: true }, f(2), 101 * M).lat, 1);
});

test('compteur contre GPS : écart mesuré à vitesse stable seulement', () => {
  const c = makeGpsCheck(); let t = 0, kept = 0;
  const go = (sec, v, g) => { for (let i = 0; i < sec * 3; i++) { t += 333; c.speed(t, v(i / 3)); if (i % 3 === 0 && c.gps(t + 50, g(i / 3))) kept++; } };
  go(20, (s) => s * 2, (s) => s * 2 - 2); assert.equal(kept, 0); // accélération : le GPS est en retard
  go(40, () => 26, () => 25); assert.equal(c.pct(), null); assert.ok(kept > 30);
  go(60, () => 26, (s) => (s === 30 ? 60 : 25)); assert.ok(Math.abs(c.pct() - 4) < 0.01, String(c.pct())); // saut GPS ignoré
  const n = kept; go(10, () => 5, () => 5); t += 60e3; assert.equal(c.gps(t, 25), false); assert.equal(kept, n); // trop lent, puis trou
});

test('nuit : lever et coucher du soleil à 3 min près, règle fixe sans position', () => {
  const paris = { lat: 48.8566, lon: 2.3522 }, ptp = { lat: 16.24, lon: -61.53 }, day = (p, from) => { // minutes (heure universelle) où la nuit change
    const t0 = Date.parse(from), out = []; let was = isNight(p, new Date(t0));
    for (let m = 1; m <= 1440; m++) { const n = isNight(p, new Date(t0 + m * 6e4)); if (n !== was) out.push([n ? 'nuit' : 'jour', m]); was = n; }
    return out;
  }, near = (got, want) => { assert.equal(got.length, want.length); want.forEach(([k, m], i) => { assert.equal(got[i][0], k); assert.ok(Math.abs(got[i][1] - m) <= 3, `${k} ${got[i][1]} ≠ ${m}`); }); };
  near(day(paris, '2026-06-21T00:00Z'), [['jour', 3 * 60 + 47], ['nuit', 19 * 60 + 58]]); // 5 h 47 et 21 h 58 à Paris
  near(day(paris, '2026-12-21T00:00Z'), [['jour', 7 * 60 + 41], ['nuit', 15 * 60 + 56]]); // 8 h 41 et 16 h 56
  assert.ok(sunAlt(ptp, Date.parse('2026-12-21T16:04Z')) > 50 && sunAlt(ptp, Date.parse('2026-12-21T16:04Z')) < 50.5); // midi solaire en Guadeloupe : 90 − 16,24 − 23,44
  for (const [h, n] of [[0, true], [6, true], [7, false], [18, false], [19, true]]) assert.equal(isNight(null, new Date(2026, 5, 21, h)), n);
});
