// Fausse trottinette : applique les trames reçues à son état, comme la vraie (vu dans le journal HCI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFrame } from '../app/protocol.js';
import { makeControl, PROFILES } from '../app/control.js';

function fake({ ignore = [] } = {}) {
  const state = { speed: 0, mode: 0, vmax: 25, cruise: false, kickStart: false, light: false, locked: false };
  const sent = [];
  const write = async (u8) => {
    const f = parseFrame(u8); sent.push(f.cmd);
    if (ignore.includes(f.cmd)) return;
    const d = f.data;
    ({ 0x36: () => (state.vmax = d[0]), 0x35: () => (state.mode = d[0]), 0x38: () => (state.cruise = d[0] !== 0),
      0x39: () => (state.kickStart = d[0] === 1), 0x33: () => (state.light = d[1] !== 0), 0x32: () => (state.locked = d[0] === 2) })[f.cmd]?.();
  };
  const mem = {};
  const storage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };
  const c = makeControl({ state, write, storage, delay: () => new Promise((r) => setTimeout(r, 1)), timeout: 50 });
  return { state, sent, c, mem };
}

test('profil Sport appliqué et vérifié', async () => {
  const { state, c } = fake();
  await c.apply({ ...PROFILES.sport, key: 'sport' });
  assert.deepEqual([state.mode, state.vmax, state.cruise, state.kickStart], [3, 40, true, false]);
});

test('commande ignorée par la trottinette → erreur, pas de faux succès', async () => {
  const { c } = fake({ ignore: [0x36] });
  await assert.rejects(c.apply(PROFILES.sport), /Vitesse max : non confirmé/);
});

test('bridage : 25 max, Boost interdit, profil bridé, persiste', async () => {
  const { state, c, mem } = fake();
  state.vmax = 40;
  await c.setBridage(true);
  assert.equal(state.vmax, 25); assert.equal(state.mode, 1);
  await c.apply(PROFILES.extreme);
  assert.deepEqual([state.mode, state.vmax], [3, 25]); // Sport bridé à 25
  await c.apply({ mode: 2 });
  assert.equal(state.mode, 1); // Race (35 fixe) remplacé par Éco
  await assert.rejects(c.setOne('mode', 2), /Race/);
  state.mode = 2; // quelqu'un appuie sur le bouton de mode de la trottinette
  assert.match(await c.tick(), /Bridage ré-appliqué/);
  assert.equal(state.mode, 1);
  await assert.rejects(c.startBoost(30), /Bridage/);
  await assert.rejects(c.setOne('vmax', 30), /Bridé/);
  state.vmax = 45; // quelqu'un remonte la vitesse avec l'app officielle
  assert.match(await c.tick(), /Bridage ré-appliqué/);
  assert.equal(state.vmax, 25);
  assert.equal(mem['ix4.bridage'], 'true');
});

test('Boost : plafond puis retour auto ; coupé par une alerte ; interdit si alerte', async () => {
  const { state, c } = fake();
  await c.apply(PROFILES.pluie); // élan activé
  await c.startBoost(0.05);
  assert.deepEqual([state.mode, state.vmax, state.kickStart], [3, 45, false]);
  await new Promise((r) => setTimeout(r, 80));
  assert.match(await c.tick(), /Fin du Boost/);
  assert.deepEqual([state.mode, state.vmax, state.kickStart], [0, 15, true]);
  await c.apply(PROFILES.eco);
  await c.startBoost(60);
  assert.match(await c.tick({ danger: true }), /coupé/);
  assert.deepEqual([state.mode, state.vmax], [1, 15]);
  await assert.rejects(c.startBoost(30, { danger: true }), /Alerte/);
});

test('Extrême bloqué si alerte, et coupé vers Sport si alerte en route', async () => {
  const { state, c } = fake();
  await assert.rejects(c.apply(PROFILES.extreme, { danger: true }), /Alerte/);
  await c.apply({ ...PROFILES.extreme, key: 'extreme' });
  assert.equal(state.vmax, 45);
  assert.match(await c.tick({ danger: true }), /Sport/);
  assert.equal(state.vmax, 40);
});

test('en roulant : pas de hausse de vitesse, pas de verrou', async () => {
  const { state, c, sent } = fake();
  state.speed = 30;
  await assert.rejects(c.setOne('lock', true), /Ralentis/);
  await assert.rejects(c.apply(PROFILES.extreme), /réduire/);
  state.mode = 3; state.vmax = 30;
  await assert.rejects(c.setOne('mode', 2), /Ralentis/); // Race = 35 > 30
  await c.setOne('vmax', 20); // réduire : permis
  await c.setOne('mode', 0); // Marche = 15 : permis
  assert.deepEqual([state.mode, state.vmax], [0, 20]);
  assert.ok(!sent.includes(0x32));
});

test('sauvegarde des réglages d\'origine une seule fois', async () => {
  const { state, c } = fake();
  const o = c.saveOrigin();
  state.vmax = 40;
  assert.deepEqual(c.saveOrigin(), o);
  assert.equal(o.vmax, 25);
});

test('préchauffage : ÉCO à froid, profil choisi une fois chaud, Boost bloqué entre-temps', async () => {
  const { state, c } = fake();
  Object.assign(state, { mode: 3, vmax: 45, motorTemp: 18 });
  c.setWarmup({ on: true, profile: 'sport' });
  assert.match(await c.tick(), /Préchauffage/);
  assert.equal(state.mode, 1);
  await assert.rejects(c.startBoost(30), /Préchauffage/);
  state.mode = 3; // bouton Sport de la trottinette pendant la chauffe
  assert.match(await c.tick(), /ré-appliqué/); assert.equal(state.mode, 1);
  state.motorTemp = 31; state.speed = 30; // chaud, en roulant
  assert.match(await c.tick(), /Moteur chaud/);
  assert.deepEqual([state.mode, state.vmax], [3, 40]);
  assert.equal(await c.tick(), null);
  c.warmReset(); assert.equal(await c.tick(), null); // reconnexion moteur déjà chaud : rien
});

test('préchauffage : rien sans liaison ni sans réglage', async () => {
  const { state, c } = fake();
  state.motorTemp = 10;
  assert.equal(await c.tick(), null); // pas activé
  c.setWarmup({ on: true, profile: 'sport' });
  assert.equal(await c.tick({ live: false }), null);
});

test('sous 20 km/h : tous les réglages permis', async () => {
  const { state, c } = fake();
  state.speed = 18; state.mode = 1; state.vmax = 25;
  await c.setOne('mode', 3); // hausse permise en roulant doucement
  await c.setOne('cruise', true);
  assert.deepEqual([state.mode, state.cruise], [3, true]);
});

test('bridée sur la trottinette (lecture 62 = 25) : profils et Boost plafonnés à 25, 45 refusé', async () => {
  const { state, c } = fake();
  state.speedMax = 25;
  await c.apply(PROFILES.extreme);
  assert.deepEqual([state.mode, state.vmax], [3, 25]); // pas d'envoi de 45 que la trottinette refuserait
  await assert.rejects(c.setOne('vmax', 45), /Bridée sur la trottinette/);
  await c.setOne('vmax', 20); assert.equal(state.vmax, 20);
  await c.startBoost(30); assert.equal(state.vmax, 25); await c.stopBoost();
});

test('bridage appli + trottinette déjà bridée : mode gardé, Race (15) permis', async () => {
  const { state, c } = fake();
  Object.assign(state, { speedMax: 25, mode: 2, vmax: 25 });
  await c.setBridage(true);
  assert.deepEqual([state.mode, state.vmax], [2, 25]); // pas forcé en ÉCO (10 km/h)
  await c.setOne('mode', 0); await c.setOne('mode', 2); assert.equal(state.mode, 2);
  assert.equal(await c.tick(), null); // Race à 15 ne casse pas le bridage
  state.speedMax = undefined; // trottinette débridée : Race = 35, interdit comme avant
  await assert.rejects(c.setOne('mode', 2), /Race/);
});

test('vers Sport : vitesse max envoyée avant le mode (jamais 45 km/h entre les deux)', async () => {
  const { state, c, sent } = fake();
  state.vmax = 45;
  await c.apply({ ...PROFILES.sport, vmax: 25 });
  assert.deepEqual(sent.slice(0, 2), [0x36, 0x35]);
  sent.length = 0; await c.apply(PROFILES.eco);
  assert.equal(sent[0], 0x35); // en quittant Sport : le mode d'abord
});

test('Boost : un départ raté est défait, un retour raté est réessayé', async () => {
  const ignore = [], { state, c } = fake({ ignore });
  await c.apply(PROFILES.eco); // mode 1, vmax 25
  ignore.push(0x35); // la trottinette n'obéit plus au mode
  await assert.rejects(c.startBoost(30), /non confirmé/); // vmax 45 posé, mode refusé
  assert.equal(c.boost.end, 1); // marqué fini
  assert.match(await c.tick(), /Fin du Boost/);
  assert.deepEqual([state.mode, state.vmax, c.boost.end], [1, 25, 0]);

  ignore.length = 0;
  await c.startBoost(0.01);
  await new Promise((r) => setTimeout(r, 20));
  ignore.push(0x35);
  await assert.rejects(c.tick(), /non confirmé/);
  assert.ok(c.boost.end); // toujours à défaire
  assert.equal(await c.tick({ live: false }), null); // sans liaison : rien n'est tenté
  ignore.length = 0;
  assert.match(await c.tick(), /Fin du Boost/);
  assert.deepEqual([state.mode, c.boost.end], [1, 0]);
});
