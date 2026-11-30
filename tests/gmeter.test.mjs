import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFrame, project, averageStill, level, G0 } from '../app/gmeter.js';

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
