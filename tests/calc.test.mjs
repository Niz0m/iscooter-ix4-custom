import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../app/calc.js';
import { dayAgo } from '../app/calc.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('conversions vérifiées à la main', () => {
  near(C.toSpeed(45, 'imperial'), 27.962, 1e-3); // 45 / 1,609344
  near(C.toDist(100, 'imperial'), 62.137, 1e-3);
  near(C.toPress(2.9, 'imperial'), 42.06, 0.01); // 2,9 × 14,5038
  near(C.fromPress(C.toPress(3.1, 'imperial'), 'imperial'), 3.1, 1e-9);
  assert.equal(C.toSpeed(45, 'metric'), 45);
});

test('versions SemVer', () => {
  assert.equal(C.cmpVer('1.10.0', '1.9.9'), 1);
  assert.equal(C.cmpVer('1.2.3', '1.2.3'), 0);
  assert.equal(C.updateKind('1.0.0', { currentVersion: '1.2.0', minRequiredVersion: '1.1.0' }), 'force');
  assert.equal(C.updateKind('1.1.0', { currentVersion: '1.2.0', minRequiredVersion: '1.1.0' }), 'notify');
  assert.equal(C.updateKind('1.2.0', { currentVersion: '1.2.1', minRequiredVersion: '1.1.0' }), 'silent');
  assert.equal(C.updateKind('1.2.1', { currentVersion: '1.2.1' }), null);
  assert.equal(C.updateKind('1.5.1', { currentVersion: '1.1.0' }), 'silent'); // retour arrière : on suit la version publiée
});

test('facteur température interpolé', () => {
  assert.equal(C.tempFactor(22), 1);
  near(C.tempFactor(0), 0.85); near(C.tempFactor(-5), 0.78); near(C.tempFactor(-30), 0.55);
  assert.equal(C.tempFactor(null), 1);
});

test('autonomie : chiffres de la doc', () => {
  // 87 % à 20 °C, conso mesurée 17,5 Wh/km sur 12 km → 0,87 × 648 / 17,5 = 32,2 km (30,0–34,5)
  const r = C.estimateRange({ soc: 87, temp: 20, whKm: 17.5, measuredKm: 12 });
  near(r.mid, 32.21, 0.01); near(r.lo, 29.96, 0.01); near(r.hi, 34.47, 0.01);
  // 100 % en Éco, rien mesuré : 648 / 14 = 46,3 km ; à 0 °C : × 0,85 = 39,3 km
  near(C.estimateRange({ soc: 100, temp: 20, mode: 1 }).mid, 46.29, 0.01);
  near(C.estimateRange({ soc: 100, temp: 0, mode: 1 }).mid, 39.34, 0.01);
  // pneus 0,4 bar trop bas → conso +6 %
  near(C.estimateRange({ soc: 100, temp: 20, mode: 1, bar: 2.4, targetBar: 2.8 }).mid, 46.29 / 1.06, 0.01);
  assert.equal(C.estimateRange({ soc: null }), null);
  near(C.estimateRange({ soc: 100, temp: 20, mode: 1, fullWh: 600 }).mid, 570 / 14, 0.01); // capacité mesurée
});

test('conso glissante', () => {
  const c = C.makeConsumption();
  for (let i = 0; i < 3600; i++) c.add(630, 36, 1); // 630 W à 36 km/h = 17,5 Wh/km
  near(c.whKm(), 17.5, 1e-6);
  c.add(5000, 0, 1); near(c.whKm(), 17.5, 1e-6); // à l'arrêt : ignoré
  assert.deepEqual(c.forMode(3), { whKm: c.whKm(), measuredKm: c.s.km }); // mode inconnu : conso globale
  for (let i = 0; i < 3600; i++) c.add(720, 36, 1, 3); // SPORT à 20 Wh/km (défaut 21)
  near(c.forMode(3).whKm, 20, 1e-6); near(c.forMode(1).whKm, 14 * 20 / 21, 1e-6); assert.equal(c.forMode(1).rough, true); // ÉCO déduit : même pilote
  const kept = { ...c.s }; c.add(9000, 36, 1, 3); near(C.makeConsumption(kept).forMode(3).whKm, 20, 1e-6); // une copie ne change pas (démo)
});

test('pneus : loi des gaz parfaits et rappels', () => {
  near(C.pressureAt(3.0, 20, 0), 2.73, 0.01); // -20 °C → -0,27 bar
  near(C.pressureAt(2.9, 20, 20), 2.9, 1e-9);
  const day = 86400e3, now = 100 * day;
  assert.deepEqual(C.tireDue({ last: now - 10 * day, days: 14, temp: 15, now }), { pressure: false, effDays: 14 });
  assert.equal(C.tireDue({ last: now - 10 * day, days: 14, temp: 2, now }).pressure, true); // hiver : 7 j
  assert.equal(C.tireDue({ last: now, days: 7, temp: -5, now }).effDays, 7);
});

// Trames toutes les ~330 ms (fréquence mesurée sur la vraie iX4).
function run(profile, target = 45, step = 330) {
  const c = C.makeChrono();
  for (let t = 0; t <= 30000; t += step) c.feed(t, profile(t / 1000), target);
  return c;
}
test('chrono 0→45 : départ et arrivée interpolés', () => {
  // accélération constante 4 km/h/s après 2 s d'arrêt → 1 km/h à 2,25 s, 45 km/h à 13,25 s → 11,0 s
  const c = run((s) => Math.max(0, (s - 2) * 4));
  assert.equal(c.state, 'done'); near(c.result, 11.0, 0.01);
});
test('chrono : bruit, départ lancé, abandon', () => {
  assert.equal(run(() => 0.6).state, 'idle'); // bruit sous le seuil
  assert.equal(run((s) => 20 + s).state, 'idle'); // déjà en roulant : pas de mesure
  const back = run((s) => (s < 3 ? s * 5 : 0)); // retour à l'arrêt avant 45
  assert.equal(back.state, 'idle'); assert.equal(back.result, null);
  const brid = run((s) => s * 5, 25); // bridé : cible 25
  assert.equal(brid.state, 'done'); near(brid.result, 4.8, 0.01);
});

test('chrono : trou dans les trames → essai raté, jamais un faux temps', () => {
  const c = C.makeChrono(), acc = (t) => Math.max(0, (t / 1000 - 2) * 4);
  for (let t = 0; t <= 30000; t += 330) if (t < 5000 || t > 8000) c.feed(t, acc(t));
  assert.equal(c.state, 'fail'); assert.equal(c.result, null); assert.deepEqual(c.splits, {});
  const g = C.makeChrono(); g.feed(0, 0); g.feed(330, 3); g.feed(1330, 9); assert.equal(g.state, 'fail'); // gel d'une seconde : le temps serait faux
  const d = C.makeChrono(); d.feed(0, 0); d.feed(4000, 20); // trou pendant le départ : l'instant du départ est inconnu
  assert.equal(d.state, 'idle');
});

test('chrono : temps 0→25 / 0→35 et essai raté remis à 0', () => {
  const ok = run((s) => Math.max(0, (s - 2) * 4)); // 25 à 8,25 s → 6,0 s ; 35 à 10,75 s → 8,5 s
  near(ok.splits[25], 6.0, 0.01); near(ok.splits[35], 8.5, 0.01); near(ok.splits[45], 11.0, 0.01);
  const stall = run((s) => Math.min(42, s * 5)); // plafonne à 42 : jamais 45
  assert.equal(stall.state, 'fail'); assert.equal(stall.elapsed, 0); assert.equal(stall.result, null);
  near(stall.splits[25], 4.8, 0.01); near(stall.splits[35], 6.8, 0.01); assert.equal(stall.splits[45], undefined);
  const drop = run((s) => (s < 4 ? s * 5 : Math.max(8, 20 - (s - 4) * 2))); // ralentit avant 25
  assert.equal(drop.state, 'fail'); assert.deepEqual(drop.splits, {});
});

test('double appui à fond → Boost', () => {
  const feed = (seq) => { const d = C.makeDoubleTap(); return seq.map(([t, a]) => d.feed(t, a)); };
  // lâché, à fond, lâché, à fond en 1,3 s → détecté au 2e appui
  assert.deepEqual(feed([[0, 0.2], [330, 20], [660, 0.5], [990, 0.3], [1320, 22]]), [false, false, false, false, true]);
  // deux appuis trop espacés (> 2,5 s) : rien
  assert.ok(!feed([[0, 0.2], [330, 20], [660, 0.5], [4000, 22]]).includes(true));
  // gaz partiels (5 A) : rien
  assert.ok(!feed([[0, 0.2], [330, 5], [660, 0.5], [990, 5]]).includes(true));
  // réveil du téléphone entre les deux : le premier appui ne compte plus, et il faut avoir lâché
  const d = C.makeDoubleTap(); d.feed(0, 0.2); d.feed(330, 20); d.reset(); d.feed(660, 0.5); assert.equal(d.feed(990, 22), false);
  d.feed(1320, 0.5); d.reset(); assert.equal(d.feed(1650, 22), false); d.feed(1980, 0.5); d.feed(2310, 22); d.feed(2640, 0.5); assert.equal(d.feed(2970, 22), true);
  // à fond maintenu (pas de relâché entre) : rien
  assert.ok(!feed([[0, 0.2], [330, 20], [660, 21], [990, 22]]).includes(true));
});

test('une seule version partout', () => {
  const v = JSON.parse(readFileSync('package.json')).version;
  assert.equal(JSON.parse(readFileSync('app/version.json')).currentVersion, v);
  assert.match(readFileSync('app/state.js', 'utf8'), new RegExp(`APP_VERSION = '${v.replace(/\./g, '\\.')}'`));
  assert.match(readFileSync('app/sw.js', 'utf8'), new RegExp(`ix4custom-${v.replace(/\./g, '\\.')}`));
});

test('locales FR et EN : mêmes clés', () => {
  const fr = JSON.parse(readFileSync('app/locales/fr.json')), en = JSON.parse(readFileSync('app/locales/en.json'));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
  const html = readFileSync('app/index.html', 'utf8');
  for (const [, k] of html.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)) assert.ok(k in fr, `clé manquante : ${k}`);
});

test('couleur choisie : toujours lisible sur le fond (blanc sur blanc → gris foncé)', async () => {
  const { readable, contrast, hexRgb } = await import('../app/calc.js');
  for (const bg of ['#e5e5ea', '#2c2c2e']) for (const c of ['#ffffff', '#000000', '#ffd60a', '#30d158', '#0062cc']) {
    assert.ok(contrast(readable(hexRgb(c), hexRgb(bg)), hexRgb(bg)) >= 4.5, `${c} sur ${bg}`);
  }
  assert.deepEqual(readable(hexRgb('#0062cc'), hexRgb('#e5e5ea')), hexRgb('#0062cc')); // déjà lisible : inchangée
  assert.deepEqual(hexRgb('#000'), [0, 0, 0]); assert.deepEqual(hexRgb('#fff'), [255, 255, 255]); // forme courte (fond #000)
  assert.deepEqual(readable(hexRgb('#ff453a'), hexRgb('#000'), 3), hexRgb('#ff453a')); // rouge vif sur noir : gardé
});

test('jour local : le soir en Guadeloupe reste le même jour', () => {
  const tz = process.env.TZ; process.env.TZ = 'America/Guadeloupe';
  try { assert.equal(C.localDay(Date.UTC(2026, 11, 22, 2, 30)), '2026-12-21'); } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('température de saison : 26 °C sous les tropiques, normales de métropole ailleurs', () => {
  assert.equal(C.seasonalTemp(11, C.guessLat('America/Guadeloupe')), 26);
  assert.equal(C.seasonalTemp(11, C.guessLat('Europe/Paris')), 5);
  assert.equal(C.seasonalTemp(11, -34), 19); // hémisphère sud : saisons inversées
});

test('entretien : contrôles au kilomètre', () => {
  const left = (c) => Object.fromEntries(C.careList(c).map((x) => [x.k, x.left]));
  assert.ok(C.careList({}).every((x) => !x.due)); assert.deepEqual(left({}), { bolts: null, brakes: null, tread: null }); // compteur jamais lu
  let c = C.careOdo({ items: { tread: { odo: 500 } } }, 842);
  assert.deepEqual(left(c), { bolts: 300, brakes: 500, tread: 158 });
  c = C.careOdo(c, 1142); assert.deepEqual(left(c), { bolts: 0, brakes: 200, tread: -142 });
  c.items.tread = { at: 5, odo: null }; assert.equal(C.careList(c)[2].left, null); // fait, compteur pas encore lu
  c = C.careOdo(c, 1143); assert.deepEqual(c.items.tread, { at: 5, odo: 1143 });
  assert.deepEqual(left(C.careOdo(c, 3)), { bolts: 300, brakes: 500, tread: 500 }); // compteur remis à zéro
});

test('jours de calendrier : hier à 23 h 59, changement d\'heure, horloge en avance', () => {
  const d = (...a) => new Date(...a).getTime();
  assert.equal(dayAgo(d(2026, 11, 21, 23, 59), d(2026, 11, 22, 0, 1)), 1); assert.equal(dayAgo(d(2026, 11, 22, 0, 1), d(2026, 11, 22, 23, 59)), 0);
  assert.equal(dayAgo(d(2026, 2, 28, 1), d(2026, 2, 30, 23)), 2); assert.equal(dayAgo(d(2027, 0, 1), d(2026, 11, 22)), 0);
});

test('trajets d\'exemple de la démo : plausibles et cohérents entre eux', async () => {
  const { demoTrips } = await import('../app/sim.js'), now = new Date(2026, 11, 22, 12).getTime(), l = demoTrips(now);
  assert.equal(l.length, 8);
  for (const { trip: x, samples } of l) {
    assert.ok(x.start < now && x.end < now && x.end > x.start); assert.ok(x.avg > 15 && x.avg < 32 && x.vmax < 45, `${x.avg} ${x.vmax}`);
    assert.ok(x.wh / x.dist > 11 && x.wh / x.dist < 22, String(x.wh / x.dist)); assert.ok(x.bend > 20 && x.bend < x.bstart); assert.ok(x.wmax < 1100);
    assert.ok(samples.every((s) => s.length === 7 && s.every(Number.isInteger)));
  }
  assert.ok(l.every((a, i) => !i || a.trip.start < l[i - 1].trip.start));
});

test('pression tapée : virgule, espaces, unité écrite', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
  near(C.parsePress(' 2,5 ', 'metric'), 2.5); near(C.parsePress('2.5 bar', 'imperial'), 2.5); near(C.parsePress('36psi', 'metric'), 36 / 14.5037738);
  near(C.parsePress('36', 'imperial'), 36 / 14.5037738); for (const x of ['abc', '2,5,1', '', '-2', '2 5']) assert.ok(Number.isNaN(C.parsePress(x, 'metric')), x);
});
test('pression tapée : faute de frappe refusée, trop bas ou trop haut signalé', () => {
  const p = C.TIRE_PROFILES.std, is = (v, u = 'metric') => C.pressCheck(C.fromPress(v, u), p);
  assert.deepEqual([25, 0, -2, NaN, 0.3, 40].map((v) => is(v)), Array(6).fill('bad'));
  assert.deepEqual([2, 2.8, 3, 3.1, 3.5].map((v) => is(v)), ['low', 'ok', 'ok', 'ok', 'high']);
  assert.deepEqual([3, 30, 40, 45, 50].map((v) => is(v, 'imperial')), ['bad', 'low', 'ok', 'ok', 'high']); // 3 psi : des bars tapés en psi
});
