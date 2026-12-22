// Sauvegarde complète en un fichier JSON, et restauration validée champ par champ (sans DOM : tests/backup.test.mjs).
// Un fichier importé est une donnée NON fiable : taille limitée, clés piégées ignorées (__proto__…), chaque valeur
// reconstruite selon son type et ses bornes, rien n'est copié tel quel. Les réglages de sécurité de la trottinette
// (consignes acceptées, origine, préchauffage, limitation) ne sont jamais importés : ils restent ceux de ce téléphone.
export const FORMAT = 1;
export const MAX_BYTES = 30e6;
export const MAX_SAMPLES = 10800;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const oneOf = (v, list) => (list.includes(v) ? v : undefined);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const TIME = [1.5e12, 4.2e12]; // 2017 → 2103 en ms : une date plausible
const nul = (v, f) => (v === null ? null : f(v));

// opts : listes connues de l'appli (profils de pneus, rappels, profils d'affichage, tuiles).
export function sanitize(raw, opts) {
  const r = obj(raw) ?? {}, d = obj(r.data) ?? {};
  const p = obj(d.prefs) ?? {}, s = obj(d.style) ?? {}, rec = obj(d.records) ?? {};
  const prefs = clean({
    units: oneOf(p.units, ['metric', 'imperial']), battLow: oneOf(p.battLow, [10, 15, 20]), over: oneOf(p.over, [0, 25, 30, 35, 40, 45]),
    wake: bool(p.wake), tireProf: oneOf(p.tireProf, opts.tireProfiles), tireDays: oneOf(p.tireDays, opts.remindDays), weather: bool(p.weather),
    tapBoost: bool(p.tapBoost), sound: oneOf(p.sound, ['off', 'beep', 'voice']), gpsTrace: bool(p.gpsTrace), kwh: num(p.kwh, 0, 5), sayEvery: oneOf(p.sayEvery, [0, 1, 2, 5, 10]),
  });
  const style = clean({
    profile: oneOf(s.profile, opts.styleProfiles), accent: typeof s.accent === 'string' && /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : s.accent === null ? null : undefined,
    anim: bool(s.anim), nightAuto: bool(s.nightAuto), size: oneOf(s.size, ['s', 'm', 'l']), side: oneOf(s.side, ['left', 'right']),
    hide: Array.isArray(s.hide) ? [...new Set(s.hide.filter((x) => opts.tiles.includes(x)))] : undefined,
  });
  const custom = Array.isArray(d.custom) ? d.custom.slice(0, 20).map((c) => obj(c) && clean({
    name: str(c.name, 30)?.trim() || undefined, mode: int(c.mode, 0, 3), vmax: int(c.vmax, 6, 45), cruise: bool(c.cruise), kickStart: bool(c.kickStart),
  })).filter((c) => c && Object.keys(c).length === 5) : undefined;
  const g = obj(d.gcal);
  const gcal = g && Array.isArray(g.g0) && g.g0.length === 3 && g.g0.every((x) => num(x, -30, 30) !== undefined) ? { g0: [...g.g0], sign: g.sign === -1 ? -1 : 1, ...clean({ a: oneOf(g.a, [0, 90, 180, 270]) }) } : undefined;
  const tr = obj(d.tires);
  const tires = tr ? clean({ last: num(tr.last, ...TIME), from: num(tr.from, ...TIME), bar: num(tr.bar, 0.5, 6), odoAt: nul(tr.odoAt, (v) => num(v, 0, 1e6)) }) : undefined;
  const cr = obj(d.care), odo = (v) => num(v, 0, 1e6);
  const care = cr ? clean({ odo: odo(cr.odo), items: Object.fromEntries(Object.entries(obj(cr.items) ?? {}).filter(([k, x]) => ['bolts', 'brakes', 'tread'].includes(k) && obj(x)).map(([k, x]) => [k, clean({ odo: odo(x.odo), at: num(x.at, ...TIME) })])) }) : undefined;
  const chrono = Object.fromEntries(Object.entries(obj(rec.chrono) ?? {}).filter(([k, v]) => /^\d{2}$/.test(k) && num(v, 0.5, 120) !== undefined));
  const records = obj(d.records) ? { vmax: num(rec.vmax, 0, 80) ?? 0, gps: num(rec.gps, 0, 80) ?? 0, chrono } : undefined;
  const cl = obj(d.chronoLast);
  const chronoLast = cl ? clean({ target: int(cl.target, 10, 45), s: num(cl.s, 0.5, 120), at: num(cl.at, ...TIME) }) : undefined;
  const co = obj(d.cons);
  const cons = co && num(co.wh, 0, 1e5) !== undefined && num(co.km, 0, 1e4) !== undefined ? clean({ wh: co.wh, km: co.km, m: consModes(co.m) }) : undefined;
  const ca = obj(d.capa), capa = ca && num(ca.wh, 0, 1e6) !== undefined && num(ca.pct, 0, 1e5) !== undefined ? { wh: ca.wh, pct: ca.pct } : undefined;

  const gc = obj(d.gpsCheck), gpsCheck = gc && ['v', 'g', 'n'].every((k) => num(gc[k], 0.1, 1e6) !== undefined) ? { v: gc.v, g: gc.g, n: gc.n } : undefined;
  const battR = Array.isArray(d.battR) ? d.battR.slice(-365).filter((h) => obj(h) && /^\d{4}-\d{2}-\d{2}$/.test(h.d) && num(h.r, 0.02, 1) !== undefined && int(h.n, 1, 1e6) !== undefined).map((h) => ({ d: h.d, r: h.r, n: h.n })) : undefined;
  const trips = (Array.isArray(r.trips) ? r.trips : []).map(trip).filter(Boolean);
  const keep = new Set(trips.map((x) => x.start)), samples = {};
  for (const [k, v] of Object.entries(obj(r.samples) ?? {})) {
    const start = Number(k);
    if (keep.has(start) && Array.isArray(v)) samples[start] = v.slice(0, MAX_SAMPLES).filter((x) => Array.isArray(x) && x.length === 7 && x.every((y) => y === null || Number.isInteger(y))).map((x) => [...x]);
  }
  return {
    data: clean({ prefs, style, custom, gcal, tires, care, records, chronoLast: Object.keys(chronoLast ?? {}).length === 3 ? chronoLast : undefined, cons, capa, gpsCheck, battR }),
    trips, samples, at: num(Date.parse(r.date), ...TIME) ?? null,
  };
}

// Conso par mode : { 0..3: { wh, km } }
function consModes(m) {
  const out = Object.entries(obj(m) ?? {}).filter(([k, x]) => /^[0-3]$/.test(k) && num(obj(x)?.wh, 0, 1e5) !== undefined && num(x.km, 0, 1e4) !== undefined).map(([k, x]) => [k, { wh: x.wh, km: x.km }]);
  return out.length ? Object.fromEntries(out) : undefined;
}

function trip(t) {
  if (!obj(t) || num(t.start, ...TIME) === undefined) return null;
  const n = (v, hi) => nul(v ?? null, (x) => num(x, -100, hi) ?? null);
  return clean({
    start: t.start, end: num(t.end, ...TIME) ?? t.start, last: num(t.last, ...TIME), dist: num(t.dist, 0, 2000) ?? 0, moveSec: num(t.moveSec, 0, 864e3) ?? 0,
    avg: num(t.avg, 0, 100) ?? 0, vmax: num(t.vmax, 0, 100) ?? 0, gmax: num(t.gmax, 0, 5) ?? 0, tmax: n(t.tmax, 200), bmin: n(t.bmin, 100),
    bstart: n(t.bstart, 100), bend: num(t.bend, 0, 100), wmax: num(t.wmax, 0, 1e4) ?? 0, wh: num(t.wh, 0, 1e5), filled: num(t.filled, 0, 2000),
  });
}

// Texte du fichier → contenu validé. Lève une erreur avec .key (message traduit par l'appli).
export function parseBackup(text, opts) {
  const fail = (key) => { throw Object.assign(new Error(key), { key }); };
  if (typeof text !== 'string' || text.length > MAX_BYTES) fail('tooBig');
  let raw;
  try { raw = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v)); } catch { fail('notJson'); }
  if (!obj(raw) || raw.app !== 'iX4 Custom' || raw.format !== FORMAT) fail('notOurs');
  return sanitize(raw, opts);
}

// Rappel de sauvegarde. `bak` = { at : date du dernier fichier, ids : trajets (débuts) déjà mis dans un fichier, later : « Plus tard » jusqu'à }.
// backupDue : nombre de trajets à sauvegarder s'il faut le dire (10 au moins), sinon 0.
const BAK_TRIPS = 10;
export const BAK_LATER_DAYS = 14;
export function unsaved(trips, bak) { const ids = new Set(bak?.ids); return trips.filter((x) => !ids.has(x.start)).length; }
export function backupDue(trips, bak, now) { const n = unsaved(trips, bak); return n >= BAK_TRIPS && now >= (bak?.later ?? 0) ? n : 0; }

export function makeBackup({ version, data, trips, samples }, now = Date.now()) {
  return JSON.stringify({ app: 'iX4 Custom', format: FORMAT, version, date: new Date(now).toISOString(), data, trips, samples });
}
