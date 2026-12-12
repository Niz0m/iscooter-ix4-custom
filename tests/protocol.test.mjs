// node --test tests/   — trames réelles capturées sur l'iX4 le 2026-11-30
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFrame, decodeReport, decodeLimits, buildFrame, fromHex, hex, CMD, capOf } from '../app/protocol.js';

test('commandes = octets exacts de l\'app officielle (journal HCI)', () => {
  const cases = [
    [CMD.vmax(45), '1a a1 36 02 01 2d 6f e1 1f f1'], [CMD.vmax(15), '1a a1 36 02 01 0f ef f8 1f f1'],
    [CMD.cruise(true), '1a a1 38 02 02 05 03 66 ec 1f f1'], [CMD.cruise(false), '1a a1 38 02 02 00 03 65 bc 1f f1'],
    [CMD.kickStart(true), '1a a1 39 02 02 01 00 19 ed 1f f1'], [CMD.kickStart(false), '1a a1 39 02 02 00 00 18 7d 1f f1'],
    [CMD.mode(0), '1a a1 35 02 02 00 00 08 7c 1f f1'], [CMD.mode(1), '1a a1 35 02 02 01 00 09 ec 1f f1'],
    [CMD.mode(2), '1a a1 35 02 02 02 00 09 1c 1f f1'], [CMD.mode(3), '1a a1 35 02 02 03 00 08 8c 1f f1'],
    [CMD.light(true), '1a a1 33 02 06 00 fa 00 00 00 00 75 cc 1f f1'], [CMD.light(false), '1a a1 33 02 06 00 00 00 00 00 00 ad d8 1f f1'],
    [CMD.lock(true), '1a a1 32 02 01 02 2f 0d 1f f1'], [CMD.lock(false), '1a a1 32 02 01 00 ae cc 1f f1'],
    [CMD.heartbeat(), '1a a1 10 01 00 71 95 1f f1'],
  ];
  for (const [f, s] of cases) assert.equal(hex(f), s);
  assert.deepEqual(CMD.hello().map(hex), ['1a a1 41 02 01 00 b4 48 1f f1', '1a a1 30 02 01 01 6e b4 1f f1']);
});

test('liste blanche : valeurs dangereuses refusées', () => {
  for (const v of [0, 46, 60, 255, 25.5, -1, '25']) assert.throws(() => CMD.vmax(v));
  for (const v of [4, -1, 0x80, 1.5]) assert.throws(() => CMD.mode(v));
  for (const k of ['cruise', 'kickStart', 'light', 'lock']) assert.throws(() => CMD[k](1));
});

const R = (s) => decodeReport(parseFrame(fromHex(s)));

test('repos : état 0x20', () => {
  assert.deepEqual(R('1a a1 20 03 12 00 00 00 53 00 00 00 19 00 00 00 00 20 20 20 02 03 0d 03 0a 1f f1'), {
    light: false, rearLight: false, moodLight: false, rightIndicatorRaw: false, leftIndicatorRaw: false,
    brake: false, locked: false, battery: 83, speed: 0, vmax: 25,
    mode: 0, cruise: false, kickStart: false,
  });
});

test('octet 5 = masque d\'éclairage (APK 1.0.20 + capture 2026-12-01)', () => {
  const lights = (m) => {
    const r = decodeReport(parseFrame(buildFrame(0x20, 0x03, [m, 0, 0, 83, 0, 0, 0, 25, 0, 0, 0, 0, 0x20, 0x20, 0x20, 2, 3, 0x0d])));
    return [r.light, r.rearLight, r.moodLight, r.rightIndicatorRaw, r.leftIndicatorRaw];
  };
  //                      phare  arrière ambiance bit02  bit04
  assert.deepEqual(lights(0x00), [false, false, false, false, false]);
  assert.deepEqual(lights(0x02), [false, false, false, true, false]); // clignotant seul : phare éteint
  assert.deepEqual(lights(0x04), [false, false, false, false, true]); // clignotant seul : phare éteint
  assert.deepEqual(lights(0x08), [false, true, false, false, false]);
  assert.deepEqual(lights(0x10), [true, false, false, false, false]);
  assert.deepEqual(lights(0x18), [true, true, false, false, false]); // phare allumé par l'app
  assert.deepEqual(lights(0x19), [true, true, true, false, false]); // phare allumé par le bouton
});

test('repos : moteur 0x21 (app : 51,9 V, 666 km, 25 °C)', () => {
  assert.deepEqual(R('1a a1 21 03 12 00 00 46 14 00 00 00 00 9a 02 00 00 00 00 19 0f 03 0d 58 2b 1f f1'), {
    power: 0, voltage: 51.9, current: 0, trip: 0, odo: 666, motorTemp: 25,
  });
});

test('haute vitesse : octet haut en 13 (écran trottinette : 45 max)', () => {
  const at45 = R('1a a1 20 03 12 00 00 00 50 c2 93 00 2d 01 00 03 80 20 20 20 02 03 0d a8 e9 1f f1');
  assert.equal(at45.speed, 45);
  assert.equal(at45.vmax, 45);
  assert.equal(at45.mode, 3);
  assert.equal(R('1a a1 20 03 12 00 00 00 50 76 1b 00 2d 01 00 03 80 20 20 20 02 03 0d 98 ba 1f f1').speed, 37.4);
  assert.equal(R('1a a1 20 03 12 00 00 00 52 a1 b1 00 2d 00 00 03 80 20 20 20 02 03 0d 4a 9b 1f f1').speed, 16.1);
  // la trame qui affichait « 3155 » : l'octet 10 n'est pas la vitesse
  assert.ok(R('1a a1 20 03 12 00 00 00 50 c2 c0 00 2d 01 00 03 80 20 20 20 02 03 0d a6 ac 1f f1').speed <= 45);
});

test('en charge : 97,8 W, 1,90 A, 51,5 V, trajet 0,3 km', () => {
  const r = R('1a a1 21 03 12 d2 03 1e 14 be 00 03 00 9a 02 00 00 00 00 19 0f 03 0d c5 a9 1f f1');
  assert.deepEqual([r.power, r.current, r.voltage, r.trip], [97.8, 1.9, 51.5, 0.3]);
});

test('gâchette roue levée : 15,0 km/h', () => {
  assert.equal(R('1a a1 20 03 12 00 00 00 53 96 00 00 19 00 00 00 00 20 20 20 02 03 0d c8 83 1f f1').speed, 15);
});

test('charge : 0,30 A, 15,5 W', () => {
  const r = R('1a a1 21 03 12 9b 00 46 14 1e 00 00 00 9a 02 00 00 00 00 19 0f 03 0d 5b 58 1f f1');
  assert.equal(r.current, 0.3);
  assert.equal(r.power, 15.5);
});

test('frein, phare, vmax 45, régulateur, élan, mode, verrou', () => {
  assert.equal(R('1a a1 20 03 12 00 08 00 53 68 00 00 19 00 00 00 00 20 20 20 02 03 0d 6a 53 1f f1').brake, true);
  assert.equal(R('1a a1 20 03 12 18 00 00 52 00 00 00 0f 00 00 03 00 20 20 20 02 03 0d ed d2 1f f1').light, true);
  assert.equal(R('1a a1 20 03 12 00 00 00 53 00 00 00 2d 00 00 00 00 20 20 20 02 03 0d 65 cb 1f f1').vmax, 45);
  assert.equal(R('1a a1 20 03 12 00 00 00 53 00 00 00 0f 00 00 00 40 20 20 20 02 03 0d e4 a5 1f f1').cruise, true);
  assert.equal(R('1a a1 20 03 12 00 00 00 53 00 00 00 0f 00 00 00 80 20 20 20 02 03 0d e4 b4 1f f1').kickStart, true);
  assert.equal(R('1a a1 20 03 12 00 00 00 53 00 00 00 0f 00 00 03 00 20 20 20 02 03 0d e5 59 1f f1').mode, 3);
  const lk = R('1a a1 20 03 12 00 20 00 53 00 00 00 0f 00 00 13 00 20 20 20 02 03 0d c7 d1 1f f1');
  assert.equal(lk.locked, true);
  assert.equal(lk.mode, 3);
});

test('CRC faux ou trame tronquée → rejetée', () => {
  assert.equal(parseFrame(fromHex('1a a1 20 03 12 00 00 00 53 00 00 00 19 00 00 00 00 20 20 20 02 03 0d 03 0b 1f f1')), null);
  assert.equal(parseFrame(fromHex('1a a1 20 03 12 00 00')), null);
});

test('buildFrame = octets exacts envoyés par l\'app', () => {
  assert.equal(hex(buildFrame(0x36, 0x02, [0x2d])), '1a a1 36 02 01 2d 6f e1 1f f1');
  assert.equal(hex(buildFrame(0x10, 0x01)), '1a a1 10 01 00 71 95 1f f1');
  assert.equal(hex(buildFrame(0x33, 0x02, [0, 0xfa, 0, 0, 0, 0])), '1a a1 33 02 06 00 fa 00 00 00 00 75 cc 1f f1');
});

test('réponses courtes de la trottinette acceptées', () => {
  assert.ok(parseFrame(fromHex('1a a1 36 05 00 3f 56 1f f1')));
  assert.ok(parseFrame(fromHex('1a a1 61 04 0a 45 55 00 00 00 00 00 00 00 00 02 66 1f f1'))); // n° de série masqué (CRC règle trottinette recalculé)
});

// Capture passive 2026-12-12 (docs/capture-bridage.md) : bridage / débridage faits sur la trottinette, aucune écriture.
test('bridage fait sur la trottinette : octet 12 = 25 ↔ 45, mode forcé à Marche au bridage', () => {
  const bride = R('1a a1 20 03 12 00 00 00 46 00 00 00 19 00 00 03 00 20 20 20 02 03 0d 31 ac 1f f1');
  assert.equal(bride.vmax, 25); assert.equal(bride.mode, 3); assert.equal(bride.battery, 70);
  const debride = R('1a a1 20 03 12 00 08 00 46 00 00 00 2d 00 00 00 00 20 20 20 02 03 0d 5f 58 1f f1');
  assert.equal(debride.vmax, 45); assert.equal(debride.mode, 0); assert.equal(debride.brake, true);
  const rebride = R('1a a1 20 03 12 00 08 00 48 00 00 00 19 00 00 00 00 20 20 20 02 03 0d 2f 17 1f f1');
  assert.equal(rebride.vmax, 25); assert.equal(rebride.mode, 0); assert.equal(rebride.brake, true);
});

test('débridée, Race roue levée : 34,2 km/h ; pic 100,8 W / 2,00 A', () => {
  const s = R('1a a1 20 03 12 00 00 00 47 56 00 00 2d 01 00 02 00 20 20 20 02 03 0d 5d 39 1f f1');
  assert.equal(s.speed, 34.2); assert.equal(s.mode, 2); assert.equal(s.vmax, 45);
  const m = R('1a a1 21 03 12 f0 03 b0 13 c8 00 00 00 b7 02 00 00 00 00 19 0f 03 0d 83 c0 1f f1');
  assert.equal(m.power, 100.8); assert.equal(m.current, 2); assert.equal(m.voltage, 50.4); assert.equal(m.odo, 695);
});

test('bridée, roue levée : plafonds Marche 6, Éco 9,9, Race 15 (capture 2026-12-12)', () => {
  for (const [s, v, m] of [
    ['1a a1 20 03 12 00 00 00 46 3c 00 00 19 00 00 00 00 20 20 20 02 03 0d 61 cf 1f f1', 6, 0],
    ['1a a1 20 03 12 00 00 00 46 63 00 00 19 00 00 01 00 20 20 20 02 03 0d b4 ca 1f f1', 9.9, 1],
    ['1a a1 20 03 12 00 00 00 46 96 00 00 19 00 00 02 00 20 20 20 02 03 0d fb f4 1f f1', 15, 2],
  ]) { const r = R(s); assert.equal(r.speed, v); assert.equal(r.mode, m); assert.equal(r.vmax, 25); }
});

test('bouton M (octet 15 bit 3) : mode toujours lu, pas de verrou ; bouton phare = 0x19', () => {
  const r = R('1a a1 20 03 12 00 00 00 47 00 00 00 19 00 00 0b 00 20 20 20 02 03 0d 32 65 1f f1');
  assert.equal(r.mode, 3); assert.equal(r.locked, false);
  const l = R('1a a1 20 03 12 19 00 00 45 00 00 00 19 00 00 00 00 20 20 20 02 03 0d ff c6 1f f1');
  assert.deepEqual([l.light, l.rearLight, l.moodLight], [true, true, true]);
});

test('réponse à la lecture 62 bridée : 06 19 (6-25 km/h)', () => {
  const f = parseFrame(fromHex('1a a1 62 04 02 06 19 53 1f 1f f1'));
  assert.ok(f); assert.equal(f.type, 4); assert.deepEqual([...f.data], [6, 25]);
});

test('lecture 62 : octets de l\'app officielle ; bornes décodées ; plafonds bridés', () => {
  assert.equal(hex(CMD.limits()), '1a a1 62 01 00 d1 8e 1f f1'); // = journal HCI 18:49:29
  const L = (x) => decodeLimits(parseFrame(fromHex(x)));
  assert.deepEqual(L('1a a1 62 04 02 06 19 53 1f 1f f1'), { speedMin: 6, speedMax: 25 });
  assert.equal(L('1a a1 20 03 12 00 00 00 46 00 00 00 19 00 00 03 00 20 20 20 02 03 0d 31 ac 1f f1'), null);
  assert.deepEqual([0, 1, 2].map((m) => capOf(m, 45)), [15, 25, 35]); // bornes inconnues : comme avant
  assert.deepEqual([0, 1, 2].map((m) => capOf(m, 25, 45)), [15, 25, 35]);
  assert.deepEqual([0, 1, 2, 3].map((m) => capOf(m, 25, 25)), [6, 10, 15, 25]); // mesuré roue levée
  assert.equal(capOf(3, 45, 25), 25); assert.equal(capOf(3, null, 25), null);
});
