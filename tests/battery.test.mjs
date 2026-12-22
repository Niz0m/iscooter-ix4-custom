// Santé de la batterie (estimation) : résistance interne par −ΔU/ΔI, médiane, suivi par jour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellV, makeResistance, median, addDay, trend, makeCapacity, chargeH } from '../app/battery.js';

test('tension par élément (13S)', () => {
  assert.equal(cellV(54.6), 4.2);
  assert.equal(cellV(0), null);
});

test('accélération : la chute de tension donne la résistance', () => {
  const r = makeResistance();
  assert.equal(r.feed(0, 50.0, 1), null); // première trame : rien à comparer
  const v = r.feed(330, 48.6, 15); // +14 A, −1,4 V → 0,1 Ω
  assert.ok(Math.abs(v - 0.1) < 1e-9);
  assert.equal(r.median(), v);
});

test('mesures refusées : petit écart, trames trop espacées, sens incohérent, valeur absurde', () => {
  const r = makeResistance();
  r.feed(0, 50, 1); assert.equal(r.feed(330, 49.9, 3), null); // ΔI = 2 A
  r.feed(1000, 50, 1); assert.equal(r.feed(4000, 48, 15), null); // 3 s d'écart
  r.feed(5000, 48, 1); assert.equal(r.feed(5330, 50, 15), null); // tension qui monte avec le courant
  r.feed(6000, 50, 1); assert.equal(r.feed(6330, 30, 15), null); // 1,4 Ω : faux
  r.feed(7000, 50, 1); assert.equal(r.feed(7330, null, 15), null);
  assert.deepEqual(r.vals, []);
});

test('médiane : insensible à une mesure aberrante', () => {
  assert.ok(Math.abs(median([0.1, 0.11, 0.12, 0.9]) - 0.115) < 1e-12);
  assert.equal(median([0.2]), 0.2);
  assert.equal(median([]), null);
});

test('historique : une valeur par jour, assez de mesures exigées', () => {
  let h = addDay([], '2026-12-01', Array(5).fill(0.1));
  assert.deepEqual(h, []);
  h = addDay(h, '2026-12-01', Array(12).fill(0.1));
  h = addDay(h, '2026-12-01', Array(12).fill(0.12)); // même jour : remplacée
  assert.equal(h.length, 1); assert.equal(h[0].r, 0.12);
});

test('évolution : +20 % entre les premiers et les derniers jours', () => {
  let h = [];
  for (let d = 1; d <= 10; d++) h = addDay(h, `2026-01-${String(d).padStart(2, '0')}`, Array(10).fill(d <= 5 ? 0.1 : 0.12));
  assert.deepEqual(trend(h), { pct: 20, since: '2026-01-01' });
  assert.equal(trend(h.slice(0, 9)), null);
});

test('historique : appli relancée le même jour, la valeur la mieux mesurée reste', () => {
  const h = addDay(addDay([], '2026-12-01', Array(80).fill(0.1)), '2026-12-01', Array(10).fill(0.3));
  assert.deepEqual([h.length, h[0].r, h[0].n], [1, 0.1, 80]);
});

test('capacité : énergie sortie par % de batterie', () => {
  const c = makeCapacity(); let now = 0; // 720 Wh, croisière 600 W, 3 s de roue libre toutes les 30 s ; le % plonge de 2 points en plein effort
  const ride = (pct, start) => { let used = 0; for (; used < pct * 7.2; now++) { const w = now % 30 < 3 ? 0 : 600; used += w / 3600; c.feed(now, Math.ceil(start - used / 7.2) - (w ? 2 : 0), w); } };
  ride(6, 90.4); assert.equal(c.full(), null); now += 3600; // une heure garée
  ride(8, 84); now += 3600; ride(9, 76); now += 3600; ride(9, 100); // rechargée entre les deux
  assert.ok(Math.abs(c.full() - 720) < 30, String(c.full()));
});
test('capacité : froid, relevé impossible, vieux % après une coupure', () => {
  let now = 0; const cold = makeCapacity();
  for (let i = 0; i < 27 * 260; i++) cold.feed(++now, 90 - Math.floor(i / 260), 90 * 0.85, 0.85); // 6,5 Wh par %, 85 % à 0 °C
  assert.ok(Math.abs(cold.full() - 650) < 5, String(cold.full()));
  const c = makeCapacity(); let n = 0;
  for (let i = 0; i < 30; i++) n += c.feed(i, 100 - i, 100); // 1 % par seconde : % recalé, pas de l'énergie
  c.feed(100, 60, 0); c.feed(101, 55, 0); for (let i = 0; i < 9; i++) n += c.feed(102 + i, 55, 0); // trame de puissance avant le nouveau %
  assert.equal(n, 0); assert.equal(c.feed(200, null, 1), false);
  assert.equal(makeCapacity({ wh: 130, pct: 20 }).full(), 650);
});

test('temps de charge : 7 h pour tout le pack, à la demi-heure', () => {
  assert.deepEqual([0, 20, 34, 50, 96, 100].map(chargeH), [7, 5.5, 4.5, 3.5, 0.5, 0.5]);
});
