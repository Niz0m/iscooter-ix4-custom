// Alertes de conduite : une annonce au franchissement du seuil, réarmée seulement avec une marge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAlerter, makeMilestones, makeBurst, REPEAT_MS } from '../app/alerts.js';

const base = { battery: 50, battLow: 20, speed: 10, over: 30, motorTemp: 40, warn: 80, hot: 100 };

test('batterie faible : une seule annonce, pas à chaque trame', () => {
  const f = makeAlerter();
  assert.deepEqual(f({ ...base, battery: 20 }, 0), ['batt']);
  assert.deepEqual(f({ ...base, battery: 19 }, 1000), []);
  assert.deepEqual(f({ ...base, battery: 21 }, 2000), []); // pas réarmée : 21 % est dans la marge
});

test('survitesse : réarmée après être repassé 2 km/h sous le seuil, et au plus une fois par minute', () => {
  const f = makeAlerter();
  assert.deepEqual(f({ ...base, speed: 31 }, 0), ['over']);
  f({ ...base, speed: 27 }, 1000);
  assert.deepEqual(f({ ...base, speed: 32 }, 2000), []); // trop tôt
  f({ ...base, speed: 27 }, 3000);
  assert.deepEqual(f({ ...base, speed: 32 }, REPEAT_MS + 10), ['over']);
});

test('survitesse désactivée (0) : jamais d\'alerte', () => {
  assert.deepEqual(makeAlerter()({ ...base, over: 0, speed: 45 }, 0), []);
});

test('retour trop long : une annonce, réarmée quand il redevient possible', () => {
  const f = makeAlerter();
  assert.deepEqual(f({ ...base, back: false }, 0), []); assert.deepEqual(f({ ...base, back: true }, 1), ['back']);
  assert.deepEqual(f({ ...base, back: true }, 2), []); f({ ...base, back: false }, 3);
  assert.deepEqual(f({ ...base, back: true }, REPEAT_MS + 10), ['back']);
});

test('moteur : chaud puis brûlant', () => {
  const f = makeAlerter();
  assert.deepEqual(f({ ...base, motorTemp: 82 }, 0), ['warm']);
  assert.deepEqual(f({ ...base, motorTemp: 101 }, 1000), ['hot']);
  assert.deepEqual(f({ ...base, motorTemp: 99 }, 2000), []);
});

test('données absentes : rien', () => {
  assert.deepEqual(makeAlerter()({ battLow: 20, over: 30, warn: 80, hot: 100 }, 0), []);
});

test('point de route : une annonce par palier, rien à la reprise, après une remise à zéro ou trop tard', () => {
  const f = makeMilestones();
  assert.equal(f(7.3, 0, 'a'), null); // coupé
  assert.equal(f(7.3, 2, 'a'), null); assert.equal(f(7.9, 2, 'a'), null); assert.equal(f(8.01, 2, 'a'), 8); assert.equal(f(7.98, 2, 'a'), null);
  assert.equal(f(8.01, 2, 'a'), null); // distance corrigée : pas deux fois
  assert.equal(f(13, 2, 'a'), null); assert.equal(f(14.1, 2, 'a'), 14); // rattrapé après une coupure : 12 km est loin derrière
  assert.equal(f(0.1, 2, 'b'), null); assert.equal(f(2, 2, 'b'), 2); // autre trajet
  assert.equal(f(7.3, 2, 'a'), null); // retour au premier
  assert.equal(f(7.5, 1, 'a'), null); assert.equal(f(8, 1, 'a'), 8); // réglage changé en route
});

test('défaut répété : 3 fois en 10 s, puis disparaît tout seul', () => {
  const b = makeBurst();
  b.add(0); b.add(11e3); assert.equal(b.on(11e3), false); // isolées : rien
  b.add(12e3); b.add(13e3); assert.equal(b.on(13e3), true); assert.equal(b.on(22.9e3), true);
  assert.equal(b.on(23e3), false);
  const c = makeBurst(); let off = 0; for (let ms = 0; ms < 60e3; ms += 500) { if (ms % 4000 === 0) c.add(ms); if (ms > 8000 && !c.on(ms)) off++; } assert.equal(off, 0); // une toutes les 4 s : ne clignote pas
  for (let i = 0; i < 100; i++) b.add(30e3 + i * 300); assert.equal(b.on(60e3), true); assert.equal(b.on(75e3), false); // en continu
});
