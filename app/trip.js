// Trajet en cours (intégré depuis la vitesse), historique et exports.
import { $, ls, download } from './util.js';
import { S, st, records, cons, newTrip, linked, real, U, nf, spd, dst, hm } from './state.js';
import { cache, toast, confirm2 } from './ui.js';
import { t, lang } from './i18n.js';
import { UNITS } from './calc.js';
import { allTrips, addTrip, clearTrips } from './store.js';

let lastTick = performance.now(), lastSave = 0, lastSpeed = 0;
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
  const sp = S.speed ?? 0, trip = st.trip;
  if (dt < 2 && linked()) { // pas de saut si l'onglet dormait
    trip.dist += (sp * dt) / 3600;
    if (sp > 1) trip.moveSec += dt;
    if (S.power != null && !st.manualOn) cons.add(S.power, sp, dt);
  }
  trip.vmax = Math.max(trip.vmax, sp);
  if (real() && sp > records.vmax) { records.vmax = sp; st.recDirty = true; }
  st.dv = (sp - lastSpeed) / Math.max(dt, 0.05); lastSpeed = sp;
  if (now - lastSave > 5000 && real()) {
    lastSave = now; ls.put('trip', trip); ls.put('cons', cons.s);
    if (st.recDirty) { ls.put('records', records); st.recDirty = false; }
  }
}, 250);

async function saveTrip() {
  const trip = st.trip;
  if (!real()) return toast(t('trip.demo'));
  if (trip.dist < 0.01 && trip.moveSec < 5) return toast(t('trip.empty'));
  await addTrip({ ...trip, end: Date.now(), avg: trip.moveSec ? trip.dist / (trip.moveSec / 3600) : 0 });
  resetTrip(); toast(t('trip.saved'));
}
function resetTrip() { st.trip = newTrip(); if (real()) ls.put('trip', st.trip); }
export async function renderTrips() {
  const list = await allTrips(), u = UNITS[U()];
  $('tripList').innerHTML = list.map((x) => `<li class="card"><div class="k">${new Date(x.start).toLocaleString(lang)}</div>
    <div class="t"><div><b>${nf(dst(x.dist), 1)} ${u.dist}</b>${t('trips.dist')}</div><div><b>${hm(x.moveSec)}</b>${t('trips.moving')}</div>
    <div><b>${nf(spd(x.avg))} ${u.speed}</b>${t('trips.avg')}</div><div><b>${nf(spd(x.vmax))} ${u.speed}</b>${t('trips.max')}</div>
    <div><b>${nf(x.gmax, 2)} G</b>${t('trips.gmax')}</div><div><b>${x.tmax ?? '--'} °C</b>${t('trips.tmax')}</div></div></li>`).join('')
    || `<p class="note">${t('trips.none')}</p>`;
  $('clearTrips').hidden = !list.length; $('expCsv').parentElement.hidden = !list.length;
}
const COLS = ['start', 'end', 'dist', 'moveSec', 'avg', 'vmax', 'gmax', 'tmax', 'bmin', 'wmax'];
$('expCsv').onclick = async () => download('trajets-ix4.csv',
  [COLS.join(';'), ...(await allTrips()).map((x) => COLS.map((c) => (c === 'start' || c === 'end' ? new Date(x[c]).toISOString() : x[c] ?? '')).join(';'))].join('\n'), 'text/csv');
$('expJson').onclick = async () => download('trajets-ix4.json', JSON.stringify(await allTrips(), null, 2), 'application/json');
$('save').onclick = saveTrip;
confirm2($('reset'), () => { resetTrip(); toast(t('trip.reset')); });
confirm2($('clearTrips'), async () => { await clearTrips(); renderTrips(); toast(t('trips.cleared')); });
confirm2($('resetRec'), () => { records.vmax = 0; records.gps = 0; records.chrono = {}; st.chronoLast = null; st.chronoZero = false; ls.put('records', records); ls.put('chronoLast', null); cache.clear(); toast(t('rec.done')); });
