// Alertes de conduite : une annonce au franchissement du seuil, réarmée seulement avec une marge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAlerter, REPEAT_MS } from '../app/alerts.js';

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
