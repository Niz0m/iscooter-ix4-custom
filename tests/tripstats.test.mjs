// Calculs purs du détail d'un trajet : réduction, énergie, bilans, GPX, CSV, tracés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downsample, minMax, whFromSamples, periodStats, weeks, costOf, toGPX, samplesCSV, pathPoints, linePoints } from '../app/tripstats.js';

const trip = { start: Date.UTC(2026, 11, 12, 8, 0, 0) };
const s = (t, v, b, p, m, la, lo) => [t, v, b, p, m, la ?? null, lo ?? null];
const gps = [s(0, 100, 90, 500, 30, 4885000, 235000), s(2, 200, 90, 800, 31, 4885100, 235100), s(4, 250, 89, null, 31, 4885200, 235300)];

test('downsample : garde premier et dernier, longueur max', () => {
  const a = Array.from({ length: 1000 }, (_, i) => [i]);
  const d = downsample(a, 300);
  assert.equal(d.length, 300); assert.equal(d[0][0], 0); assert.equal(d.at(-1)[0], 999);
  assert.equal(downsample(a.slice(0, 10), 300).length, 10);
  assert.deepEqual(downsample(a, 1), [[0]]);
});

test('whFromSamples : intègre la puissance, ignore trous et valeurs absentes', () => {
  assert.equal(whFromSamples([s(0, 0, 0, 3600), s(1, 0, 0, 3600)]), 1); // 3600 W pendant 1 s = 1 Wh
  assert.equal(whFromSamples([s(0, 0, 0, 3600), s(30, 0, 0, 3600)]), null); // trou > 10 s
  assert.equal(whFromSamples([s(0, 0, 0, null), s(2, 0, 0, null)]), null);
  assert.equal(whFromSamples([s(0, 0, 0, -500), s(2, 0, 0, -500)]), 0); // régénération = 0
});

test('periodStats : semaine depuis lundi 0 h, mois depuis le 1er (heure locale)', () => {
  const now = new Date(2026, 11, 12, 15).getTime(); // samedi 12/12/2026
  const mk = (d, h, o = {}) => ({ start: new Date(2026, 11, d, h).getTime(), dist: 2, moveSec: 300, wh: 10, ...o });
  const trips = [mk(12, 9), mk(7, 0), mk(6, 23), mk(1, 0), { ...mk(30, 9), start: new Date(2026, 10, 30, 9).getTime() }, mk(9, 9, { wh: undefined })];
  assert.deepEqual(periodStats(trips, now, 'week'), { n: 3, km: 6, moveSec: 900, wh: 30 }); // le trajet sans énergie compte à la moyenne
  assert.deepEqual(periodStats(trips, now, 'month'), { n: 5, km: 10, moveSec: 1500, wh: 50 });
  assert.equal(periodStats(trips, now, 'all').n, trips.length);
  assert.deepEqual(periodStats([], now, 'week'), { n: 0, km: 0, moveSec: 0, wh: 0 });
});

test('toGPX : trace GPX 1.1 avec heures ISO, null sans GPS', () => {
  const g = toGPX(trip, gps);
  assert.match(g, /<gpx version="1\.1"/);
  assert.equal((g.match(/<trkpt /g) || []).length, 3);
  assert.ok(g.includes('<trkpt lat="48.85000" lon="2.35000"><time>2026-12-12T08:00:00.000Z</time></trkpt>'));
  assert.ok(g.includes('<time>2026-12-12T08:00:04.000Z</time>'));
  assert.equal(toGPX(trip, [s(0, 1, 1, 1, 1)]), null);
  assert.equal(toGPX(trip, []), null);
});

test('samplesCSV : en-tête, une ligne par échantillon, vides pour null', () => {
  const lines = samplesCSV(trip, [gps[0], s(2, 55, null, null, null)]).split('\n');
  assert.equal(lines[0], 'time;speed_kmh;battery_pct;power_w;motor_c;lat;lon');
  assert.equal(lines[1], '2026-12-12T08:00:00.000Z;10.0;90;500;30;48.85000;2.35000');
  assert.equal(lines[2], '2026-12-12T08:00:02.000Z;5.5;;;;;');
  assert.equal(lines.length, 3);
});

test('pathPoints : tracé ajusté à la boîte, orienté nord en haut, null sous 2 points', () => {
  assert.equal(pathPoints([gps[0]], 300, 200, 10), null);
  assert.equal(pathPoints([], 300, 200, 10), null);
  const pts = pathPoints(gps, 300, 200, 10).split(' ').map((p) => p.split(',').map(Number));
  assert.equal(pts.length, 3);
  for (const [x, y] of pts) { assert.ok(x >= 10 && x <= 290 && y >= 10 && y <= 190); }
  assert.ok(pts[2][1] < pts[0][1]); // plus au nord = plus haut (y plus petit)
  assert.ok(pts[2][0] > pts[0][0]); // plus à l'est = plus à droite
  // correction cos(lat) : 0,001° de longitude vaut moins que 0,001° de latitude à 48°N
  const sq = pathPoints([s(0, 0, 0, 0, 0, 4800000, 200000), s(1, 0, 0, 0, 0, 4800100, 200100)], 1000, 1000, 0).split(' ').map((p) => p.split(',').map(Number));
  assert.ok(Math.abs(sq[1][0] - sq[0][0]) < Math.abs(sq[1][1] - sq[0][1]));
});

test('linePoints : courbe dans la boîte, valeurs nulles ignorées', () => {
  assert.equal(linePoints([1], 100, 50), null);
  assert.equal(linePoints([null, null, 3], 100, 50), null);
  const p = linePoints([0, 5, 10], 100, 50).split(' ');
  assert.equal(p[0], '0,49'); assert.equal(p[2], '100,1'); assert.equal(p[1], '50,25');
  assert.equal(linePoints([1, null, 3], 100, 50).split(' ').length, 2);
  assert.equal(linePoints([4, 4], 100, 50), '0,25 100,25'); // courbe plate au milieu
});

test('courbe réduite : les pics et les arrêts restent visibles', () => {
  const v = Array.from({ length: 1000 }, (_, i) => (i === 500 ? 45 : i === 700 ? 0 : 20));
  const out = minMax(v, 100);
  assert.ok(out.length <= 100);
  assert.equal(Math.max(...out), 45); assert.equal(Math.min(...out), 0);
  assert.deepEqual(minMax([1, 2, 3], 10), [1, 2, 3]);
  assert.deepEqual(minMax(Array(10).fill(null), 4), [null, null]);
});

test('semaines : lundi 0 h, la dernière est celle en cours, les plus vieilles sont ignorées', () => {
  const now = new Date(2026, 11, 12, 15).getTime(), mk = (m, d, h, dist) => ({ start: new Date(2026, m, d, h).getTime(), dist, moveSec: 60, wh: 10 });
  const w = weeks([mk(11, 12, 9, 2), mk(11, 7, 0, 3), mk(11, 6, 23, 5), mk(8, 1, 9, 99)], now);
  assert.equal(w.length, 12); assert.deepEqual(w.map((x) => x.km), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 5]);
  assert.deepEqual(w.at(-1), { from: new Date(2026, 11, 7).getTime(), n: 2, km: 5, moveSec: 120, wh: 20 });
  assert.ok(w.every((x) => new Date(x.from).getDay() === 1 && new Date(x.from).getHours() === 0)); // changement d'heure d'octobre compris
  assert.ok(Math.abs(costOf(850, 0.2) - 0.2) < 1e-9); // 850 Wh roulés = 1 kWh au mur
});
