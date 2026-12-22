// Sauvegarde et restauration : aller-retour fidèle, fichiers piégés refusés ou nettoyés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, parseBackup, backupDue, unsaved, MAX_BYTES } from '../app/backup.js';

const opts = { tireProfiles: ['std', 'comfort'], remindDays: [7, 14, 21, 30], styleProfiles: ['ecran', 'daily', 'sport'], tiles: ['batt', 'range', 'trip'] };
const start = Date.UTC(2026, 11, 1, 8);
const good = {
  version: '1.3.0',
  data: {
    prefs: { units: 'metric', battLow: 20, over: 30, wake: true, tireProf: 'std', tireDays: 14, weather: false, tapBoost: true, sound: 'voice', gpsTrace: true },
    style: { profile: 'sport', accent: '#ff375f', anim: false, nightAuto: true, size: 'l', side: 'right', hide: ['trip'] },
    custom: [{ name: 'Ville', mode: 1, vmax: 25, cruise: false, kickStart: true }],
    gcal: { g0: [0.1, 9.7, 0.4], sign: -1, a: 90 }, tires: { last: start, bar: 2.5, odoAt: 840 }, care: { odo: 900, items: { bolts: { odo: 842, at: start }, tread: { odo: 500 } } },
    records: { vmax: 44.6, gps: 43.1, chrono: { 25: 4.1, 45: 11.2 } }, chronoLast: { target: 45, s: 11.2, at: start }, cons: { wh: 150, km: 10, m: { 1: { wh: 40, km: 3 } } }, capa: { wh: 260, pct: 40 }, gpsCheck: { v: 2600, g: 2500, n: 100 },
    battR: [{ d: '2026-11-30', r: 0.085, n: 24 }],
  },
  trips: [{ start, end: start + 1500e3, last: start + 1500e3, dist: 7.4, moveSec: 1500, avg: 17.8, vmax: 38.2, gmax: 0.4, tmax: 51, bmin: 62, bstart: 80, bend: 64, wmax: 900, wh: 110 }],
  samples: { [start]: [[0, 0, 80, 0, 30, 4576000, 483000], [2, 120, 80, 400, 30, null, null]] },
};

test('aller-retour : tout revient à l\'identique', () => {
  const r = parseBackup(makeBackup(good), opts);
  assert.deepEqual(r.data, good.data);
  assert.deepEqual(r.trips, good.trips);
  assert.deepEqual(r.samples, good.samples);
});

test('fichier refusé : trop gros, pas du JSON, pas de cette appli, autre format', () => {
  const key = (txt) => { try { parseBackup(txt, opts); } catch (e) { return e.key; } };
  assert.equal(key('x'.repeat(MAX_BYTES + 1)), 'tooBig');
  assert.equal(key('{oups'), 'notJson');
  assert.equal(key('{"app":"autre","format":1}'), 'notOurs');
  assert.equal(key('{"app":"iX4 Custom","format":99}'), 'notOurs');
  assert.equal(key('[]'), 'notOurs');
});

test('clés piégées (__proto__, constructor) : ignorées, aucun objet pollué', () => {
  const txt = '{"app":"iX4 Custom","format":1,"__proto__":{"polluted":1},"data":{"prefs":{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"x":1}},"units":"imperial"}}}';
  const r = parseBackup(txt, opts);
  assert.deepEqual(r.data.prefs, { units: 'imperial' });
  assert.equal({}.polluted, undefined); assert.equal({}.isAdmin, undefined); assert.equal({}.x, undefined);
});

test('valeurs hors bornes ou de mauvais type : retirées', () => {
  const bad = structuredClone(good);
  Object.assign(bad.data.prefs, { units: 'parsecs', battLow: 5, over: 99, wake: 'oui' });
  bad.data.style.accent = 'red;background:url(x)';
  bad.data.style.hide = ['trip', '<img src=x onerror=alert(1)>'];
  bad.data.custom = [{ name: 'Trop vite', mode: 3, vmax: 80, cruise: false, kickStart: false }, { name: '<b>x</b>'.repeat(20), mode: 1, vmax: 25, cruise: true, kickStart: false }, 'texte'];
  bad.data.records = { vmax: 1e9, gps: -3, chrono: { 45: 0.01, abc: 5, 25: 4.1 } };
  const r = parseBackup(makeBackup(bad), opts);
  assert.deepEqual(Object.keys(r.data.prefs).sort(), ['gpsTrace', 'sound', 'tapBoost', 'tireDays', 'tireProf', 'weather']);
  assert.equal(r.data.style.accent, undefined);
  assert.deepEqual(r.data.style.hide, ['trip']);
  assert.equal(r.data.custom.length, 1); // vmax 80 refusé (bornes 6–45)
  assert.equal(r.data.custom[0].name.length, 30); // nom coupé ; l'appli l'affiche en texte, jamais en HTML
  assert.deepEqual(r.data.records, { vmax: 0, gps: 0, chrono: { 25: 4.1 } });
});

test('trajets et échantillons abîmés : écartés sans bloquer le reste', () => {
  const bad = structuredClone(good);
  bad.trips.push({ start: 'hier' }, null, { start: 12 }, { ...good.trips[0], start: start + 1, dist: -5, tmax: 'chaud' });
  bad.samples[start + 1] = [[1, 2, 3], [0, 1.5, 0, 0, 0, 0, 0], [0, 10, 50, 100, 30, null, null]];
  bad.samples[999] = [[0, 0, 0, 0, 0, 0, 0]]; // trajet inconnu
  const r = parseBackup(makeBackup(bad), opts);
  assert.equal(r.trips.length, 2);
  assert.equal(r.trips[1].dist, 0); assert.equal(r.trips[1].tmax, null);
  assert.deepEqual(r.samples[start + 1], [[0, 10, 50, 100, 30, null, null]]);
  assert.equal(r.samples[999], undefined);
});

test('rappel de sauvegarde : 10 trajets hors sauvegarde au moins, « Plus tard » respecté', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ start: start + i })), now = start + 1e9;
  assert.equal(backupDue(mk(9), null, now), 0); assert.equal(backupDue(mk(12), null, now), 12); // jamais sauvegardé
  assert.equal(backupDue(mk(12), { ids: [start, start + 1, start + 2] }, now), 0); // 9 restants
  assert.equal(backupDue(mk(12), { later: now + 1 }, now), 0); assert.equal(backupDue(mk(12), { later: now }, now), 12);
  assert.equal(unsaved(mk(5), { ids: [start, 1] }), 4); // un trajet effacé puis oublié ne compte pas
});
