import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFrame, project, averageStill, level, G0, makeAutoZero, makeGMeter } from '../app/gmeter.js';

// Monde : x = droite, y = avant, z = haut. Une orientation = axes du téléphone (X, Y, Z) exprimés dans le monde.
const rotX = (v, d) => { const r = (d * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; };
const rotY = (v, d) => { const r = (d * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Lecture du capteur (convention Android) : accélération linéaire + haut × g, dans le repère du téléphone.
const read = (axes, world) => axes.map((ax) => dot(ax, [world[0], world[1], world[2] + G0]));

// Portrait debout, écran vers le pilote, incliné en arrière de `pitch` degrés (90 = à plat écran vers le ciel).
const portrait = (pitch) => [[1, 0, 0], [0, 0, 1], [0, -1, 0]].map((v) => rotX(v, -pitch));
// Paysage (écran tourné, angle 90) : X du téléphone vers le haut.
const landscape = (pitch) => [[0, 0, 1], [-1, 0, 0], [0, -1, 0]].map((v) => rotX(v, -pitch));

const cases = [
  ...[0, 20, 45, 70, 89].map((p) => ({ name: `portrait ${p}°`, axes: portrait(p), angle: 0 })),
  ...[0, 30, 60].map((p) => ({ name: `paysage ${p}°`, axes: landscape(p), angle: 90 })),
  { name: 'portrait 40° + roulis 15°', axes: portrait(40).map((v) => rotY(v, 15)), angle: 0 },
];

for (const c of cases) {
  test(`G-mètre centré puis juste : ${c.name}`, () => {
    const f = makeFrame(read(c.axes, [0, 0, 0]), c.angle);
    const still = project(read(c.axes, [0, 0, 0]), f);
    assert.ok(still.g < 1e-9, 'point au centre à l\'arrêt');
    const acc = project(read(c.axes, [0, 0.3 * G0, 0]), f); // 0,3 G vers l'avant
    assert.ok(Math.abs(acc.lon - 0.3) < 1e-6 && Math.abs(acc.lat) < 1e-6, JSON.stringify(acc));
    const turn = project(read(c.axes, [0.5 * G0, 0, 0]), f); // 0,5 G vers la droite
    assert.ok(Math.abs(turn.lat - 0.5) < 1e-6 && Math.abs(turn.lon) < 1e-6, JSON.stringify(turn));
  });
}

test('calibration refusée si le téléphone bouge', () => {
  const g = [0, 6.9, 6.9];
  assert.ok(averageStill(Array(20).fill(g)));
  assert.equal(averageStill(Array.from({ length: 20 }, (_, i) => (i % 2 ? [0, 9, 4] : [3, 6, 6]))), null);
  assert.equal(averageStill([g, g]), null);
});

test('couleurs du point', () => {
  assert.equal(level(0.1), 'ok'); assert.equal(level(0.35), 'mid'); assert.equal(level(0.6), 'high');
});

test('zéro automatique : à l\'arrêt et immobile, un par arrêt, pentes adoucies, téléphone tourné remplacé', () => {
  const z = makeAutoZero(), flat = read(portrait(40), [0, 0, 0]), slope = read(portrait(45), [0, 0, 0]), side = read(landscape(30), [0, 0, 0]);
  let now = 0; const hold = (v, sec, stop, g0) => { let r = null; for (let i = 0; i < sec * 50; i++) r = z(typeof v === 'function' ? v(i) : v, (now += 20), stop, g0) ?? r; return r; };
  assert.equal(hold(flat, 5, false, null), null); // en roulant : jamais
  const g = hold(flat, 5, true, null); assert.ok(Math.abs(project(flat, makeFrame(g)).g) < 1e-9);
  assert.equal(hold(flat, 5, true, g), null); // déjà fait pour cet arrêt
  hold(flat, 1, false, g); const s = hold(slope, 5, true, g), err = project(flat, makeFrame(s)).g;
  assert.ok(err > 0.01 && err < 0.03, String(err)); // rue en pente de 5° : 20 % du chemin seulement
  assert.ok(project(side, makeFrame(hold(side, 5, true, g), 90)).g < 1e-9); // tourné pendant l'arrêt
  hold(flat, 1, false, g); assert.equal(hold((i) => (i % 2 ? flat : side), 5, true, g), null); // téléphone dans la main
});
// Conduite simulée à 50 Hz : `acc(s)` = accélération vers l'avant en G.
function ride(m, axes, sec, s, acc = () => 0, t0 = ride.t ?? 0) {
  const out = { peak: 0, save: 0 };
  for (let i = 0; i < sec * 50; i++) { const r = m.feed(read(axes, [0, acc(i / 50) * G0, 0]), t0 + i * 20, s); out.peak = Math.max(out.peak, r.peak ?? 0); out.save += r.save ? 1 : 0; }
  ride.t = t0 + sec * 1000; return out;
}
const STOP = { stopped: true, riding: false }, GO = { stopped: false, riding: true };
const wave = (k) => (s) => k * Math.sin(s);
test('téléphone tourné en roulant : zéro provisoire, G max pas faussé, vrai zéro au prochain arrêt', () => {
  const m = makeGMeter(null); assert.equal(ride(m, portrait(40), 2, STOP).save, 1);
  assert.ok(Math.abs(ride(m, portrait(40), 12, GO, wave(0.2)).peak - 0.2) < 0.02); // conduite normale : pic compté
  assert.equal(ride(m, landscape(30), 6, { ...GO, angle: 90 }, wave(0.1)).peak < 0.25, true); // tourné sans prévenir (écran verrouillé) : plus de 1 G affiché, jamais gardé
  assert.ok(m.flush() < 0.25); assert.equal(m.flush(), 0); // fin de trajet : pic rendu une fois
  assert.equal(m.rough, true); assert.ok(ride(m, landscape(30), 12, { ...GO, angle: 90 }, wave(0.1)).peak < 0.25);
  assert.equal(ride(m, landscape(30), 2, { ...STOP, angle: 90 }).save, 1); assert.equal(m.rough, false);
  assert.ok(project(read(landscape(30), [0, 0, 0]), m.f).g < 1e-9);
});
test('sens avant appris sur un vrai zéro seulement', () => {
  const g0 = read(portrait(40), [0, 0, 0]), m = makeGMeter({ g0, sign: -1, a: 0 });
  assert.equal(ride(m, portrait(40), 1, { ...GO, dv: 8 }, () => 0.25).save, 1); assert.equal(m.f.sign, 1);
  m.turned(); assert.equal(m.f, null); ride(m, portrait(40), 3.1, GO); assert.equal(m.rough, true);
  assert.equal(ride(m, portrait(40), 1, { ...GO, dv: -8 }, () => 0.25).save, 0);
  assert.equal(makeGMeter({ g0, sign: 1, a: 90 }, 0).f, null); // écran tourné depuis la dernière fois
  assert.ok(makeGMeter({ g0, sign: 1 }, 0).f); // zéro d'avant la 1.4
});
