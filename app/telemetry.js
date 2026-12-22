// Trames reçues : décodage, contrôles de cohérence, chrono 0 → 45 et records, double appui Boost, enregistreur.
import { $, ls, haptic, download } from './util.js';
import { S, st, records, prefs, ble, real, linked, danger, nf, spd, dst, U, ALERT, hooks } from './state.js';
import { makeAlerter, makeMilestones, makeBurst } from './alerts.js';
import { makeResistance, addDay } from './battery.js';
import { set, toast, say, speak } from './ui.js';
import { t } from './i18n.js';
import { capOf, parseFrame, decodeReport, decodeLimits, hex } from './protocol.js';
import { makeChrono, makeDoubleTap, UNITS, localDay } from './calc.js';
import { ctl, writeOk, act, readLimits, alive } from './link.js';
import { noteOdo } from './care.js';
import { makeFlow } from './ride.js';
import { rangeNow } from './range.js';
import { onSpeed, onPower } from './trip.js';

export const chrono = makeChrono();
const tap = makeDoubleTap();
hooks.forgetRun = () => { chrono.reset(); tap.reset(); };
const alerter = makeAlerter(), milestones = makeMilestones();
// Santé batterie (estimation, lecture seule) : résistance interne mesurée pendant les accélérations, vraie trottinette seulement.
export const battR = { live: makeResistance(), day: null, today: [] };
function feedBattery(now, r) {
  if (!ble() || r.current == null) return;
  const x = battR.live.feed(now, S.voltage, r.current); if (x == null) return;
  const d = localDay(Date.now()); if (battR.day !== d) { battR.day = d; battR.today = []; }
  battR.today.push(x);
  if (battR.today.length % 10 === 0) ls.put('battR', addDay(ls.get('battR', []), d, battR.today));
} // batterie faible, survitesse, moteur chaud : une annonce au franchissement
export const badSpeed = makeBurst(); // vitesses absurdes ignorées : alerte seulement si ça se répète

/* ---------------- chrono 0 → 45 et records ---------------- */
export function chronoTarget() {
  const cap = S.mode != null && S.vmax != null ? capOf(S.mode, S.vmax, S.speedMax) : 45;
  return cap >= 10 && cap < 45 ? cap : 45; // bridé ou mode lent : 0 → plafond
}
export function feedChrono(tMs, kmh) {
  const was = chrono.state;
  chrono.feed(tMs, kmh, chronoTarget());
  if (was === chrono.state || (chrono.state !== 'done' && chrono.state !== 'fail')) return;
  const done = chrono.state === 'done', r1 = (x) => Math.round(x * 10) / 10;
  st.chronoZero = !done;
  if (done) st.chronoLast = { target: chrono.target, s: r1(chrono.result), at: Date.now() };
  if (!real()) { if (done) toast(t('chrono.demo', { s: nf(st.chronoLast.s, 1) })); return; }
  if (done) ls.put('chronoLast', st.chronoLast);
  // Records 0→25, 0→35, 0→45 (et 0→plafond si bridé) : un essai raté garde les temps intermédiaires déjà passés.
  const beaten = Object.entries(chrono.splits).map(([k, v]) => [+k, r1(v)]).filter(([k, v]) => !records.chrono[k] || v < records.chrono[k]);
  if (!beaten.length) return;
  for (const [k, v] of beaten) records.chrono[k] = v;
  ls.put('records', records); haptic(60);
  toast(t('chrono.newRec', { s: beaten.map(([k, v]) => `0 → ${k} : ${nf(v, 1)} s`).join(' · ') }));
}

/** Point de route lu à voix haute : « 5 km. Batterie 64 %. Autonomie 22 à 26 km. » */
export function trackTxt(d, r) {
  const unit = t(U() === 'imperial' ? 'track.mi' : 'track.km');
  return [`${nf(d)} ${d === 1 && U() === 'imperial' ? t('track.mi1') : unit}.`, S.battery == null ? '' : t('track.batt', { b: nf(S.battery) }), r ? t('track.range', { a: nf(dst(r.lo)), b: nf(dst(r.hi)), u: unit }) : ''].filter(Boolean).join(' ');
}

/* ---------------- trames ---------------- */
const rawLog = [], flow = makeFlow();
const rec = { on: false, t0: 0, lines: [] };
export function onFrame(u8) {
  const now = performance.now(); // horodatage à la réception : base du chrono
  rawLog.unshift(hex(u8)); rawLog.length = Math.min(rawLog.length, 12);
  if (rec.on && rec.lines.length < 50000) rec.lines.push(`${((now - rec.t0) / 1000).toFixed(2)} ${hex(u8)}`);
  const f = parseFrame(u8), lim = decodeLimits(f);
  if (lim) { Object.assign(S, lim); st.limitsAt = now; return; }
  const r = decodeReport(f);
  if (!r) return;
  if (r.vmax > S.speedMax) { delete S.speedMax; delete S.speedMin; } // au-dessus des bornes connues : elles sont périmées
  // Vitesse max changée sans nous (bridage / débridage sur la trottinette) : relire les bornes.
  if (r.vmax != null && S.vmax != null && r.vmax !== S.vmax && ble() && writeOk()) readLimits().catch(() => {});
  // Vitesse brute = dixièmes de km/h (0x01C2 = 450 → 45,0 km/h, capture à 45 km/h). Valeur absurde ignorée.
  if (r.speed > 80) { delete r.speed; badSpeed.add(now); }
  // Puissance = tension × courant (PROTOCOL.md) : > 1 000 W en pleine accélération est normal (800 W nominal, pointe ≈ 48 V × 25 A).
  // Valeur incohérente avec V × I (trame abîmée) : on recalcule.
  if (r.power != null && r.voltage > 0 && r.current != null && Math.abs(r.power - r.voltage * r.current) > 50 + 0.2 * r.voltage * r.current) r.power = Math.round(r.voltage * r.current * 10) / 10;
  Object.assign(S, r);
  const steady = flow(now, Date.now());
  if (!steady) tap.reset();
  if (r.speed != null) { alive(now); onSpeed(now, r.speed); }
  if (r.power != null) onPower(now, r);
  if (steady && r.current != null && tap.feed(now, r.current) && prefs.tapBoost && writeOk() && !ctl.boost.end && (ble() || st.simTimer)) { haptic([40, 40, 40]); act(() => ctl.startBoost(30, { danger: danger() })); }
  if (steady && r.speed != null) feedChrono(now, r.speed);
  feedBattery(now, r);
  const { back, far } = rangeNow(now);
  const news = !linked() ? [] : alerter({ ...S, back: back == null ? null : far, battLow: prefs.battLow, over: prefs.over, warn: ALERT.tempWarn, hot: ALERT.tempHot }, Date.now());
  // Plusieurs alertes dans la même trame : un seul message, la plus grave d'abord.
  if (news.length) say(['hot', 'warm', 'over', 'batt', 'back'].filter((k) => news.includes(k)).map((k) => t('say.' + k, { b: nf(S.battery), v: `${nf(spd(prefs.over))} ${UNITS[U()].speed}`, t: nf(S.motorTemp), d: `${nf(dst(back))} ${UNITS[U()].dist}` })).join('. '), { strong: news.includes('hot') });
  const trip = st.trip, round = linked() && r.speed != null ? milestones(dst(trip.dist), prefs.sayEvery, trip, U()) : null;
  if (round) speak(trackTxt(round, rangeNow(now).r), { polite: true });
  if (r.motorTemp != null) trip.tmax = Math.max(trip.tmax ?? -99, r.motorTemp);
  if (r.battery != null) { trip.bmin = Math.min(trip.bmin ?? 999, r.battery); if (trip.bend == null || ((S.power ?? 0) < 100 && Date.now() - (trip.last ?? Date.now()) < 60e3)) trip.bend = r.battery; } // niveau réel : lu sans effort du moteur (en pleine accélération, il plonge), et pas après une recharge
  if (r.power != null) trip.wmax = Math.max(trip.wmax, r.power);
  if (r.odo != null && real()) noteOdo(r.odo);
}

/* ---------------- enregistreur de trames (pour l'analyse) ---------------- */
$('recBtn').onclick = () => {
  if (!rec.on) { Object.assign(rec, { on: true, t0: performance.now(), lines: [] }); $('recBtn').textContent = t('adv.stop'); return; }
  rec.on = false; $('recBtn').textContent = t('adv.rec');
  download(`trames-ix4-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`, rec.lines.join('\n'), 'text/plain');
  toast(t('adv.saved', { n: rec.lines.length }));
};
setInterval(() => { if (!$('v-more').hidden) set('raw', rawLog.join('\n')); }, 1000);

/* ---------------- saisie manuelle ---------------- */
$('manSpeed').oninput = (e) => { feedChrono(performance.now() - 1, S.speed ?? 0); S.speed = +e.target.value; set('manSpeedV', nf(spd(S.speed))); feedChrono(performance.now(), S.speed); };
$('manBatt').oninput = (e) => { S.battery = +e.target.value; set('manBattV', e.target.value); };
