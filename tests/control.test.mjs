// Fausse trottinette : applique les trames reçues à son état, comme la vraie (vu dans le journal HCI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFrame } from '../app/protocol.js';
import { makeControl, PROFILES, WARM_MAX_MS, WARM_GAP_MS } from '../app/control.js';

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
  assert.equal(await c.tick({ fresh: false }), null); // vitesse inconnue (trottinette muette) : le préchauffage ne change rien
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

/* ---- Boost : la trottinette ne doit jamais rester en Sport 45 ---- */
const again = (mem, state, opts = {}) => { // appli rechargée : nouvelle mémoire, même stockage, même trottinette
  const write = async (u8) => { const f = parseFrame(u8), d = f.data; ({ 0x36: () => (state.vmax = d[0]), 0x35: () => (state.mode = d[0]), 0x39: () => (state.kickStart = d[0] === 1) })[f.cmd]?.(); };
  return makeControl({ state, write, storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, delay: () => new Promise((r) => setTimeout(r, 1)), timeout: 50, ...opts });
};

test('appli fermée en plein Boost : les réglages d\'avant reviennent à la connexion suivante', async () => {
  const { state, c, mem } = fake();
  await c.apply(PROFILES.pluie); await c.startBoost(60);
  assert.equal(state.vmax, 45);
  const c2 = again(mem, state);
  assert.equal(await c2.tick({ live: false }), null); assert.equal(state.vmax, 45); // pas encore connectée
  assert.match(await c2.tick(), /Fin du Boost/);
  assert.deepEqual([state.mode, state.vmax, state.kickStart], [0, 15, true]);
  assert.equal(await again(mem, state).tick(), null); // une seule fois
});

test('Boost interrompu puis vitesse baissée à la main : la reprise ne la remonte jamais', async () => {
  const { state, c, mem } = fake();
  await c.apply(PROFILES.sport); await c.startBoost(60);
  state.mode = 1; // Éco choisi sur la trottinette, appli fermée
  assert.equal(await again(mem, state).tick(), 'Fin du Boost');
  assert.deepEqual([state.mode, state.vmax], [1, 40]); assert.equal(mem['ix4.boost'], 'null'); // mode gardé ; vitesse max défaite, le bouton Sport ne donnera pas 45
});

test('réglage choisi pendant le Boost : gardé à la fin, vitesse max d\'avant remise', async () => {
  const { state, c } = fake();
  await c.apply(PROFILES.sport); await c.startBoost(60);
  state.speed = 38; await c.setOne('mode', 1); // on ralentit en roulant
  assert.match(await c.tick(), /Fin du Boost/);
  assert.deepEqual([state.mode, state.vmax], [1, 40]);
  state.speed = 0;
  await c.apply(PROFILES.sport); await c.startBoost(60); await c.apply(PROFILES.pluie); await c.tick();
  assert.deepEqual([state.mode, state.vmax, state.kickStart], [0, 15, true]);
});

test('Boost refusé tant que les réglages actuels sont inconnus', async () => {
  const { state, sent, c } = fake();
  delete state.mode; delete state.vmax;
  await assert.rejects(c.startBoost(30), /Attends/); assert.equal(sent.length, 0);
});

test('démo : ni origine, ni profil actif, ni Boost ne passent à la vraie trottinette', async () => {
  let sim = true;
  const mem = {}, state = { speed: 0, mode: 3, vmax: 45, cruise: false, kickStart: false }, c = again(mem, state, { sim: () => sim });
  c.saveOrigin(); await c.apply({ ...PROFILES.extreme, key: 'extreme' }); await c.startBoost(60);
  assert.equal(c.origin(), null); assert.deepEqual(mem, {});
  sim = false; c.forget(); Object.assign(state, { mode: 1, vmax: 20 }); // vraie trottinette, en Éco
  assert.equal(await c.tick({ danger: true }), null);
  assert.deepEqual([state.mode, state.vmax], [1, 20]);
  c.saveOrigin(); assert.equal(c.origin().vmax, 20);
});

test('verrou : refusé en roulant, même doucement ; déverrouiller reste permis', async () => {
  const { state, c } = fake();
  state.speed = 12;
  await assert.rejects(c.setOne('lock', true), /Arrête-toi/);
  state.locked = true; await c.setOne('lock', false); assert.equal(state.locked, false);
  state.speed = 0; await c.setOne('lock', true); assert.equal(state.locked, true);
});

test('vitesse inconnue (trottinette muette) : baisser reste permis, monter non, et rien d\'autre n\'est touché', async () => {
  const { state, c, sent } = fake();
  Object.assign(state, { mode: 3, vmax: 45 }); delete state.speed;
  await assert.rejects(c.startBoost(30), /Attends/);
  await assert.rejects(c.setOne('cruise', true), /Attends/);
  await c.apply(PROFILES.sport); // 45 → 40 : permis, sans régulateur ni démarrage (on roule peut-être)
  assert.deepEqual([state.vmax, state.cruise], [40, false]); assert.deepEqual(sent, [0x36]);
  await assert.rejects(c.apply(PROFILES.extreme), /Attends/); assert.equal(state.vmax, 40);
  await c.setOne('mode', 1); assert.equal(state.mode, 1);
  delete state.mode; delete state.vmax; // liaison à peine ouverte
  await assert.rejects(c.apply(PROFILES.pluie), /Attends/); await assert.rejects(c.setOne('mode', 0), /Attends/);
});
test('Boost : l\'arrêter reste possible quand la trottinette devient muette', async () => {
  const { state, c } = fake(); Object.assign(state, { mode: 1, vmax: 30 });
  await c.startBoost(60); assert.equal(state.vmax, 45); delete state.speed;
  await c.stopBoost(); assert.deepEqual([state.mode, state.vmax, c.boost.end], [1, 30, 0]);
});

test('Boost arrêté pendant son lancement : attendu puis fait, jamais « réglage en cours »', async () => {
  const { state, c } = fake(); Object.assign(state, { mode: 1, vmax: 30, kickStart: true });
  const start = c.startBoost(30), stop = c.cancelBoost();
  await assert.rejects(c.stopBoost(), /déjà en cours/); // sans attendre : refusé
  await Promise.all([start, stop]);
  assert.deepEqual([state.mode, state.vmax, state.kickStart, c.boost.end], [1, 30, true, 0]);
});

test('Boost : liaison perdue pendant le départ → rien n\'est cru « remis », les réglages sont renvoyés au retour', async () => {
  let up = true; const state = { speed: 0, mode: 1, vmax: 30, kickStart: true }, scoot = { ...state }, mem = {};
  const write = async (u8) => {
    if (!up) throw new Error('liaison perdue');
    const f = parseFrame(u8); ({ 0x36: () => (scoot.vmax = f.data[0]), 0x35: () => (scoot.mode = f.data[0]), 0x39: () => (scoot.kickStart = f.data[0] === 1) })[f.cmd]();
    if (c.boost.end > 1) up = false; // reçu, mais la liaison tombe avant la relecture
  };
  const c = makeControl({ state, write, storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, delay: () => new Promise((r) => setTimeout(r, 1)), timeout: 20 });
  const start = c.startBoost(30), stop = c.cancelBoost();
  await Promise.all([assert.rejects(start, /non confirmé/), assert.rejects(stop, /liaison perdue/)]);
  assert.equal(scoot.vmax, 45); assert.equal(c.boost.end, 1); assert.notEqual(mem['ix4.boost'], 'null'); // toujours à défaire
  up = true; assert.equal(await c.tick({}), 'Fin du Boost'); // état lu encore en retard (30) : renvoyé quand même
  assert.deepEqual([scoot.mode, scoot.vmax, scoot.kickStart, c.boost.end], [1, 30, true, 0]);
});
test('démo quittée pendant le départ du Boost : plus rien à défaire, pas d\'erreur ensuite', async () => {
  let demo = true; const c = makeControl({ state: { speed: 0, mode: 1, vmax: 30, kickStart: true }, write: async () => {}, sim: () => demo, storage: { getItem: () => null, setItem() {} }, delay: () => new Promise((r) => setTimeout(r, 1)), timeout: 20 });
  const start = c.startBoost(30); c.forget(); demo = false; await assert.rejects(start);
  assert.equal(c.boost.end, 0); assert.equal(await c.tick({}), null);
});

test('préchauffage : une allure lente choisie entre-temps reste une fois le moteur chaud', async () => {
  const cold = () => { const f = fake(); Object.assign(f.state, { mode: 1, vmax: 30, motorTemp: 18 }); f.c.setWarmup({ on: true, profile: 'sport' }); return f; };
  const hot = async ({ state, c }) => { state.motorTemp = 31; assert.equal(await c.tick(), null); assert.equal(c.warm.phase, 'done'); };
  let f = cold(); await f.c.tick(); await f.c.apply({ ...PROFILES.pluie, key: 'pluie' }); // profil lent dans l'appli
  await hot(f); assert.deepEqual([f.state.mode, f.state.vmax], [0, 15]);
  f = cold(); await f.c.tick(); f.state.mode = 0; // bouton de la trottinette
  await hot(f); assert.equal(f.state.mode, 0);
  f = cold(); await f.c.tick(); await f.c.setOne('vmax', 20); // vitesse max baissée : le profil prévu, mais à 20
  f.state.motorTemp = 31; assert.match(await f.c.tick(), /Moteur chaud/); assert.deepEqual([f.state.mode, f.state.vmax], [3, 20]);
  f = cold(); await f.c.tick(); await f.c.apply({ mode: 3, vmax: 28 }); assert.match(await f.c.tick(), /ré-appliqué/); // profil perso à 28 : ÉCO d'abord, 28 ensuite, pas 40
  f.state.motorTemp = 31; assert.match(await f.c.tick(), /Moteur chaud/); assert.deepEqual([f.state.mode, f.state.vmax], [3, 28]);
  f = cold(); await f.c.tick(); await f.c.setOne('mode', 1); await hot(f); assert.equal(f.state.mode, 1); // ÉCO choisi exprès
  f = cold(); await f.c.tick(); await f.c.apply(PROFILES.pluie); f.state.mode = 1; await f.c.tick(); // Pluie, puis bouton vers ÉCO
  await hot(f); assert.equal(f.state.mode, 1);
  f = cold(); await f.c.tick(); await f.c.apply(PROFILES.pluie); await f.c.apply(PROFILES.sport); // puis un choix rapide : le profil prévu suivra
  assert.match(await f.c.tick(), /ré-appliqué/);
  f.state.motorTemp = 31; assert.match(await f.c.tick(), /Moteur chaud/); assert.deepEqual([f.state.mode, f.state.vmax], [3, 40]);
});

test('préchauffage : au départ, un mode plus lent qu\'ÉCO n\'est pas remonté', async () => {
  for (const [mode, vmax] of [[0, 45], [3, 15]]) {
    const { state, sent, c } = fake();
    Object.assign(state, { mode, vmax, motorTemp: 18 }); c.setWarmup({ on: true, profile: 'sport' });
    assert.equal(await c.tick(), null); assert.deepEqual([c.warm.phase, sent.length], ['warming', 0]);
    state.motorTemp = 31; assert.equal(await c.tick(), null); assert.deepEqual([state.mode, state.vmax, sent.length], [mode, vmax, 0]);
  }
  const { state, sent, c } = fake();
  Object.assign(state, { mode: null, motorTemp: 18 }); c.setWarmup({ on: true, profile: 'sport' });
  assert.equal(await c.tick(), null); assert.deepEqual([c.warm.phase, sent.length], ['off', 0]); // mode pas encore lu : on attend
});

test('préchauffage : recommence après une longue coupure, pas après une petite', async () => {
  const { state, c } = fake();
  Object.assign(state, { mode: 1, motorTemp: 18 }); c.setWarmup({ on: true, profile: 'sport' });
  await c.tick(); c.warm.since -= WARM_MAX_MS + 1; assert.match(await c.tick(), /Moteur chaud/); // hiver : 10 min sans chauffer
  c.warm.seen -= 5 * 60e3; assert.equal(await c.tick(), null); assert.equal(state.mode, 3);
  c.warm.seen -= WARM_GAP_MS + 1; assert.equal(await c.tick(), 'Préchauffage'); assert.equal(state.mode, 1);
});

test('Extrême et alerte : trottinette sur un mode plus lent, rien n\'est envoyé ; retour en Sport, coupure', async () => {
  const { state, sent, c } = fake();
  await c.apply({ ...PROFILES.extreme, key: 'extreme' });
  state.mode = 0; state.speed = 14; const n = sent.length;
  assert.equal(await c.tick({ danger: true }), null); assert.equal(state.mode, 0);
  state.speed = 30; assert.equal(await c.tick({ danger: true }), null); assert.equal(sent.length, n);
  state.mode = 3; assert.match(await c.tick({ danger: true }), /Extrême coupé/); assert.equal(state.vmax, 40);
});

test('préchauffage : le temps sans liaison ne compte pas ; ÉCO pas reçu, réessayé', async () => {
  const { state, c } = fake();
  Object.assign(state, { mode: 1, motorTemp: 10 }); c.setWarmup({ on: true, profile: 'sport' }); await c.tick();
  c.warm.seen -= 15 * 60e3; c.warm.since -= 16 * 60e3; assert.equal(await c.tick(), null); assert.equal(c.warm.phase, 'warming'); // 1 min de chauffe, 15 min coupée
  const mute = [0x35], f = fake({ ignore: mute }); Object.assign(f.state, { mode: 3, vmax: 25, motorTemp: 10 }); f.c.setWarmup({ on: true, profile: 'sport' });
  await assert.rejects(f.c.tick(), /non confirmé/); mute.length = 0; assert.equal(await f.c.tick(), 'Préchauffage'); assert.equal(f.state.mode, 1);
});

test('fin du Boost : mode plus lent choisi au bouton pendant le Boost, gardé', async () => {
  const { state, c } = fake(); Object.assign(state, { mode: 3, vmax: 40, kickStart: true });
  await c.startBoost(30); state.mode = 0; c.boost.end = 1;
  assert.equal(await c.tick(), 'Fin du Boost'); assert.deepEqual([state.mode, state.vmax, state.kickStart], [0, 40, true]);
  await c.startBoost(30); state.mode = null; c.boost.end = 1; assert.equal(await c.tick(), null); // reconnexion : mode pas encore relu
  state.mode = 3; assert.equal(await c.tick(), 'Fin du Boost'); assert.deepEqual([state.mode, state.vmax], [0, 40]);
});

test('démo quittée en plein réglage : la suite ne part jamais vers la vraie trottinette', async () => {
  const demoS = { speed: 0, mode: 1, vmax: 30, kickStart: true, cruise: false }, sent = []; let demo = true;
  const c = makeControl({ state: demoS, write: async (u) => { if (!demo) sent.push(u); else { const f = parseFrame(u); if (f.cmd === 0x36) demoS.vmax = f.data[0]; } }, sim: () => demo,
    storage: { getItem: () => null, setItem() {} }, delay: () => new Promise((r) => setTimeout(r, 1)), timeout: 50 });
  c.forget(true); const start = c.startBoost(30); await new Promise((r) => setTimeout(r, 0));
  demo = false; Object.assign(demoS, { mode: 1, vmax: 45 }); c.forget(); // la vraie revient, vitesse max déjà à 45
  await assert.rejects(start, /Démo terminée/); await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(sent, []); assert.equal(c.boost.end, 0);
});

test('préchauffage : le choix du pilote survit à une démo et à un rechargement', async () => {
  const { state, c, mem } = fake(); Object.assign(state, { mode: 1, vmax: 30, motorTemp: 18 }); c.setWarmup({ on: true, profile: 'sport' });
  await c.tick(); await c.setOne('vmax', 20); c.forget(true); c.forget(); assert.equal(c.warm.phase, 'warming');
  const c2 = again(mem, state); await c2.tick(); state.motorTemp = 31; state.cruise = true;
  assert.match(await c2.tick(), /Moteur chaud/); assert.equal(state.vmax, 20);
  const c3 = again(mem, state); state.motorTemp = 18; await c3.tick(); assert.equal(c3.warm.choice, null); // chauffe suivante : ancien choix oublié
});
