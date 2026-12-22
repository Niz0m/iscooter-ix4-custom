// Calculs purs du détail d'un trajet : réduction, énergie, bilans, GPX, CSV, tracés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { minMax, whFromSamples, periodStats, weeks, costOf, toGPX, tripsCSV, samplesCSV, pathXY, linePoints } from '../app/tripstats.js';

const trip = { start: Date.UTC(2026, 11, 12, 8, 0, 0) };
const s = (t, v, b, p, m, la, lo) => [t, v, b, p, m, la ?? null, lo ?? null];
const gps = [s(0, 100, 90, 500, 30, 4885000, 235000), s(2, 200, 90, 800, 31, 4885100, 235100), s(4, 250, 89, null, 31, 4885200, 235300)];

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

test('CSV : virgule et « ; » en français, point et « , » sinon, heure du téléphone, vides pour null', () => {
  const at = { start: new Date(2026, 11, 12, 8, 0, 0).getTime() }, fr = samplesCSV(at, [gps[0], s(2, 55, null, null, null)], { lang: 'fr', head: 'Heure|Vitesse (km/h)' });
  assert.equal(fr, '\ufeffHeure;Vitesse (km/h)\r\n2026-12-12 08:00:00;10;90;500;30;48,85;2,35\r\n2026-12-12 08:00:02;5,5;;;;;\r\n');
  const x = { start: at.start, end: at.start + 600e3, dist: 7.6049, moveSec: 590, avg: 23.04, vmax: 43.2, gmax: 0.304, tmax: 45, bmin: 75, bstart: 90, wmax: 580.4, wh: 100 };
  const [head, row, old, last] = tripsCSV([x, { start: at.start, dist: 1, moveSec: 60, avg: 20, vmax: 25 }], { lang: 'en', head: 'Start|End, "x"', kwh: 0.2 }).split('\r\n');
  assert.equal(head, '\ufeffStart,"End, ""x"""'); assert.equal(last, '');
  assert.equal(row, '2026-12-12 08:00:00,2026-12-12 08:10:00,7.6,9.8,23,43.2,0.3,45,90,75,580,100,13.1,0.024');
  assert.equal(old, '2026-12-12 08:00:00,2026-12-12 08:01:00,1,1,20,25,,,,,,,,'); // vieux trajet : cases vides, autant de colonnes
  for (const l of ['fr', 'en']) { const j = JSON.parse(readFileSync(new URL(`../app/locales/${l}.json`, import.meta.url))); assert.equal(j['csv.trips'].split('|').length, 14); assert.equal(j['csv.samples'].split('|').length, 7); }
});

test('pathXY : tracé ajusté à la boîte, orienté nord en haut, null sous 2 points', () => {
  assert.equal(pathXY([gps[0]], 300, 200, 10), null);
  assert.equal(pathXY([], 300, 200, 10), null);
  const pts = pathXY(gps, 300, 200, 10).map((p) => [p.x, p.y]);
  assert.equal(pts.length, 3);
  for (const [x, y] of pts) { assert.ok(x >= 10 && x <= 290 && y >= 10 && y <= 190); }
  assert.ok(pts[2][1] < pts[0][1]); // plus au nord = plus haut (y plus petit)
  assert.ok(pts[2][0] > pts[0][0]); // plus à l'est = plus à droite
  // correction cos(lat) : 0,001° de longitude vaut moins que 0,001° de latitude à 48°N
  const sq = pathXY([s(0, 0, 0, 0, 0, 4800000, 200000), s(1, 0, 0, 0, 0, 4800100, 200100)], 1000, 1000, 0).map((p) => [p.x, p.y]);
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
  assert.deepEqual(minMax(Array(10).fill(null), 4), [null, null, null, null]); // deux valeurs par tranche, même vides : le curseur tombe juste
});

test('semaines : lundi 0 h, la dernière est celle en cours, les plus vieilles sont ignorées', () => {
  const now = new Date(2026, 11, 12, 15).getTime(), mk = (m, d, h, dist) => ({ start: new Date(2026, m, d, h).getTime(), dist, moveSec: 60, wh: 10 });
  const w = weeks([mk(11, 12, 9, 2), mk(11, 7, 0, 3), mk(11, 6, 23, 5), mk(8, 1, 9, 99)], now);
  assert.equal(w.length, 12); assert.deepEqual(w.map((x) => x.km), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 5]);
  assert.deepEqual(w.at(-1), { from: new Date(2026, 11, 7).getTime(), n: 2, km: 5, moveSec: 120, wh: 20 });
  assert.ok(w.every((x) => new Date(x.from).getDay() === 1 && new Date(x.from).getHours() === 0)); // changement d'heure d'octobre compris
  assert.ok(Math.abs(costOf(850, 0.2) - 0.2) < 1e-9); // 850 Wh roulés = 1 kWh au mur
});

test('pathXY : garde le numéro d\'échantillon et la vitesse (points sans GPS sautés)', () => {
  const p = pathXY([s(0, 100), s(2, 200, 0, 0, 0, 100000, 0), s(4, 300, 0, 0, 0, 100010, 10)], 100, 100);
  assert.deepEqual(p.map((x) => [x.i, x.v]), [[1, 20], [2, 30]]);
});
