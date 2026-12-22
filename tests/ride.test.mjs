// Distance du trajet, comptée à chaque trame ; trous comblés avec le compteur de la trottinette (0,1 km).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRide, fillGap, makeFlow } from '../app/ride.js';
import { newTripLike as T, near } from './outils-trajet.mjs';

/* Fausse trottinette : vitesse(t) en km/h, deux trames toutes les 330 ms. `on(t)` dit si l'appli les reçoit ; `late(t)` retarde leur arrivée. */
function drive({ speed, on = () => true, arrive = (t) => t, end, trip = T(), c0 = 0, wall0 = 1.7e12, reset = null }) {
  const r = makeRide(); let real = 0, total = c0, filled = 0;
  for (let t = 0; t <= end; t += 330) {
    const v = speed(t / 1000); real += (v * 0.33) / 3600; total += (v * 0.33) / 3600;
    if (reset != null && t >= reset) { total = 0; reset = null; }
    if (!on(t / 1000)) continue;
    const a = arrive(t), s = r.speed(a, v); trip.dist += s.km; if (v > 1) trip.moveSec += s.sec;
    const from = trip.ctr?.at ?? wall0 + a, km = r.counter(a + 5, wall0 + a, Math.floor(total * 10 + 1e-6) / 10, trip);
    if (km) { fillGap(trip, km, (wall0 + a - from) / 1000); filled += km; }
  }
  return { trip, real, filled };
}

test('sans trou : distance juste, rien d\'ajouté', () => {
  const { trip, real, filled } = drive({ speed: (s) => 25 + 5 * Math.sin(s / 7), end: 1200e3 });
  near(trip.dist, real, 0.02); assert.equal(filled, 0); near(trip.moveSec, 1200, 1);
});
test('coupure de 5 min en roulant : la distance est retrouvée à 100 m près', () => {
  for (const c0 of [0, 3.04, 7.77]) {
    const { trip, real, filled } = drive({ speed: () => 24, on: (s) => s < 300 || s > 600, end: 1200e3, c0 });
    near(trip.dist, real, 0.06); near(filled, 2, 0.06); near(trip.filled, filled, 1e-9); near(trip.moveSec, 1200, 20);
  }
});
test('coupures courtes répétées : pas de dérive', () => {
  const { trip, real } = drive({ speed: () => 25, on: (s) => s % 60 < 50, end: 3600e3 });
  near(trip.dist, real, 0.11); // 25 km, 60 coupures de 10 s : rien ne se perd, même les morceaux de moins de 100 m
  const b = drive({ speed: () => 25, on: (s) => s % 20 < 17, end: 3600e3 }); near(b.trip.dist, b.real, 0.11);
});
test('coupure à l\'arrêt : rien d\'ajouté', () => {
  const { filled, trip, real } = drive({ speed: (s) => (s < 300 ? 20 : 0), on: (s) => s < 400 || s > 1000, end: 1100e3 });
  assert.equal(filled, 0); near(trip.dist, real, 0.02);
});
test('téléphone endormi : trames livrées en paquet au réveil, on attend un compteur frais', () => {
  // De 300 à 420 s, tout arrive d'un coup à 420 s.
  const { trip, real } = drive({ speed: () => 25, arrive: (t) => (t > 300e3 && t < 420e3 ? 420e3 + (t - 300e3) / 1e4 : t), end: 600e3 });
  near(trip.dist, real, 0.1);
});
test('compteur remis à zéro pendant la coupure, ou valeur absurde : rien d\'inventé', () => {
  assert.equal(drive({ speed: () => 20, on: (s) => s < 300 || s > 500, end: 600e3, reset: 400e3 }).filled, 0);
  const r = makeRide(), trip = { ...T(), dist: 2, ctr: { c: 2, tick: 2, d: 2, at: 0 } };
  r.speed(0, 10); assert.equal(r.counter(1500, 60e3, 90, trip), 0); // 88 km en 1 min
  assert.equal(trip.ctr.c, 90); // nouveau repère
});
test('plus de 20 min de trou : même trajet seulement s\'il a vraiment roulé', () => {
  const at = 1.7e12, mk = () => ({ ...T(), dist: 2, moveSec: 360, ctr: { c: 2, tick: 2, d: 2, at } });
  const go = (km, min) => { const r = makeRide(); r.speed(0, 0); return r.counter(1500, at + min * 60e3, 2 + km, mk()); };
  near(go(10, 30), 10, 0.06); assert.equal(go(1, 60), 0);
});
test('avant 1 s, le compteur n\'est pas cru ; après 3 s sans lui, on n\'attend plus', () => {
  const r = makeRide(), trip = { ...T(), ctr: { c: 0, tick: 0, d: 0, at: 0 } };
  assert.equal(r.settling(0), false); r.speed(0, 5); assert.ok(r.settling(500));
  assert.equal(r.counter(500, 600e3, 3, trip), 0); assert.equal(trip.ctr.c, 0);
  assert.equal(r.settling(3100), false); assert.ok(r.counter(3200, 600e3, 3, trip) > 3);
});
test('énergie : durée entre deux trames, rien après un trou ; oubli complet avec reset', () => {
  const r = makeRide(); assert.equal(r.power(0), 0); near(r.power(330), 0.33, 1e-9); assert.equal(r.power(9000), 0);
  r.reset(); assert.equal(r.power(9100), 0); assert.equal(r.speed(9100, 9).km, 0);
  const s = makeRide(); s.speed(0, 10); near(s.speed(500, 20).dv, 20, 1e-9);
  const t = { ...T(), dist: 2, moveSec: 360, wh: 30 }; fillGap(t, 1, 60); near(t.wh, 45, 1e-9); assert.equal(t.moveSec, 420); // jamais plus que la durée du trou
  const u = T(); fillGap(u, 1, 600); near(u.moveSec, 180, 1e-6); // trajet tout neuf : 20 km/h
});

test('rythme des trames : rien de fiable pendant 1,5 s après un trou ou un réveil', () => {
  const f = makeFlow(); assert.equal(f(1000), false); // première trame
  for (let t = 1330; t < 2000; t += 330) assert.equal(f(t), false);
  assert.equal(f(2510), true); assert.equal(f(3900), true); // 1,4 s : petit retard, pas un trou
  assert.deepEqual([60e3, 60e3 + 1, 60e3 + 2, 60e3 + 400, 61.2e3, 61.21e3, 61.6e3].map((t) => f(t)), [false, false, false, false, false, false, true]); // deux salves à 1,2 s d'écart
  assert.equal(f(62e3, 162e3), false); assert.equal(f(62.3e3, 162.3e3), false); assert.equal(f(63.6e3, 163.6e3), true); // horloge de la page arrêtée pendant la veille
});
