import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distKm, nextFix, routeUrl } from '../app/geo.js';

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
