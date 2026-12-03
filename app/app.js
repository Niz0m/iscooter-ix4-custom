// iX4 Custom — tableau de bord + réglages. Écritures BLE : uniquement via control.js (liste blanche + relecture).
import { SERVICE, NOTIFY, WRITE, MODES, MODE_CAP, capOf, CMD, parseFrame, decodeReport, buildFrame, hex } from './protocol.js';
import { makeControl, PROFILES, BRIDAGE_KMH, WARM_C } from './control.js';
import { UNITS, toSpeed, toDist, toPress, fromPress, updateKind, estimateRange, makeConsumption, seasonalTemp, season,
  TIRE_PROFILES, REMIND_DAYS, tireDue, makeChrono, makeDoubleTap, CHRONO_SPLITS } from './calc.js';
import { makeFrame, project, averageStill, level } from './gmeter.js';
import { t, lang, pickLang, setLang, applyI18n } from './i18n.js';
import { allTrips, addTrip, clearTrips } from './store.js';

const APP_VERSION = '1.2.2'; // = package.json = version.json = sw.js (vérifié par les tests)
const $ = (id) => document.getElementById(id);
const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('ix4.' + k)) ?? d; } catch { return d; } },
  put: (k, v) => localStorage.setItem('ix4.' + k, JSON.stringify(v)),
};
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ALERT = { tempWarn: 80, tempHot: 100, voltLow: 42 }; // 42 V = 3,23 V/cellule en 13S : fin de décharge sous charge

const prefs = { units: 'metric', battLow: 20, over: 0, wake: true, tireProf: 'std', tireDays: 14, weather: false, tapBoost: true, ...ls.get('prefs', {}) };
const savePrefs = () => ls.put('prefs', prefs);
const U = () => prefs.units;

/* ---------------- état ---------------- */
const S = {}; // dernière télémétrie (trames 0x20 + 0x21)
let trip = ls.get('trip', null) || newTrip();
let realTrip = null; // trajet réel mis de côté pendant la démo
const records = { vmax: 0, gps: 0, chrono: {}, ...ls.get('records', {}) };
let chronoLast = ls.get('chronoLast', null);
const chrono = makeChrono();
let chronoZero = false; // dernier essai raté : le chrono reste à 0 jusqu'au prochain essai réussi
const tap = makeDoubleTap();
const cons = makeConsumption(ls.get('cons', {}));
let device = null, wantLink = false, simTimer = null, manualOn = false;
const ble = () => !!device?.gatt.connected;
const linked = () => ble() || !!simTimer || manualOn;
const real = () => ble(); // records et historique : seulement avec la vraie trottinette

/* ---------------- formats ---------------- */
const nf = (v, d = 0) => (v == null || Number.isNaN(v) ? '--' : v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d }));
const spd = (kmh) => toSpeed(kmh, U());
const dst = (km) => toDist(km, U());
const hm = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const pressTxt = (p) => (U() === 'imperial'
  ? `${nf(toPress(p.min, 'imperial'))}–${nf(toPress(p.max, 'imperial'))} psi (${nf(p.min, 1)}–${nf(p.max, 1)} bar)`
  : `${nf(p.min, 1)}–${nf(p.max, 1)} bar (${nf(toPress(p.min, 'imperial'))}–${nf(toPress(p.max, 'imperial'))} psi)`);
const cache = new Map();
function set(id, v) { if (cache.get(id) !== v) { cache.set(id, v); $(id).textContent = v; } } // écrit seulement si ça change

/* ---------------- jauge ---------------- */
let gaugeMax = 50;
const ang = (v) => (225 - (270 * Math.min(Math.max(v, 0), gaugeMax)) / gaugeMax) * Math.PI / 180;
const pt = (v, r) => [100 + r * Math.cos(ang(v)), 100 - r * Math.sin(ang(v))];
function drawGauge() {
  gaugeMax = U() === 'imperial' ? 30 : 50;
  let h = '';
  for (let v = 0; v <= gaugeMax; v += 2.5) {
    const maj = v % 10 === 0, [x1, y1] = pt(v, maj ? 62 : 66), [x2, y2] = pt(v, 70);
    h += `<line class="${maj ? 'maj' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (maj) { const [tx, ty] = pt(v, 53); h += `<text x="${tx}" y="${ty}">${v}</text>`; }
  }
  $('ticks').innerHTML = h;
  for (const el of document.querySelectorAll('[data-u]')) el.textContent = UNITS[U()][el.dataset.u];
  cache.clear();
}
$('battSegs').innerHTML = '<i></i>'.repeat(10);

/* ---------------- animation de démarrage : 0 → 45 km/h en 1,2 s puis retour avec rebond (0,8 s) ---------------- */
const animOn = !reduceMotion && (JSON.parse(localStorage.getItem('ix4.style') || '{}').anim ?? true);
let sweep = animOn ? { t0: performance.now() + 900 } : null; // démarre quand l'écran d'accueil s'efface
const easeOut = (p) => 1 - (1 - p) ** 3;
function bounceOut(p) { // retombée avec un petit rebond
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
function sweepValue(now) {
  const e = (now - sweep.t0) / 1000, top = spd(45);
  if (e < 0) return 0;
  if (e < 1.2) return top * easeOut(e / 1.2);
  if (e < 2.0) return top * (1 - bounceOut((e - 1.2) / 0.8));
  sweep = null; return null;
}

/* ---------------- rendu (requestAnimationFrame : s'arrête tout seul en arrière-plan) ---------------- */
let shown = 0, lastFrameT = performance.now(), lastSlow = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrameT) / 1000); lastFrameT = now;
  const target = sweep ? sweepValue(now) : null;
  const want = target ?? spd(S.speed ?? 0);
  shown = target != null ? target : shown + (want - shown) * Math.min(1, dt * 12); // interpolation douce entre trames
  $('arc').style.strokeDasharray = `${(Math.min(shown, gaugeMax) / gaugeMax) * 100} 101`;
  $('arc').style.opacity = shown < 0.3 ? 0 : 1;
  set('speed', String(Math.round(shown)));
  const lv = shown < gaugeMax * 0.45 ? 'lo' : shown < gaugeMax * 0.75 ? 'mid' : 'hi'; // couleur du chiffre selon la vitesse
  if ($('speed').dataset.lv !== lv) $('speed').dataset.lv = lv;
  renderG();
  if (now - lastSlow > 200) { lastSlow = now; render(); }
  requestAnimationFrame(frame);
}

function render() {
  const sp = S.speed ?? 0;
  $('speed').setAttribute('aria-label', `${Math.round(spd(sp))} ${UNITS[U()].speed}`);
  const cap = S.mode != null && S.vmax != null ? capOf(S.mode, S.vmax) : null;
  $('vmaxMark').style.opacity = cap == null ? 0 : 1;
  if (cap != null) {
    const [x1, y1] = pt(spd(cap), 74), [x2, y2] = pt(spd(cap), 88), mk = $('vmaxMark');
    mk.setAttribute('x1', x1); mk.setAttribute('y1', y1); mk.setAttribute('x2', x2); mk.setAttribute('y2', y2);
  }
  set('vmax', cap == null ? '--' : nf(spd(cap)));
  const m = $('mode'); set('mode', S.mode != null ? modeName(S.mode) : '--'); m.className = `badge m${S.mode ?? ''}`;
  // batterie + autonomie
  set('batt', nf(S.battery));
  const low = S.battery != null && S.battery <= prefs.battLow;
  $('battCard').classList.toggle('low', low);
  [...$('battSegs').children].forEach((el, i) => el.classList.toggle('f', S.battery != null && i < Math.round(S.battery / 10)));
  $('lowBatt').hidden = !(low && linked());
  set('lowBattPct', `${nf(S.battery)} %`);
  renderRange();
  // vitesse max du trajet + record
  set('tripMaxV', nf(spd(trip.vmax)));
  $('tripMax').classList.toggle('up', sp > 1 && sp >= trip.vmax - 0.05);
  $('recBadge').hidden = !(real() && sp > 1 && records.vmax > 0 && sp >= records.vmax);
  // chrono
  renderChrono();
  // trajet
  set('trip', nf(dst(trip.dist), 1)); set('dur', hm(trip.moveSec));
  set('avg', nf(trip.moveSec > 5 ? spd(trip.dist / (trip.moveSec / 3600)) : 0));
  const wk = cons.whKm(); set('consV', wk && cons.s.km >= 0.5 ? nf(U() === 'imperial' ? wk * 1.609344 : wk, 1) : '--');
  set('consU', U() === 'imperial' ? 'Wh/mi' : 'Wh/km'); set('lightV', S.light == null ? '--' : t(S.light ? 'gen.on' : 'gen.off'));
  set('temp', nf(S.motorTemp)); set('watt', nf(S.power)); set('volt', nf(S.voltage, 1)); set('amp', nf(S.current, 1));
  set('odo', nf(S.odo == null ? null : dst(S.odo))); set('pG', nf(trip.gmax, 2)); set('pB', nf(trip.bmin));
  for (const [id, k] of [['fLight', 'light'], ['fBrake', 'brake'], ['fCruise', 'cruise'], ['fLock', 'locked'], ['fKick', 'kickStart']]) $(id).classList.toggle('on', !!S[k]);
  $('fBrid').classList.toggle('on', ctl.bridage());
  document.body.classList.toggle('police', ctl.bridage());
  document.body.classList.toggle('overspeed', !!prefs.over && linked() && sp > prefs.over);
  $('empty').hidden = linked(); $('live').hidden = !linked(); $('tripMax').hidden = !linked();
  renderSettings(); renderAlerts();
}

/* ---------------- autonomie (formule complète : calc.js estimateRange + README) ---------------- */
function currentTemp() {
  const w = ls.get('weather', null), now = Date.now();
  if (w && now - w.at < 48 * 3600e3) return { t: w.t, src: now - w.at < 3 * 3600e3 ? 'live' : 'cache', age: Math.round((now - w.at) / 3600e3) };
  return { t: seasonalTemp(new Date().getMonth(), w?.lat ?? 45), src: 'season' };
}
let rangeNow = null;
function renderRange() {
  const T = currentTemp(), tp = TIRE_PROFILES[prefs.tireProf], tires = ls.get('tires', {});
  rangeNow = estimateRange({ soc: S.battery, temp: T.t, whKm: cons.whKm(), measuredKm: cons.s.km, mode: S.mode ?? 1, bar: tires.bar, targetBar: tp.min });
  set('range', rangeNow ? `≈ ${nf(dst(rangeNow.lo))}–${nf(dst(rangeNow.hi))} ${UNITS[U()].dist}` : `≈ -- ${UNITS[U()].dist}`);
  const s = season(T.t); if ($('seasonIco').dataset.s !== s) { $('seasonIco').dataset.s = s; $('seasonIco').innerHTML = `<use href="#i-${s}"/>`; }
  set('rangeSrc', T.src === 'season' ? t('range.season', { t: nf(T.t) }) : T.src === 'cache' ? t('range.cache', { t: nf(T.t), h: T.age }) : t('range.live', { t: nf(T.t) }));
}

/* ---------------- chrono 0 → 45 et records ---------------- */
function chronoTarget() {
  const cap = S.mode != null && S.vmax != null ? capOf(S.mode, S.vmax) : 45;
  return cap >= 10 && cap < 45 ? cap : 45; // bridé ou mode lent : 0 → plafond
}
function renderChrono() {
  const c = chrono, card = $('chronoCard');
  set('chronoTitle', `0 → ${c.state === 'idle' ? chronoTarget() : c.target} km/h`);
  card.classList.toggle('run', c.state === 'run'); card.classList.toggle('done', c.state === 'done');
  set('chrono', c.state === 'run' ? nf(c.elapsed / 1000, 1) : c.state === 'done' ? nf(c.result, 1)
    : c.state === 'fail' || chronoZero ? nf(0, 1) : chronoLast ? nf(chronoLast.s, 1) : '--');
  const best = records.chrono[chronoLast?.target ?? 45];
  set('chronoLast', chronoLast ? `${nf(chronoLast.s, 1)} s` : '--'); set('chronoBest', best ? `${nf(best, 1)} s` : '--');
  const rc = (k) => (records.chrono[k] ? nf(records.chrono[k], 1) : '--');
  set('recVmax', records.vmax ? nf(spd(records.vmax)) : '--'); set('recGps', records.gps ? nf(spd(records.gps)) : '--');
  set('recC25', rc(25)); set('recC35', rc(35)); set('recChrono', rc(45));
  set('recVmax2', records.vmax ? `${nf(spd(records.vmax))} ${UNITS[U()].speed}` : '--');
  set('recGps2', records.gps ? `${nf(spd(records.gps))} ${UNITS[U()].speed}` : '--');
  set('recChrono2', CHRONO_SPLITS.map((k) => `${rc(k)} s`).join(' / '));
}
function feedChrono(tMs, kmh) {
  const was = chrono.state;
  chrono.feed(tMs, kmh, chronoTarget());
  if (was === chrono.state || (chrono.state !== 'done' && chrono.state !== 'fail')) return;
  const done = chrono.state === 'done', r1 = (x) => Math.round(x * 10) / 10;
  chronoZero = !done;
  if (done) chronoLast = { target: chrono.target, s: r1(chrono.result), at: Date.now() };
  if (!real()) { if (done) toast(t('chrono.demo', { s: nf(chronoLast.s, 1) })); return; }
  if (done) ls.put('chronoLast', chronoLast);
  // Records 0→25, 0→35, 0→45 (et 0→plafond si bridé) : un essai raté garde les temps intermédiaires déjà passés.
  const beaten = Object.entries(chrono.splits).map(([k, v]) => [+k, r1(v)]).filter(([k, v]) => !records.chrono[k] || v < records.chrono[k]);
  if (!beaten.length) return;
  for (const [k, v] of beaten) records.chrono[k] = v;
  ls.put('records', records); haptic(60);
  toast(t('chrono.newRec', { s: beaten.map(([k, v]) => `0 → ${k} : ${nf(v, 1)} s`).join(' · ') }));
}

/* ---------------- alertes ---------------- */
const danger = () => S.motorTemp >= ALERT.tempWarn || (S.battery != null && S.battery <= prefs.battLow) || (S.voltage > 0 && S.voltage < ALERT.voltLow);
let badSpeed = 0;
function renderAlerts() {
  const a = [];
  if (S.motorTemp >= ALERT.tempHot) a.push(t('alert.hot', { t: S.motorTemp }));
  else if (S.motorTemp >= ALERT.tempWarn) a.push(t('alert.warm', { t: S.motorTemp }));
  if (S.voltage > 0 && S.voltage < ALERT.voltLow) a.push(t('alert.volt', { v: nf(S.voltage, 1) }));
  if (S.locked) a.push(t('alert.locked'));
  if (badSpeed) a.push(t('alert.badSpeed', { n: badSpeed }));
  let html = a.map((x) => `<div class="alert" role="alert"><svg><use href="#i-warn"/></svg>${x}</div>`).join('');
  if (ctl.warm.phase === 'warming') html += `<div class="alert info" role="status"><svg><use href="#i-timer"/></svg>${t('warm.alert', { t: nf(S.motorTemp), w: WARM_C })}</div>`;
  if (cache.get('alerts') !== html) { cache.set('alerts', html); $('alerts').innerHTML = html; }
}

/* ---------------- trames ---------------- */
const rawLog = [];
const rec = { on: false, t0: 0, lines: [] };
function onFrame(u8) {
  const now = performance.now(); // horodatage à la réception : base du chrono
  rawLog.unshift(hex(u8)); rawLog.length = Math.min(rawLog.length, 12);
  if (rec.on && rec.lines.length < 50000) rec.lines.push(`${((now - rec.t0) / 1000).toFixed(2)} ${hex(u8)}`);
  const r = decodeReport(parseFrame(u8));
  if (!r) return;
  // Vitesse brute = dixièmes de km/h (0x01C2 = 450 → 45,0 km/h, capture à 45 km/h). Valeur absurde ignorée.
  if (r.speed > 80) { delete r.speed; badSpeed++; }
  // Puissance = tension × courant (PROTOCOL.md) : > 1 000 W en pleine accélération est normal (800 W nominal, pointe ≈ 48 V × 25 A).
  // Valeur incohérente avec V × I (trame abîmée) : on recalcule.
  if (r.power != null && r.voltage > 0 && r.current != null && Math.abs(r.power - r.voltage * r.current) > 50 + 0.2 * r.voltage * r.current) r.power = Math.round(r.voltage * r.current * 10) / 10;
  Object.assign(S, r);
  if (r.current != null && tap.feed(now, r.current) && prefs.tapBoost && writeOk() && !ctl.boost.end && (ble() || simTimer)) { haptic([40, 40, 40]); act(() => ctl.startBoost(30, { danger: danger() })); }
  if (r.speed != null) feedChrono(now, r.speed);
  if (r.motorTemp != null) trip.tmax = Math.max(trip.tmax ?? -99, r.motorTemp);
  if (r.battery != null) trip.bmin = Math.min(trip.bmin ?? 999, r.battery);
  if (r.power != null) trip.wmax = Math.max(trip.wmax, r.power);
  if (r.odo != null) { const tr = ls.get('tires', {}); if (real() && tr.last && tr.odoAt == null) ls.put('tires', { ...tr, odoAt: r.odo }); }
}

/* ---------------- trajet (intégré depuis la vitesse) ---------------- */
function newTrip() { return { start: Date.now(), dist: 0, moveSec: 0, vmax: 0, gmax: 0, tmax: null, bmin: null, wmax: 0 }; }
let lastTick = performance.now(), lastSave = 0, lastSpeed = 0, dv = 0, recDirty = false;
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
  const sp = S.speed ?? 0;
  if (dt < 2 && linked()) { // pas de saut si l'onglet dormait
    trip.dist += (sp * dt) / 3600;
    if (sp > 1) trip.moveSec += dt;
    if (S.power != null && !manualOn) cons.add(S.power, sp, dt);
  }
  trip.vmax = Math.max(trip.vmax, sp);
  if (real() && sp > records.vmax) { records.vmax = sp; recDirty = true; }
  dv = (sp - lastSpeed) / Math.max(dt, 0.05); lastSpeed = sp;
  if (now - lastSave > 5000 && real()) {
    lastSave = now; ls.put('trip', trip); ls.put('cons', cons.s);
    if (recDirty) { ls.put('records', records); recDirty = false; }
  }
}, 250);

async function saveTrip() {
  if (!real()) return toast(t('trip.demo'));
  if (trip.dist < 0.01 && trip.moveSec < 5) return toast(t('trip.empty'));
  await addTrip({ ...trip, end: Date.now(), avg: trip.moveSec ? trip.dist / (trip.moveSec / 3600) : 0 });
  resetTrip(); toast(t('trip.saved'));
}
function resetTrip() { trip = newTrip(); if (real()) ls.put('trip', trip); }
async function renderTrips() {
  const list = await allTrips(), u = UNITS[U()];
  $('tripList').innerHTML = list.map((x) => `<li class="card"><div class="k">${new Date(x.start).toLocaleString(lang)}</div>
    <div class="t"><div><b>${nf(dst(x.dist), 1)} ${u.dist}</b>${t('trips.dist')}</div><div><b>${hm(x.moveSec)}</b>${t('trips.moving')}</div>
    <div><b>${nf(spd(x.avg))} ${u.speed}</b>${t('trips.avg')}</div><div><b>${nf(spd(x.vmax))} ${u.speed}</b>${t('trips.max')}</div>
    <div><b>${nf(x.gmax, 2)} G</b>${t('trips.gmax')}</div><div><b>${x.tmax ?? '--'} °C</b>${t('trips.tmax')}</div></div></li>`).join('')
    || `<p class="note">${t('trips.none')}</p>`;
  $('clearTrips').hidden = !list.length; $('expCsv').parentElement.hidden = !list.length;
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const COLS = ['start', 'end', 'dist', 'moveSec', 'avg', 'vmax', 'gmax', 'tmax', 'bmin', 'wmax'];
$('expCsv').onclick = async () => download('trajets-ix4.csv',
  [COLS.join(';'), ...(await allTrips()).map((x) => COLS.map((c) => (c === 'start' || c === 'end' ? new Date(x[c]).toISOString() : x[c] ?? '')).join(';'))].join('\n'), 'text/csv');
$('expJson').onclick = async () => download('trajets-ix4.json', JSON.stringify(await allTrips(), null, 2), 'application/json');
$('save').onclick = saveTrip;
confirm2($('reset'), () => { resetTrip(); toast(t('trip.reset')); });
confirm2($('clearTrips'), async () => { await clearTrips(); renderTrips(); toast(t('trips.cleared')); });
confirm2($('resetRec'), () => { records.vmax = 0; records.gps = 0; records.chrono = {}; chronoLast = null; chronoZero = false; ls.put('records', records); ls.put('chronoLast', null); cache.clear(); toast(t('rec.done')); });

/* ---------------- Bluetooth ---------------- */
function setLink(state, key) { $('link').className = `pill link ${state}`; $('linkTxt').dataset.i18n = key; $('linkTxt').textContent = t(key); }
let writeChar = null, helloSent = false;
async function attach() {
  setLink('wait', 'link.wait');
  const srv = await device.gatt.connect();
  const svc = await srv.getPrimaryService(SERVICE);
  const ch = await svc.getCharacteristic(NOTIFY);
  ch.addEventListener('characteristicvaluechanged', (e) => { const v = e.target.value; onFrame(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); });
  await ch.startNotifications(); // télémétrie poussée par la trottinette (~3 trames/s) : aucun polling
  writeChar = await svc.getCharacteristic(WRITE);
  helloSent = false;
  setLink('on', 'link.on'); onLinkChange(); startGps();
  if (writeOk()) await hello();
}
const writeOk = () => localStorage.getItem('ix4.writeOk') === '1';
async function write(u8) {
  if (simTimer) return simWrite(u8);
  if (!ble() || !writeChar) throw new Error(t('err.notLinked'));
  await writeChar.writeValueWithoutResponse(u8);
}
async function hello() { // même début de session que l'app officielle : 41 00, 30 01, puis battement de cœur chaque seconde
  if (helloSent || simTimer) return;
  helloSent = true;
  for (const f of CMD.hello()) await ctl.send(f);
}
setInterval(() => { if (helloSent && ble()) ctl.send(CMD.heartbeat()).catch(() => {}); }, 1000);
const ctl = makeControl({ state: S, write, storage: localStorage, sim: () => !!simTimer });
const errTxt = (e) => (e.key ? t('ctl.' + e.key, { what: t('set.k.' + e.vars?.what) }) : e.message);
const TICK = { 'Préchauffage': 'ctl.warmOn', 'Moteur chaud': 'ctl.warmDone', 'Préchauffage ré-appliqué': 'ctl.warmAgain', 'Fin du Boost': 'ctl.boostEnd', 'Boost coupé (alerte)': 'ctl.boostCut', 'Extrême coupé (alerte) → Sport': 'ctl.extremeCut', 'Bridage ré-appliqué': 'ctl.bridAgain' };

async function act(fn) {
  if (!writeOk()) { go('scooter'); return toast(t('set.gateFirst')); }
  if (!simTimer && !ble()) return toast(t('err.notLinked'));
  try {
    await hello();
    const o = ctl.saveOrigin(); if (o) renderOrigin(o);
    await fn();
    toast(t('set.confirmed')); haptic(20);
  } catch (e) { toast('✗ ' + errTxt(e)); }
}
setInterval(async () => {
  try {
    if ((ctl.bridage() || ctl.warmCfg().on) && ble() && writeOk()) await hello();
    const m = await ctl.tick({ danger: danger(), live: writeOk() && (ble() || !!simTimer) }); if (m) toast(t(TICK[m] ?? m)); } catch (e) { toast('✗ ' + errTxt(e)); }
}, 1000);
const visible = () => (document.hidden ? new Promise((r) => document.addEventListener('visibilitychange', r, { once: true })) : null);
async function reconnectLoop() { // backoff 1 → 2 → 4 → 8 → 10 s ; en pause quand l'appli est en arrière-plan
  for (let wait = 1000; wantLink && device && !ble(); wait = Math.min(wait * 2, 10000)) {
    await visible();
    setLink('wait', 'link.retry');
    try { await attach(); return; } catch { await sleep(wait); }
  }
}
async function connect() {
  if (!navigator.bluetooth) return help('help.ble');
  const b = $('connect'); b.classList.add('busy');
  try {
    device ??= await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'ix4' }, { namePrefix: 'iX4' }], optionalServices: [SERVICE] });
    device.ongattserverdisconnected = onGattLost;
    wantLink = true;
    if (simTimer) stopSim();
    if (manualOn) toggleManual(false);
    await attach();
  } catch (e) {
    setLink('off', 'link.off');
    if (e.name !== 'NotFoundError') { toast(t('err.connect', { m: e.message })); if (wantLink) reconnectLoop(); }
  } finally { b.classList.remove('busy'); }
  startGps();
}
function onGattLost() { onLinkChange(); if (wantLink) reconnectLoop(); else setLink('off', 'link.off'); }
function disconnect() {
  if (simTimer) return stopSim();
  if (manualOn) return toggleManual(false);
  wantLink = false; device?.gatt.disconnect(); setLink('off', 'link.off'); onLinkChange();
}
$('connect').onclick = connect;
$('disconnect').onclick = disconnect;
// Reconnexion auto après rechargement si Chrome se souvient de l'appareil.
navigator.bluetooth?.getDevices?.().then((ds) => {
  device = ds.find((d) => /ix4/i.test(d.name || '')) || null;
  if (device) { wantLink = true; device.ongattserverdisconnected = onGattLost; reconnectLoop(); }
}).catch(() => {});
function onLinkChange() {
  set('discTxt', t(simTimer ? 'btn.stopDemo' : manualOn ? 'btn.stopManual' : 'btn.disconnect'));
  if (!ble() && !simTimer) ctl.warmReset(); // prochaine connexion = nouveau préchauffage
  wakeSync(); render();
  if (!linked() && pendingUpdate) maybeApplyUpdate();
}

/* ---------------- écran toujours allumé (Wake Lock) ---------------- */
let wakeLock = null;
const wakeSupported = 'wakeLock' in navigator;
async function wakeSync() {
  const want = prefs.wake && linked() && !document.hidden;
  try {
    if (want && !wakeLock && wakeSupported) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; renderWake(); });
    } else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; } // refus (économie d'énergie, onglet caché) : on réessaiera au prochain retour
  renderWake();
}
function renderWake() {
  $('wakeBtn').setAttribute('aria-pressed', String(!!prefs.wake && wakeSupported));
  $('wakeChk').checked = !!prefs.wake;
  set('wakeTxt', t(!wakeSupported ? 'wake.na' : prefs.wake ? (wakeLock ? 'wake.on' : 'btn.wake') : 'wake.off'));
  $('wakeNote').hidden = wakeSupported; $('wakeNote').textContent = t(isIOS ? 'wake.iosNote' : 'wake.naNote');
}
function setWake(on) { prefs.wake = on; savePrefs(); wakeSync(); }
$('wakeBtn').onclick = () => (wakeSupported ? setWake(!prefs.wake) : help('help.wake'));
$('wakeChk').onchange = (e) => setWake(e.target.checked);
document.addEventListener('visibilitychange', wakeSync);

/* ---------------- GPS + météo (Open-Meteo, sans clé, CC BY 4.0) ---------------- */
let gpsWatch = null, lastPos = null;
function startGps() {
  if (gpsWatch != null || !navigator.geolocation) return;
  gpsWatch = navigator.geolocation.watchPosition((p) => {
    lastPos = p.coords;
    const g = p.coords.speed != null && p.coords.accuracy < 25 ? p.coords.speed * 3.6 : null;
    set('gps', g == null ? '--' : nf(spd(g)));
    // Record GPS : vraie trottinette connectée, bonne précision, cohérent avec le compteur (pas de saut GPS).
    if (g != null && real() && p.coords.accuracy < 15 && g > records.gps && g <= 80 && (S.speed ?? 0) > 5 && g <= (S.speed ?? 0) + 8) { records.gps = g; recDirty = true; }
    if (prefs.weather) refreshWeather();
  }, () => {}, { enableHighAccuracy: true, maximumAge: 1000 });
}
let weatherBusy = false;
async function refreshWeather(force = false) {
  const w = ls.get('weather', null);
  if (weatherBusy || !navigator.onLine || (!force && w && Date.now() - w.at < 3600e3)) return;
  weatherBusy = true;
  try {
    const c = lastPos ?? (await new Promise((ok, ko) => navigator.geolocation.getCurrentPosition((p) => ok(p.coords), ko, { maximumAge: 3600e3, timeout: 15000 })));
    // Position arrondie à ~1 km : assez pour la météo, rien de plus n'est envoyé.
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.latitude.toFixed(2)}&longitude=${c.longitude.toFixed(2)}&current=temperature_2m`);
    const tC = (await r.json())?.current?.temperature_2m;
    if (typeof tC === 'number') ls.put('weather', { t: tC, at: Date.now(), lat: Math.round(c.latitude) });
  } catch { /* hors ligne ou refus : on garde la dernière mesure, l'autonomie reste affichée */ }
  weatherBusy = false; cache.delete('rangeSrc');
}
if (prefs.weather) refreshWeather();
setInterval(() => prefs.weather && refreshWeather(), 15 * 60e3);

/* ---------------- G-mètre (capteurs du téléphone) ---------------- */
const GM = { f: ls.get('gcal', null), cur: { lon: 0, lat: 0, g: 0 }, samples: null, on: false, corr: 0 };
const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
if (GM.f) GM.f = { ...makeFrame(GM.f.g0, screenAngle()), sign: GM.f.sign ?? 1 };
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const v = [a.x, a.y, a.z];
  if (GM.samples) { GM.samples.push(v); return; }
  if (!GM.f) return;
  const p = project(v, GM.f), k = 0.15; // lissage ~60 Hz → ~0,1 s
  // Sens avant inconnu (téléphone retourné, iOS inversé) : on le déduit des accélérations mesurées par la trottinette.
  if (Math.abs(dv) > 2 && Math.abs(p.lon) > 0.05) {
    GM.corr = Math.max(-10, Math.min(10, GM.corr + Math.sign(p.lon) * Math.sign(dv)));
    if (GM.corr <= -8) { GM.f.sign *= -1; GM.corr = 0; ls.put('gcal', { g0: GM.f.g0, sign: GM.f.sign }); }
  }
  GM.cur.lon += k * (p.lon - GM.cur.lon); GM.cur.lat += k * (p.lat - GM.cur.lat);
  GM.cur.g = Math.hypot(GM.cur.lon, GM.cur.lat);
  if (linked()) trip.gmax = Math.max(trip.gmax, GM.cur.g);
}
async function sensorsOn() {
  if (GM.on) return true;
  if (typeof DeviceMotionEvent === 'undefined') return false;
  try { if (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== 'granted') return false; } catch { return false; }
  addEventListener('devicemotion', onMotion); GM.on = true; return true;
}
async function calibrate() {
  const b = $('calib');
  if (!(await sensorsOn())) return help('help.gsensor');
  b.classList.add('busy'); toast(t('g.hold'));
  GM.samples = []; await sleep(1200);
  const g0 = averageStill(GM.samples); GM.samples = null; b.classList.remove('busy');
  if (!g0) return toast(t('g.moved'));
  GM.f = makeFrame(g0, screenAngle()); GM.cur = { lon: 0, lat: 0, g: 0 };
  ls.put('gcal', { g0, sign: 1 }); toast(t('g.done')); haptic(30);
}
function renderG() {
  const R = 30, c = GM.cur, d = $('gdot');
  const x = Math.max(-1, Math.min(1, c.lat)) * R, y = -Math.max(-1, Math.min(1, c.lon)) * R; // 1 G = bord du cercle
  d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  const lv = level(c.g); if (d.className !== lv) d.className = lv;
  set('gVal', nf(c.g, 1));
  set('gHint', GM.f ? t('g.lat', { v: nf(Math.abs(c.lat), 1) }) : t('g.uncal'));
}
$('calib').onclick = calibrate;
addEventListener('orientationchange', () => { if (GM.f) GM.f = { ...makeFrame(GM.f.g0, screenAngle()), sign: GM.f.sign }; });
screen.orientation?.addEventListener?.('change', () => { if (GM.f) GM.f = { ...makeFrame(GM.f.g0, screenAngle()), sign: GM.f.sign }; });
if (GM.f && typeof DeviceMotionEvent !== 'undefined' && !DeviceMotionEvent.requestPermission) sensorsOn(); // Android : pas de permission
// iPhone : la permission capteurs exige un geste ; on la redemande au premier toucher si un support est déjà calibré.
addEventListener('pointerdown', () => { if (GM.f && !GM.on) sensorsOn(); }, { once: true });

/* ---------------- démo (sans trottinette) ---------------- */
const SIM = { mode: 3, vmax: 45, cruise: false, kick: false, light: false, lock: false };
async function simWrite(u8) { // réagit comme la vraie trottinette (vu dans le journal HCI)
  const f = parseFrame(u8), d = f.data;
  setTimeout(() => ({ 0x36: () => (SIM.vmax = d[0]), 0x35: () => (SIM.mode = d[0]), 0x38: () => (SIM.cruise = d[0] !== 0),
    0x39: () => (SIM.kick = d[0] === 1), 0x33: () => (SIM.light = d[1] !== 0), 0x32: () => (SIM.lock = d[0] === 2) })[f.cmd]?.(), 150);
}
// Trajet réaliste (commence par 3 s à l'arrêt, comme une vraie connexion) : 0 → 45 km/h en ~11 s (Sport), croisière ~40 km/h à ~610 W (≈ 15 Wh/km), batterie 87 % qui baisse,
// tension 13S cohérente (4,2 V/cellule à 100 %), moteur qui chauffe jusqu'à ~58 °C, compteur total 842 km.
function simFrames(t) {
  const cap = SIM.lock ? 0 : capOf(SIM.mode, SIM.vmax), cyc = (t + 41) % 44, top = Math.min(cap, 50 * (1 - Math.exp(-14 / 4.8)));
  const cruise = Math.min(cap, 40 + 2 * Math.sin(t));
  const sp = cyc < 14 ? Math.min(cap, 50 * (1 - Math.exp(-cyc / 4.8))) : cyc < 30 ? cruise : cyc < 37 ? Math.max(0, Math.max(top, cruise) - (cyc - 30) * 7) : 0;
  const soc = Math.max(5, 87 - Math.floor(t / 40));
  const amps = cyc < 14 && sp < cap - 0.5 ? 16 : cyc < 30 && sp > 1 ? 12 : 0.2;
  const volt = 13 * (3.45 + 0.75 * soc / 100) - amps * 0.05, pw = volt * amps;
  const s10 = Math.round(sp * 10), v100 = Math.round(volt * 100), a100 = Math.round(amps * 100), p10 = Math.round(pw * 10);
  const brake = cyc >= 30 && cyc < 37 ? 0x08 : 0, temp = 28 + Math.round(30 * (1 - Math.exp(-t / 600)));
  return [
    buildFrame(0x20, 0x03, [SIM.light ? 0x18 : 0, brake | (SIM.lock ? 0x20 : 0), 0, soc, s10 & 255, 0x93, 0, SIM.vmax, s10 >> 8, 0,
      SIM.mode | (SIM.lock ? 0x10 : 0), (SIM.cruise ? 0x40 : 0) | (SIM.kick ? 0x80 : 0), 0x20, 0x20, 0x20, 2, 3, 0x0d]),
    buildFrame(0x21, 0x03, [p10 & 255, p10 >> 8, v100 & 255, v100 >> 8, a100 & 255, a100 >> 8, Math.floor(t / 10) & 255, 0, 842 & 255, 842 >> 8, 0, 0, 0, 0, temp, 0x0f, 3, 0x0d]),
  ];
}
function startSim() {
  if (ble()) return toast(t('demo.busy'));
  if (manualOn) toggleManual(false);
  realTrip = trip; trip = newTrip();
  const t0 = performance.now();
  simTimer = setInterval(() => simFrames((performance.now() - t0) / 1000).forEach(onFrame), 300);
  $('sim').textContent = t('btn.stopDemo'); setLink('on', 'link.demo'); go('dash'); onLinkChange();
}
function stopSim() {
  clearInterval(simTimer); simTimer = null; trip = realTrip ?? trip; realTrip = null;
  for (const k of Object.keys(S)) delete S[k];
  $('sim').textContent = t('btn.demo'); setLink('off', 'link.off'); onLinkChange();
}
$('sim').onclick = () => (simTimer ? stopSim() : startSim());
$('demoBtn').onclick = startSim;
// Saisie manuelle : pour profiter du tableau de bord sans Bluetooth (iPhone/Safari).
function toggleManual(on = !manualOn) {
  if (on && ble()) return toast(t('demo.busy'));
  if (on && simTimer) stopSim();
  manualOn = on; $('manual').hidden = !on;
  $('manualBtn').textContent = t(on ? 'btn.stopManual' : 'demo.manual');
  if (on) { realTrip = trip; trip = newTrip(); S.battery = +$('manBatt').value; S.speed = +$('manSpeed').value; setLink('on', 'link.manual'); }
  else { trip = realTrip ?? trip; realTrip = null; for (const k of Object.keys(S)) delete S[k]; setLink('off', 'link.off'); }
  onLinkChange();
}
$('manualBtn').onclick = () => toggleManual();
$('manSpeed').oninput = (e) => { S.speed = +e.target.value; set('manSpeedV', e.target.value); feedChrono(performance.now(), S.speed); };
$('manBatt').oninput = (e) => { S.battery = +e.target.value; set('manBattV', e.target.value); };

/* ---------------- enregistreur de trames (pour l'analyse) ---------------- */
$('recBtn').onclick = () => {
  if (!rec.on) { Object.assign(rec, { on: true, t0: performance.now(), lines: [] }); $('recBtn').textContent = t('adv.stop'); return; }
  rec.on = false; $('recBtn').textContent = t('adv.rec');
  download(`trames-ix4-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`, rec.lines.join('\n'), 'text/plain');
  toast(t('adv.saved', { n: rec.lines.length }));
};
setInterval(() => { if (!$('v-more').hidden) set('raw', rawLog.join('\n')); }, 1000);

/* ---------------- réglages trottinette ---------------- */
const customs = () => ls.get('custom', []);
const pname = (k, p) => (k && t(`prof.${k}.name`) !== `prof.${k}.name` ? t(`prof.${k}.name`) : p.name);
const matches = (p) => p.mode === S.mode && (p.mode !== 3 || Math.min(p.vmax, ctl.bridage() ? BRIDAGE_KMH : 99) === S.vmax)
  && p.cruise === S.cruise && p.kickStart === S.kickStart;
const modeName = (i) => t('mode.' + i); // MARCHE/ÉCO… traduits (WALK/ECO… en anglais)
const desc = (p) => `${modeName(p.mode)} · ${capOf(p.mode, p.vmax)} km/h · ${t(p.cruise ? 'prof.cruise' : 'prof.noCruise')} · ${t(p.kickStart ? 'prof.kick' : 'prof.zero')}`;
function buildSettings() {
  $('profiles').innerHTML = Object.entries(PROFILES).map(([k, p]) =>
    `<button class="prof${p.risky ? ' risky' : ''}" type="button" data-p="${k}"><b>${pname(k, p)}</b><small>${desc(p)}</small><small>${t(`prof.${k}.why`)}</small></button>`).join('');
  $('profiles').querySelectorAll('.prof').forEach((b) => b.onclick = () => {
    const k = b.dataset.p, p = PROFILES[k];
    if (p.risky && !confirm(t('prof.riskyAsk', { n: pname(k, p), v: p.vmax }))) return;
    act(() => ctl.apply({ ...p, key: k }, { danger: danger() }));
  });
  $('modeBtns').innerHTML = MODES.map((m, i) => `<button type="button" data-m="${i}">${modeName(i)}<br><small>${MODE_CAP[i] ? MODE_CAP[i] + ' km/h' : t('set.adjustable')}</small></button>`).join('');
  $('modeBtns').querySelectorAll('button').forEach((b) => b.onclick = () => act(() => ctl.setOne('mode', +b.dataset.m)));
  $('quickMode').innerHTML = $('modeBtns').innerHTML; // mêmes boutons de mode, sur le compteur (ambiance Sport)
  $('quickMode').querySelectorAll('button').forEach((b) => b.onclick = () => act(() => ctl.setOne('mode', +b.dataset.m)));
  document.querySelectorAll('.tg').forEach((b) => b.onclick = () => {
    const k = b.dataset.k, cur = k === 'lock' ? S.locked : S[k];
    if (cur == null) return toast(t('set.waitData'));
    act(() => ctl.setOne(k, !cur));
  });
  $('warmProf').innerHTML = Object.entries(PROFILES).filter(([k]) => k !== 'pluie' && k !== 'eco').map(([k, p]) => `<option value="${k}">${pname(k, p)}</option>`).join('');
  $('warmProf').value = ctl.warmCfg().profile;
  renderCustoms();
  const o = ctl.origin(); if (o) renderOrigin(o);
  $('gate').hidden = writeOk();
}
function renderCustoms() {
  $('customList').innerHTML = customs().map((p, i) =>
    `<li><button class="btn" type="button" data-a="${i}"><b>${p.name}</b>&nbsp;<small>${desc(p)}</small></button><button class="btn danger del" type="button" data-d="${i}">${t('btn.delete')}</button></li>`).join('');
  $('customList').querySelectorAll('[data-a]').forEach((b) => b.onclick = () => act(() => ctl.apply(customs()[+b.dataset.a], { danger: danger() })));
  $('customList').querySelectorAll('[data-d]').forEach((b) => confirm2(b, () => { const c = customs(); c.splice(+b.dataset.d, 1); ls.put('custom', c); renderCustoms(); }));
}
const renderOrigin = (o) => { delete $('originTxt').dataset.i18n; $('originTxt').textContent = desc(o); };
function renderSettings() {
  $('quickMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.m === S.mode));
  const left = ctl.boost.end ? Math.max(0, Math.ceil((ctl.boost.end - Date.now()) / 1000)) : 0;
  for (const id of ['boostBtn', 'boostDash', 'boostBig']) {
    $(id).classList.toggle('on', !!left); set(id, left ? t('set.boostLeft', { s: left }) : 'BOOST');
    $(id).disabled = !left && (ctl.bridage() || danger());
  }
  if ($('v-set').hidden) return;
  $('setNeedLink').hidden = linked();
  for (const el of $('v-set').querySelectorAll('.card:not(#gate):not(#setNeedLink), .profiles')) el.classList.toggle('locked', !linked() && !el.querySelector('#originBtn'));
  $('profiles').querySelectorAll('.prof').forEach((b) => b.classList.toggle('on', matches(PROFILES[b.dataset.p])));
  $('modeBtns').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.m === S.mode));
  document.querySelectorAll('.tg').forEach((b) => b.classList.toggle('on', !!(b.dataset.k === 'lock' ? S.locked : S[b.dataset.k])));
  $('vmaxIn').max = ctl.bridage() ? BRIDAGE_KMH : 45;
  const w = ctl.warmCfg(); $('warmBtn').setAttribute('aria-pressed', String(w.on)); set('warmBtn', t(w.on ? 'set.warmOff' : 'set.warmOn'));
  $('tapBoost').checked = !!prefs.tapBoost;
  const brid = ctl.bridage(); $('bridBtn').setAttribute('aria-pressed', String(brid)); set('bridBtn', t(brid ? 'set.bridOff' : 'set.bridOn'));
}
$('gateOk').onclick = () => { localStorage.setItem('ix4.writeOk', '1'); $('gate').hidden = true; toast(t('gate.done')); };
$('warmBtn').onclick = () => { const w = ctl.warmCfg(); ctl.setWarmup({ ...w, on: !w.on }); toast(t(w.on ? 'warm.offToast' : 'warm.onToast', { w: WARM_C })); render(); };
$('warmProf').onchange = (e) => ctl.setWarmup({ ...ctl.warmCfg(), profile: e.target.value });
$('tapBoost').onchange = (e) => { prefs.tapBoost = e.target.checked; savePrefs(); };
$('vmaxIn').oninput = () => { $('vmaxOut').textContent = $('vmaxIn').value; };
$('vmaxApply').onclick = () => act(() => ctl.setOne('vmax', +$('vmaxIn').value));
const boostClick = () => (ctl.boost.end ? act(() => ctl.stopBoost()) : act(() => ctl.startBoost(+$('boostSec').value, { danger: danger() })));
$('boostBtn').onclick = boostClick; $('boostDash').onclick = boostClick;
$('customSave').onclick = () => {
  const name = $('customName').value.trim();
  if (!name || S.vmax == null) return toast(t(name ? 'set.waitData' : 'set.needName'));
  ls.put('custom', [...customs(), { name, ...ctl.snapshot() }]); $('customName').value = ''; renderCustoms(); toast(t('set.customSaved', { n: name }));
};
$('originBtn').onclick = () => { const o = ctl.origin(); if (!o) return toast(t('set.originNone')); act(() => ctl.apply(o)); };
// Limitation 25 km/h discrète (« mode police ») : appui long 1 s sur le compteur = activée, 3 s = retirée (avec confirmation).
// Le drapeau est gardé tout de suite (localStorage) et l'écran passe en « Trajet quotidien » sans rien au-dessus de 25 km/h ;
// la trottinette reçoit ÉCO + 25 km/h, relus ; si elle n'est pas connectée, c'est appliqué dès la connexion (tick).
async function setPolice(on) {
  if (!on) { await ctl.setBridage(false); applyStyle(); render(); return toast(t('set.bridLifted')); }
  haptic([30, 40, 30]);
  try { if (ble()) await hello(); } catch { /* on réessaiera */ }
  const p = ctl.setBridage(true);
  applyStyle(); render();
  try { await p; toast(t('pol.on')); } catch { toast(t(linked() ? 'pol.retry' : 'pol.pending')); }
}
const togglePolice = () => (ctl.bridage() ? confirm(t('set.bridAsk')) && setPolice(false) : setPolice(true));
$('bridBtn').onclick = togglePolice;
let pressT = null;
$('gauge').addEventListener('pointerdown', () => {
  pressT = ctl.bridage() ? setTimeout(() => { haptic(80); togglePolice(); }, 3000) : setTimeout(() => setPolice(true), 1000);
});
$('gauge').addEventListener('contextmenu', (e) => e.preventDefault());
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('gauge').addEventListener(ev, () => clearTimeout(pressT));

/* ---------------- préférences (onglet Plus) ---------------- */
function buildPrefs() {
  $('langSel').value = lang; $('unitSel').value = U(); $('battSel').value = String(prefs.battLow);
  $('overSel').innerHTML = `<option value="0">${t('pref.off')}</option>` + [25, 30, 35, 40, 45].map((v) => `<option value="${v}">${nf(spd(v))} ${UNITS[U()].speed}</option>`).join('');
  $('overSel').value = String(prefs.over);
  $('tireProf').value = prefs.tireProf;
  $('tireDays').innerHTML = REMIND_DAYS.map((d) => `<option value="${d}">${t('tire.days', { d })}</option>`).join('');
  $('tireDays').value = String(prefs.tireDays);
  renderTires(); renderWake(); buildStyle();
}
$('langSel').onchange = async (e) => { prefs.lang = e.target.value; savePrefs(); await setLang(prefs.lang); afterLang(); };
$('unitSel').onchange = (e) => { prefs.units = e.target.value; savePrefs(); drawGauge(); buildPrefs(); };
$('battSel').onchange = (e) => { prefs.battLow = +e.target.value; savePrefs(); };
$('overSel').onchange = (e) => { prefs.over = +e.target.value; savePrefs(); };
$('tireProf').onchange = (e) => { prefs.tireProf = e.target.value; savePrefs(); renderTires(); };
$('tireDays').onchange = (e) => { prefs.tireDays = +e.target.value; savePrefs(); renderTires(); };

/* ---------------- pneus ---------------- */
function renderTires() {
  const p = TIRE_PROFILES[prefs.tireProf], tr = ls.get('tires', {});
  $('tireTarget').textContent = t('tire.target', { p: pressTxt(p) });
  $('tireIn').step = U() === 'imperial' ? '1' : '0.1';
  $('tireIn').placeholder = nf(toPress(p.min, U()), U() === 'imperial' ? 0 : 1);
  $('tireLast').textContent = tr.last ? t('tire.lastTxt', { d: new Date(tr.last).toLocaleDateString(lang), p: tr.bar ? `${nf(toPress(tr.bar, U()), U() === 'imperial' ? 0 : 1)} ${UNITS[U()].press}` : '—' }) : t('tire.never');
}
function tireChecked(value) {
  const v = parseFloat(String(value).replace(',', '.'));
  const bar = Number.isFinite(v) && v > 0 ? fromPress(v, U()) : TIRE_PROFILES[prefs.tireProf].min;
  ls.put('tires', { last: Date.now(), bar, odoAt: S.odo ?? null }); renderTires(); toast(t('tire.thanks')); haptic(20);
}
$('tireOk').onclick = () => tireChecked($('tireIn').value);
function tireBanners() {
  // Premier lancement : le premier rappel vient le lendemain (pas de bannière avant même d'avoir vu l'appli).
  if (!ls.get('tires', null)) ls.put('tires', { last: Date.now() - (prefs.tireDays - 1) * 86400e3 });
  const tr = ls.get('tires', {}), due = tireDue({ last: tr.last ?? 0, days: prefs.tireDays, temp: currentTemp().t, odo: S.odo, odoAt: tr.odoAt });
  const p = TIRE_PROFILES[prefs.tireProf];
  if (due.pressure && !banner.has('tire')) {
    banner('tire', `<p><b>${t('tire.bannerT')}</b> ${t('tire.bannerX', { p: pressTxt(p) })}</p>
      <div class="field"><label for="tireBIn">${t('tire.measured')} (${UNITS[U()].press})</label><input id="tireBIn" type="number" inputmode="decimal" step="${U() === 'imperial' ? 1 : 0.1}" placeholder="${nf(toPress(p.min, U()), U() === 'imperial' ? 0 : 1)}"></div>
      <div class="actions"><button class="btn primary" type="button" data-ok>${t('tire.ok')}</button><button class="btn ghost" type="button" data-later>${t('btn.later')}</button></div>`,
    (el) => { el.querySelector('[data-ok]').onclick = () => { tireChecked(el.querySelector('input').value); closeBanner('tire'); }; }, 'warn');
  }
  if (due.tread && !banner.has('tread')) {
    banner('tread', `<p>${t('tire.tread', { km: nf(dst(500)), u: UNITS[U()].dist })}</p><div class="actions"><button class="btn primary" type="button" data-ok>${t('tire.treadOk')}</button><button class="btn ghost" type="button" data-later>${t('btn.later')}</button></div>`,
      (el) => { el.querySelector('[data-ok]').onclick = () => { ls.put('tires', { ...ls.get('tires', {}), odoAt: S.odo }); closeBanner('tread'); }; }, 'warn');
  }
}

/* ---------------- bannières ---------------- */
const bannerEls = new Map();
function banner(id, html, wire, cls = '') {
  closeBanner(id);
  const el = document.createElement('div'); el.className = `banner ${cls}`; el.innerHTML = html;
  el.querySelector('[data-later]')?.addEventListener('click', () => closeBanner(id));
  wire?.(el); $('banners').append(el); bannerEls.set(id, el);
}
banner.has = (id) => bannerEls.has(id);
function closeBanner(id) { bannerEls.get(id)?.remove(); bannerEls.delete(id); }

/* ---------------- divers UI ---------------- */
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg;
  document.body.append(d); setTimeout(() => d.remove(), 3200);
}
function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch { /* iPhone : pas de vibration web */ } }
document.addEventListener('pointerdown', (e) => { if (e.target.closest('.btn, .tabs a, .prof, .tg, .seg4 button')) haptic(); });
// Action destructive : deux appuis (« Sûr ? ») avant d'agir.
function confirm2(btn, fn) {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('arm')) { clearTimeout(btn._t); btn.classList.remove('arm'); btn.textContent = btn._lbl; fn(); return; }
    btn._lbl = btn.textContent; btn.classList.add('arm'); btn.textContent = t('btn.sure');
    btn._t = setTimeout(() => { btn.classList.remove('arm'); btn.textContent = btn._lbl; }, 4000);
  });
}
function help(key) {
  $('helpTitle').textContent = t(key + '.t');
  let html = `<p>${t(key + '.x')}</p>`;
  if (key === 'help.range') {
    const T = currentTemp(), w = cons.whKm();
    html += `<p>${t('range.detail', { t: nf(T.t), wh: w && cons.s.km >= 3 ? nf(w, 1) : '—', km: nf(dst(cons.s.km), 1) })}</p>
      <p><button class="btn" type="button" id="weatherBtn">${t(prefs.weather ? 'range.wxNow' : 'range.wxOn')}</button></p>
      <p class="fine">${t('range.attr')} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p>`;
  }
  if (key === 'help.ble' && isIOS) html += `<p><a class="btn primary" href="https://apps.apple.com/app/id1492822055" target="_blank" rel="noopener">Bluefy</a></p>`;
  $('helpBody').innerHTML = html;
  $('weatherBtn')?.addEventListener('click', async (e) => {
    prefs.weather = true; savePrefs(); e.target.classList.add('busy');
    await refreshWeather(true); e.target.classList.remove('busy'); $('helpDlg').close(); render();
    toast(ls.get('weather', null) ? t('range.wxOk', { t: nf(ls.get('weather').t) }) : t('range.wxFail'));
  });
  $('helpDlg').showModal();
}
document.addEventListener('click', (e) => { const h = e.target.closest('[data-help]'); if (h) help(h.dataset.help); });

/* ---------------- navigation (#dash, #scooter, #trips, #more) : 2 niveaux max, retour Android/iOS natif ---------------- */
const ROUTES = { dash: ['v-dash', 'nav.dash'], scooter: ['v-set', 'nav.set'], trips: ['v-trips', 'nav.trips'], more: ['v-more', 'nav.more'] };
function go(r) { if (location.hash.slice(1) !== r) location.hash = r; else route(); }
// Position de défilement gardée par onglet pendant 2 min (aller-retour rapide) ; au-delà, ou en touchant l'onglet déjà ouvert : en haut (comme iOS).
const KEEP_SCROLL_MS = 2 * 60e3, scrollMem = {};
let curRoute = null;
function route() {
  const r = ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'dash', [view, title] = ROUTES[r];
  if (curRoute && curRoute !== r) scrollMem[curRoute] = { y: scrollY, at: Date.now() };
  const mem = curRoute !== r && scrollMem[r], backTo = mem && Date.now() - mem.at < KEEP_SCROLL_MS ? mem.y : 0;
  curRoute = r;
  for (const [, [v]] of Object.entries(ROUTES)) $(v).hidden = v !== view;
  document.querySelectorAll('.tabs a').forEach((a) => { const on = a.dataset.v === view; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('pageTitle').dataset.i18n = title; $('pageTitle').textContent = t(title);
  $('backBtn').hidden = r === 'dash'; document.body.dataset.view = r;
  if (r === 'trips') renderTrips();
  if (r === 'more') buildPrefs();
  cache.clear(); render(); scrollTo(0, backTo);
}
addEventListener('hashchange', route);
document.querySelectorAll('.tabs a').forEach((a) => a.addEventListener('click', () => { if (a.classList.contains('on')) scrollTo({ top: 0, behavior: 'smooth' }); }));
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 24), { passive: true }); // barre du haut façon iOS
$('backBtn').onclick = () => go('dash');

/* ---------------- présentation au premier lancement (4 écrans, « Passer » toujours visible) ---------------- */
const TOUR = [['tour.1', 'i-gauge'], ['tour.2', 'i-bt'], ['tour.3', 'i-target'], ['tour.4', 'i-gear']];
let tourI = 0;
function showTour(i = 0) {
  tourI = i;
  const [k, ico] = TOUR[i];
  $('tourTitle').textContent = t(k + '.t'); $('tourTxt').textContent = t(k + (k === 'tour.2' && isIOS ? '.ios' : '.x'));
  $('tourIco').innerHTML = `<use href="#${ico}"/>`;
  $('tourDots').innerHTML = TOUR.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
  $('tourNext').textContent = t(i === TOUR.length - 1 ? 'tour.go' : 'tour.next');
  if (!$('tour').open) $('tour').showModal();
}
const endTour = () => { $('tour').close(); ls.put('toured', true); };
$('tourNext').onclick = () => (tourI < TOUR.length - 1 ? showTour(tourI + 1) : endTour());
$('tourSkip').onclick = endTour;
$('tour').addEventListener('cancel', () => ls.put('toured', true));
$('tourBtn').onclick = () => showTour(0);

/* ---------------- installation, hors ligne, compatibilité ---------------- */
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('installBtn').hidden = false; $('installCard').hidden = false; });
addEventListener('appinstalled', () => { $('installCard').hidden = true; toast(t('inst.done')); });
$('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('installBtn').hidden = true; };
const netBadge = () => { $('offline').hidden = navigator.onLine; };
addEventListener('online', () => { netBadge(); checkUpdate(); if (prefs.weather) refreshWeather(); });
addEventListener('offline', netBadge);
function compat() {
  $('installCard').hidden = standalone || !(isIOS || installEvt);
  if (isIOS && !standalone) { $('installTxt').textContent = t('inst.ios'); }
  $('iosUpd').hidden = !isIOS;
  if (!navigator.bluetooth) {
    $('connect').hidden = true; $('demoBtn').classList.add('primary');
    $('noBle').hidden = false; $('noBle').textContent = t(isIOS ? 'noble.ios' : 'noble.other');
    delete $('emptyTxt').dataset.i18n; $('emptyTxt').textContent = t('empty.noBle');
  }
}

/* ---------------- mise à jour automatique (version.json + Service Worker) ---------------- */
let pendingUpdate = null, lastCheck = 0, wantReload = false;
async function checkUpdate() {
  if (!navigator.onLine || Date.now() - lastCheck < 60e3) return;
  lastCheck = Date.now();
  try {
    const v = await (await fetch('version.json', { cache: 'no-store' })).json();
    const kind = updateKind(APP_VERSION, v);
    if (!kind) return;
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update().catch(() => {});
    pendingUpdate = { kind, version: v.currentVersion };
    maybeApplyUpdate();
  } catch { /* hors ligne : on réessaiera */ }
}
// Correctif : appliqué sans rien demander, mais jamais pendant une session Bluetooth (on attend la déconnexion).
// Nouvelle version : bannière « Mettre à jour / Plus tard » (Plus tard = pas avant 24 h). Obligatoire : pas de « Plus tard ».
function maybeApplyUpdate() {
  const u = pendingUpdate; if (!u) return;
  if (u.kind === 'silent') { if (!linked()) applyUpdate(); return; }
  const snooze = ls.get('updSnooze', {});
  if (u.kind === 'notify' && snooze.v === u.version && Date.now() - snooze.at < 86400e3) return;
  if (banner.has('upd')) return;
  banner('upd', `<p><b>${t(u.kind === 'force' ? 'upd.forceT' : 'upd.newT', { v: u.version })}</b> ${t(u.kind === 'force' ? 'upd.forceX' : 'upd.newX')}</p>
    <div class="actions"><button class="btn primary" type="button" data-go>${t('upd.now')}</button>${u.kind === 'force' ? '' : `<button class="btn ghost" type="button" data-later>${t('btn.later')}</button>`}</div>`,
  (el) => {
    el.querySelector('[data-go]').onclick = () => ((S.speed ?? 0) > 1 ? toast(t('upd.stopFirst')) : applyUpdate(true));
    el.querySelector('[data-later]')?.addEventListener('click', () => ls.put('updSnooze', { v: u.version, at: Date.now() }));
  }, u.kind === 'force' ? 'force' : '');
}
async function applyUpdate(manual = false) {
  // Anti-boucle : GitHub Pages garde les fichiers 10 min en cache CDN ; si version.json est neuf mais pas encore app.js,
  // on ne relance pas un rechargement automatique pour la même version avant 15 min.
  const last = ls.get('updTry', {}), v = pendingUpdate?.version;
  if (!manual && last.v === v && Date.now() - last.at < 15 * 60e3) return;
  ls.put('updTry', { v, at: Date.now() });
  wantReload = true;
  const reg = await navigator.serviceWorker?.getRegistration();
  const sw = reg?.waiting ?? (await new Promise((r) => { // attend la fin du téléchargement du nouveau Service Worker (15 s max)
    const inst = reg?.installing; if (!inst) return r(null);
    inst.addEventListener('statechange', () => inst.state === 'installed' && r(inst));
    setTimeout(() => r(null), 15000);
  }));
  if (sw) sw.postMessage('skip'); else location.reload(); // controllerchange → rechargement
}
navigator.serviceWorker?.addEventListener('controllerchange', () => { if (wantReload) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
addEventListener('focus', checkUpdate);
$('updBtn').onclick = async () => {
  if (!navigator.onLine) return toast(t('upd.offline'));
  $('updBtn').classList.add('busy'); lastCheck = 0; await checkUpdate(); $('updBtn').classList.remove('busy');
  if (!pendingUpdate) toast(t('upd.upToDate', { v: APP_VERSION }));
  else if (pendingUpdate.kind === 'silent') applyUpdate(true);
};
// Ceinture de sécurité (iPhone surtout) : 5 appuis rapides sur le logo = vider le cache de l'appli et recharger.
// Les données (calibration, records, trajets) sont dans localStorage/IndexedDB : elles restent.
let taps = [];
$('logo').onclick = async () => {
  const now = Date.now(); taps = [...taps.filter((x) => now - x < 2000), now];
  if (taps.length < 5) return;
  taps = [];
  if (!navigator.onLine) return toast(t('upd.offline'));
  toast(t('upd.hard'));
  for (const r of (await navigator.serviceWorker?.getRegistrations()) ?? []) await r.unregister();
  for (const k of (await caches?.keys()) ?? []) await caches.delete(k);
  location.replace(`./?v=${Date.now()}${location.hash}`);
};

/* ---------------- profils de conducteur (onglet Plus → Style) ---------------- */
// Un profil = un type de conducteur : quelles tuiles, dans quel ordre, quelle disposition, quelles couleurs.
// Sources (README) : écrans prêts à choisir des tableaux de bord moto, règle des 2 s de coup d'œil, boutons ≥ 22 mm,
// ambre peu lumineux la nuit, noir sur blanc au soleil, pouce droit pris par l'accélérateur.
const TILE_KEYS = ['batt', 'trip', 'odo', 'mode', 'dur', 'avg', 'temp', 'volt', 'range', 'chrono', 'g', 'power', 'amp', 'gps', 'cons', 'light'];
const PROFILES_UI = {
  ecran: { arr: 'std', cols: 2, pal: 'neon', g: ['#30d158', '#ffd60a', '#ff453a'], tiles: ['batt', 'range', 'trip', 'dur', 'avg', 'mode', 'temp', 'volt', 'g', 'chrono', 'odo'] },
  daily: { arr: 'flow', cols: 2, pal: 'neon', g: ['#30d158', '#ffd60a', '#ff9f0a'], tiles: ['batt', 'range', 'trip', 'dur'] },
  tour: { arr: 'flow', cols: 2, pal: 'green', g: ['#30d158', '#ffd60a', '#ff9f0a'], tiles: ['range', 'cons', 'batt', 'trip', 'avg', 'temp'] },
  sport: { arr: 'sport', cols: 3, pal: 'red', g: ['#ff9f0a', '#ff453a', '#ff375f'], tiles: ['batt', 'temp', 'volt', 'power', 'g', 'chrono'] },
  tech: { arr: 'flow', cols: 3, pal: 'neon', g: ['#30d158', '#ffd60a', '#ff453a'], more: true,
    tiles: ['batt', 'volt', 'amp', 'power', 'cons', 'temp', 'range', 'odo', 'trip', 'avg', 'g', 'gps', 'mode', 'dur', 'chrono', 'light'] },
  night: { arr: 'flow', cols: 2, pal: 'night', g: ['#8a3000', '#d05000', '#ff3b1f'], tiles: ['batt', 'range', 'light', 'temp'] },
  sun: { arr: 'flow', cols: 2, pal: 'sun', g: ['#0047a0', '#b06a00', '#c4001d'], tiles: ['batt', 'range', 'temp', 'trip'] },
};
const ACCENT = { green: '#30d158', red: '#ff375f' }; // neon : couleurs de base ; night/sun : palette complète en CSS
const STYLE0 = { profile: 'ecran', accent: null, anim: true, size: 'm', side: 'left', hide: [] };
let sty = { ...STYLE0, ...ls.get('style', {}) };
if (!PROFILES_UI[sty.profile]) sty.profile = 'ecran'; // anciens réglages (ambiances 1.4)
function applyStyle() {
  const key = ctl.bridage() ? 'daily' : sty.profile, P = PROFILES_UI[key], r = document.documentElement.style, body = document.body;
  Object.assign(body.dataset, { profile: key, arr: P.arr, pal: P.pal, size: sty.size, side: sty.side });
  r.setProperty('--cols', P.cols);
  const acc = sty.accent || ACCENT[P.pal];
  if (acc && P.pal !== 'night' && P.pal !== 'sun') { r.setProperty('--neon', acc); r.setProperty('--neon-d', acc + '55'); }
  else { r.removeProperty('--neon'); r.removeProperty('--neon-d'); }
  document.querySelectorAll('#grad stop').forEach((s, i) => s.setAttribute('stop-color', P.g[i]));
  r.setProperty('--c-mid', P.g[1]); r.setProperty('--c-hi', P.g[2]); // chiffre de vitesse aux couleurs de l'anneau
  $('sideSel').closest('.field').hidden = P.arr !== 'sport'; // ne sert qu'au profil Sport
  $('accentIn').closest('.field').hidden = P.pal === 'night' || P.pal === 'sun'; // palettes fixes : la couleur n'y change rien
  document.querySelectorAll('[data-tile]').forEach((el) => {
    const i = P.tiles.indexOf(el.dataset.tile);
    el.hidden = i < 0 || sty.hide.includes(el.dataset.tile); el.style.order = i;
  });
  // 2 colonnes : une tuile seule en fin de grille prend toute la largeur (pas de trou)
  const WIDE = key === 'tech' ? ['range', 'chrono'] : ['range', 'chrono', 'g'];
  const singles = [...document.querySelectorAll('[data-tile]')].filter((el) => !el.hidden && !WIDE.includes(el.dataset.tile)).sort((a, b) => a.style.order - b.style.order);
  singles.forEach((el, i) => el.classList.toggle('fill', P.cols === 2 && P.arr !== 'sport' && singles.length % 2 === 1 && i === singles.length - 1));
  document.querySelector('details.more').open = !!P.more;
  cache.clear();
}
function saveStyle() { ls.put('style', sty); applyStyle(); buildStyle(); }
function buildStyle() {
  $('layouts').innerHTML = Object.keys(PROFILES_UI).map((k) =>
    `<button type="button" data-lay="${k}" aria-pressed="${sty.profile === k}"><b>${t('pf.' + k)}</b><small>${t('pf.' + k + '.x')}</small></button>`).join('');
  $('layouts').querySelectorAll('button').forEach((b) => b.onclick = () => {
    const k = b.dataset.lay; sty = { ...sty, profile: k, accent: null, hide: [] }; saveStyle(); toast(t('lay.done', { n: t('pf.' + k) }));
  });
  const P = PROFILES_UI[sty.profile];
  $('accentIn').value = sty.accent || ACCENT[P.pal] || '#0a84ff';
  $('animChk').checked = sty.anim; $('sizeSel').value = sty.size; $('sideSel').value = sty.side;
  $('tileChk').innerHTML = P.tiles.map((k) => `<label><input type="checkbox" data-k="${k}" ${sty.hide.includes(k) ? '' : 'checked'}>${t('sty.t.' + k)}</label>`).join('');
  $('tileChk').querySelectorAll('input').forEach((c) => c.onchange = () => {
    sty.hide = [...$('tileChk').querySelectorAll('input:not(:checked)')].map((x) => x.dataset.k); saveStyle();
  });
}
$('accentIn').oninput = (e) => { sty.accent = e.target.value; ls.put('style', sty); applyStyle(); };
$('animChk').onchange = (e) => { sty.anim = e.target.checked; saveStyle(); if (sty.anim && !reduceMotion) sweep = { t0: performance.now() + 300 }; }; // aperçu tout de suite
$('sizeSel').onchange = (e) => { sty.size = e.target.value; saveStyle(); };
$('sideSel').onchange = (e) => { sty.side = e.target.value; saveStyle(); };
confirm2($('styleReset'), () => { sty = { ...STYLE0 }; saveStyle(); toast(t('sty.done')); });
applyStyle();

// BOOST du profil sportif : un appui pour lancer, un appui pour arrêter (choix du pilote ; bloqué si alerte ou limitation).
$('boostBig').onclick = () => { haptic(40); boostClick(); };

/* ---------------- démarrage ---------------- */
function afterLang() {
  document.title = t('meta.title'); document.querySelector('meta[name=description]').content = t('meta.desc');
  drawGauge(); buildSettings(); buildPrefs(); compat(); route(); onLinkChange(); renderTrips();
  set('appVer', APP_VERSION); $('aboutLink').href = lang === 'fr' ? 'a-propos.html' : 'about.html';
  const u = new URL(location.href); if (u.searchParams.has('v')) { u.searchParams.delete('v'); history.replaceState(null, '', u); }
}
drawGauge();
setTimeout(() => $('splash').classList.add('gone'), animOn ? 900 : 0);
document.querySelectorAll('[data-goto]').forEach((b) => b.onclick = () => $(b.dataset.goto).scrollIntoView({ behavior: 'smooth', block: 'start' }));
requestAnimationFrame(frame); // l'aiguille démarre tout de suite, sans attendre le réseau
netBadge();
await setLang(pickLang(prefs.lang));
afterLang();
const demoLink = new URLSearchParams(location.search).has('demo'); // lien partageable « essayer la démo »
if (demoLink) startSim(); else if (!ls.get('toured', false)) showTour(0);
setTimeout(tireBanners, 2500); setInterval(tireBanners, 10 * 60e3);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => checkUpdate()).catch(() => {});
