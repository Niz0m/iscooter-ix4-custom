// Trajet en cours (intégré depuis la vitesse), historique et exports.
import { $, ls, download, keepStorage } from './util.js';
import { S, st, prefs, records, cons, capacity, newTrip, real, U, nf, spd, dst, hm, hooks } from './state.js';
import { cache, toast, confirm2 } from './ui.js';
import { t, lang } from './i18n.js';
import { UNITS, tripStale, tripHasContent, finishTrip, localDay, tempFactor } from './calc.js';
import { allTrips, addTrip, clearTrips, getSamples, putSamples, deleteTrip } from './store.js';
import { currentTemp, flushG, gpsCheck } from './sensors.js';
import { demoTrips } from './sim.js';
import { makeRide, fillGap } from './ride.js';
import { periodStats, weeks, costOf, tripsCSV } from './tripstats.js';
import { noteSoc, saveSoc } from './range.js';
import { openTrip, euro } from './tripview.js';

// Sauvegarde locale du trajet en cours (vraie trottinette seulement) : toutes les 5 s, en quittant l'appli et à la perte de liaison.
const SAMPLE_MS = 2000, SAMPLE_MAX = 10800; // un échantillon toutes les 2 s, 6 h au plus
let lastSampSave = 0, sampOk = true; // sampOk : échantillons déjà rechargés (reprise d'un trajet après rechargement de la page)
function saveSamples() { lastSampSave = performance.now(); if (sampOk && st.samples.length) putSamples(st.trip.start, st.samples); }
function persist(withSamples = true) {
  if (st.restoring) return; // sauvegarde en cours de restauration : on ne l'écrase pas avant le rechargement
  ls.put('trip', st.trip); ls.put('cons', cons.s); saveSoc(); if (gpsCheck.s.n) ls.put('gpsCheck', gpsCheck.s);
  if (withSamples) saveSamples();
  if (st.recDirty) { ls.put('records', records); st.recDirty = false; }
}
addEventListener('pagehide', () => real() && persist());
document.addEventListener('visibilitychange', () => document.hidden && real() && persist());

// Trajet ancien (20 min sans rouler ou autre jour) : rangé tout seul dans l'historique, puis nouveau trajet.
function rollTrip() {
  const old = st.trip, oldS = st.samples;
  st.trip = newTrip(); st.samples = []; ls.put('trip', st.trip);
  if (!tripHasContent(old)) return;
  (oldS.length && sampOk ? putSamples(old.start, oldS) : Promise.resolve()).then(() => addTrip(finishTrip(old))).then(() => { toast(t('trip.autoSaved', { d: new Date(old.start).toLocaleDateString(lang) })); if (!$('v-trips').hidden) renderTrips(); }, () => toast(t('trip.saveFail')));
}
// Au lancement : trajet d'hier jamais terminé, rangé tout de suite. Trajet du jour : appli peut-être fermée en route, on laisse 1 min
// pour se reconnecter, le compteur de la trottinette dira s'il faut le continuer.
if (tripStale(st.trip, Date.now()) && tripHasContent(st.trip)) {
  const old = st.trip, at = old.ctr?.at;
  if (at && Date.now() - at < 3 * 3600e3 && localDay(at) === localDay(Date.now())) setTimeout(() => { if (st.trip === old && !real() && tripStale(old, Date.now())) rollTrip(); }, 60e3);
  else rollTrip();
}
if (st.trip.last) { // trajet repris après un rechargement : on retrouve ses échantillons
  sampOk = false;
  const mine = st.samples; // le tableau de CE trajet, même mis de côté par la démo entre-temps
  getSamples(st.trip.start).then((a) => { mine.unshift(...a); sampOk = true; }); // vide jusque-là : rien n'est ajouté tant que sampOk est faux
}

// Un échantillon : entiers seulement (vitesse ×10, position ×1e5) pour rester léger. GPS : seulement si autorisé, précis (< 30 m) et récent.
function sample(wall) {
  const p = st.lastPos, gps = prefs.gpsTrace !== false && p && p.accuracy < 30 && wall - st.lastPosAt < 10000;
  const n = (v) => (v == null || Number.isNaN(v) ? null : Math.round(v));
  return [Math.max(0, Math.round((wall - st.trip.start) / 1000)), Math.round((S.speed ?? 0) * 10), n(S.battery), n(S.power), n(S.motorTemp),
    gps ? Math.round(p.latitude * 1e5) : null, gps ? Math.round(p.longitude * 1e5) : null];
}

// Tout est compté à l'arrivée des trames (telemetry.js), pas par un minuteur : juste aussi écran éteint.
const ride = makeRide();
let lastSave = 0, lastSamp = 0, wasReal = false, lastFrame = 0;
/** Trame de vitesse : distance, temps, vitesse max, échantillon, sauvegarde. */
export function onSpeed(now, sp) {
  const isReal = real(), wall = Date.now(), step = ride.speed(now, sp); lastFrame = now; st.dv = step.dv;
  const stale = isReal && tripStale(st.trip, wall);
  if (stale && st.trip.ctr && ride.settling(now)) return; // a-t-il roulé pendant la coupure ? Le compteur le dira dans 1 s
  if (isReal) gpsCheck.speed(now, sp);
  if (isReal && sp > 1) {
    if (stale) rollTrip();
    if (!st.trip.last) st.trip.start = wall; // départ = premier mouvement (pas l'heure du dernier « Terminer »)
    st.trip.last = wall;
  }
  const trip = st.trip;
  trip.dist += step.km;
  if (sp > 1) trip.moveSec += step.sec;
  if (trip.bstart == null && S.battery != null) trip.bstart = S.battery;
  if (isReal && sampOk && trip.last && now - lastSamp >= SAMPLE_MS && st.samples.length < SAMPLE_MAX) { lastSamp = now; st.samples.push(sample(wall)); }
  trip.vmax = Math.max(trip.vmax, sp);
  if (isReal && sp > records.vmax) { records.vmax = sp; st.recDirty = true; }
  if (isReal && now - lastSave > 5000) { lastSave = now; persist(now - lastSampSave > 30000); }
}
/** Trame de puissance et de compteurs : énergie, et distance manquée pendant une coupure. */
export function onPower(now, r) {
  const dt = ride.power(now), trip = st.trip; // trajet d'avant une éventuelle clôture
  if (dt && r.power != null) { cons.add(r.power, S.speed ?? 0, dt, S.mode); trip.wh = (trip.wh || 0) + (Math.max(0, r.power) * dt) / 3600; }
  if (!real()) return;
  if (capacity.feed(now / 1000, S.battery, r.power, tempFactor(currentTemp().t)) && !st.restoring) ls.put('capa', capacity.s);
  noteSoc();
  if (r.trip == null) return;
  const wall = Date.now(), k = trip.ctr, from = k?.at ?? wall;
  if (k && r.trip > k.c && tripStale(trip, k.at)) { rollTrip(); st.trip.ctr = { ...k, d: k.d - trip.dist }; } // garée plus de 20 min avant ce trou : il compte pour le nouveau trajet
  addMissed(st.trip, ride.counter(now, wall, r.trip, st.trip), from, wall);
}
function addMissed(trip, km, from, wall) {
  if (!km) return;
  if (!trip.last) trip.start = from;
  fillGap(trip, km, (wall - from) / 1000); trip.last = wall;
  if (km >= 0.2) toast(t('trip.filled', { d: nf(dst(km), 1), u: UNITS[U()].dist }));
}
setInterval(() => {
  const now = performance.now(), isReal = real();
  if (st.manualOn) onSpeed(now, S.speed ?? 0); // saisie à la main : pas de trames
  if (now - lastFrame > 1000) st.dv = 0;
  if (wasReal && !isReal) { lastSave = now; persist(); } // liaison perdue : sauvegarde tout de suite
  wasReal = isReal;
}, 250);

async function saveTrip() {
  const trip = st.trip;
  if (!real()) return toast(t('trip.demo'));
  if (trip.dist < 0.01 && trip.moveSec < 5) return toast(t('trip.empty'));
  if (sampOk && st.samples.length) await putSamples(trip.start, st.samples);
  flushG();
  try { await addTrip(finishTrip(trip, Date.now())); } catch { return toast(t('trip.saveFail')); } // trajet gardé à l'écran
  resetTrip(); toast(t('trip.saved'));
}
function resetTrip(discard = false) { // discard : trajet jeté, ses échantillons aussi
  if (discard && st.trip.last) deleteTrip(st.trip.start);
  st.trip = newTrip(); st.samples = []; if (real()) ls.put('trip', st.trip);
}
const hhmmDur = (s) => `${Math.floor(s / 3600)} h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}`; // total : « 1 h 05 », plus clair que 65:00
const sumTxt = (r) => { const u = UNITS[U()]; return `${nf(dst(r.km), 1)} ${u.dist} · ${r.n === 1 ? t('trips.one') : t('trips.many', { n: r.n })} · ${hhmmDur(r.moveSec)}${r.wh >= 1 && prefs.kwh ? ` · ≈ ${euro(costOf(r.wh, prefs.kwh))}` : ''}`; };

const PAGE = 30; // trajets dessinés d'un coup
let shown = PAGE, examples = null; // examples : trajets inventés de la démo, affichés en ce moment
const monthOf = (ms) => { const s = new Date(ms).toLocaleDateString(lang, { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
export async function renderTrips() {
  hooks.renderBackup?.();
  const saved = await allTrips(), ex = !saved.length && st.simTimer ? demoTrips(Date.now()) : null; // démo sans trajet à soi : des exemples
  const list = ex ? ex.map((x) => x.trip) : saved, u = UNITS[U()], now = Date.now();
  const months = new Map(), mk = (ms) => { const d = new Date(ms); return d.getFullYear() * 12 + d.getMonth(); };
  for (const x of list) { const k = mk(x.start); if (!months.has(k)) months.set(k, []); months.get(k).push(x); }
  const head = (x) => { const l = months.get(mk(x.start)); return l[0] === x ? `<li class="month"><h3>${monthOf(x.start)}</h3><small>${sumTxt(periodStats(l, now, 'all'))}</small></li>` : ''; }; // au-dessus du 1er trajet du mois
  $('tripList').innerHTML = list.slice(0, shown).map((x) => `${head(x)}<li><button type="button" class="card tripbtn" data-start="${x.start}"><div class="k">${new Date(x.start).toLocaleString(lang)}</div>
    <div class="t"><div><b>${nf(dst(x.dist), 1)} ${u.dist}</b>${t('trips.dist')}</div><div><b>${hm(x.moveSec)}</b>${t('trips.moving')}</div>
    <div><b>${nf(spd(x.avg))} ${u.speed}</b>${t('trips.avg')}</div><div><b>${nf(spd(x.vmax))} ${u.speed}</b>${t('trips.max')}</div>
    <div><b>${nf(x.gmax, 2)} G</b>${t('trips.gmax')}</div><div><b>${x.tmax ?? '--'} °C</b>${t('trips.tmax')}</div></div></button></li>`).join('')
    || `<li class="note">${t('trips.none')}</li>`;
  const rest = list.length - shown; $('tripMore').hidden = rest <= 0; if (rest > 0) $('tripMore').textContent = t('trips.more', { n: Math.min(rest, PAGE) });
  if (saved.length) keepStorage();
  examples = ex; $('tripEx').hidden = !ex;
  $('clearTrips').hidden = !saved.length; $('expCsv').parentElement.hidden = !saved.length; $('tripSum').hidden = !list.length;
  $('tripAll').textContent = t('trips.all', { v: sumTxt(periodStats(list, now, 'all')) });
  renderWeeks(list, now);
  $('tripMonth').textContent = t('trips.month', { v: sumTxt(periodStats(list, now, 'month')) });
}
// Une barre par semaine : toucher (ou clavier) = détail dessous. Seules la semaine choisie et la plus grosse portent leur valeur.
let weekSel = null; // semaine choisie, gardée quand la liste change
function renderWeeks(list, now) {
  const ws = weeks(list, now), top = Math.max(...ws.map((w) => w.km)), best = ws.map((w) => w.km).lastIndexOf(top), box = $('weeks');
  const name = (w) => t('weeks.of', { d: new Date(w.from).toLocaleDateString(lang, { day: 'numeric', month: 'short' }) });
  const txt = (w) => `${name(w)} : ${sumTxt(w)}`;
  const kept = ws.findIndex((w) => w.from === weekSel), focus = box.contains(document.activeElement);
  box.setAttribute('aria-label', t('weeks.title'));
  const pick = (i) => {
    weekSel = ws[i].from;
    [...box.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    $('weekTxt').textContent = txt(ws[i]);
  };
  box.replaceChildren(...ws.map((w, i) => {
    const b = document.createElement('button'), v = document.createElement('small'), bar = document.createElement('i'), d = document.createElement('small');
    b.type = 'button'; b.className = 'wk' + (top > 0 && i === best ? ' most' : '');
    const name = document.createElement('span'); name.className = 'sr'; name.textContent = txt(w); // lu à la place des petits chiffres
    v.textContent = nf(dst(w.km)); bar.style.setProperty('--h', top ? w.km / top : 0); d.className = 'd'; d.textContent = i % 4 === 3 ? new Date(w.from).toLocaleDateString(lang, { day: 'numeric', month: 'numeric' }) : '';
    const col = document.createElement('span'); col.append(v, bar); col.setAttribute('aria-hidden', 'true'); d.setAttribute('aria-hidden', 'true'); b.append(name, col, d); b.onclick = () => pick(i); return b;
  }));
  pick(kept < 0 ? ws.length - 1 : kept); if (focus) box.children[kept < 0 ? ws.length - 1 : kept].focus();
}
$('tripMore').onclick = async () => { const from = shown; shown += PAGE; await renderTrips(); $('tripList').querySelectorAll('.tripbtn')[from]?.focus(); };
$('tripList').addEventListener('click', (e) => { const b = e.target.closest('[data-start]'); if (b) openTrip(+b.dataset.start, renderTrips, examples?.find((x) => x.trip.start === +b.dataset.start)); });

$('expCsv').onclick = async () => download('trajets-ix4.csv', tripsCSV(await allTrips(), { lang, head: t('csv.trips'), kwh: prefs.kwh }), 'text/csv');
$('expJson').onclick = async () => download('trajets-ix4.json', JSON.stringify(await allTrips(), null, 2), 'application/json');
$('save').onclick = saveTrip;
confirm2($('reset'), () => { resetTrip(true); toast(t('trip.reset')); });
confirm2($('clearTrips'), async () => { await clearTrips(); shown = PAGE; renderTrips(); toast(t('trips.cleared')); });
confirm2($('resetRec'), () => { records.vmax = 0; records.gps = 0; records.chrono = {}; st.chronoLast = null; st.chronoZero = false; ls.put('records', records); ls.put('chronoLast', null); cache.clear(); toast(t('rec.done')); });
