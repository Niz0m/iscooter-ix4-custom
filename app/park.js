// « Où est ma trottinette » : dernière position du téléphone pendant qu'il était relié à la trottinette. Gardée sur le téléphone, jamais envoyée.
import { $, ls } from './util.js';
import { prefs, ble, linked, st } from './state.js';
import { cache, set, confirm2 } from './ui.js';
import { t, lang } from './i18n.js';
import { nextFix, routeUrl } from './geo.js';

const SHOW_MS = 60e3; // une petite coupure en roulant n'affiche rien
let spot = ls.get('spot', null); // { lat, lon, acc, at } + seen : dernière fois que la trottinette a répondu
if (!Number.isFinite(spot?.lat) || !Number.isFinite(spot?.lon) || !Number.isFinite(spot?.at) || prefs.gpsTrace === false) { spot = null; localStorage.removeItem('ix4.spot'); }
const near = () => ble() && !st.stalled;
const save = () => { try { if (spot) ls.put('spot', spot); } catch { /* téléphone plein : la position reste en mémoire */ } };

/** Position GPS reçue (sensors.js) : retenue seulement si la trottinette est là et répond. */
export function markSpot(c, now = Date.now()) {
  if (!near() || prefs.gpsTrace === false) return;
  const p = nextFix(spot, { lat: c.latitude, lon: c.longitude, acc: Math.round(c.accuracy), at: now });
  spot = p && { ...p, seen: now };
}
setInterval(() => { if (spot && near()) { spot.seen = Date.now(); save(); } }, 3000);
addEventListener('pagehide', save);
export function forgetSpot() { spot = null; localStorage.removeItem('ix4.spot'); renderSpot(); }
export function renderSpot(now = Date.now()) {
  const show = !!spot && !linked() && now - (spot.seen ?? spot.at) > SHOW_MS, el = $('spot');
  if (el.hidden === show) el.hidden = !show;
  if (!show || cache.get('spotAt') === spot.at + lang) return;
  cache.set('spotAt', spot.at + lang);
  const when = (ms) => new Date(ms).toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const late = spot.seen - spot.at > 5 * 60e3; // GPS coupé (téléphone en poche, tunnel, refus) alors qu'elle était encore reliée : elle a pu aller plus loin
  set('spotTxt', t('spot.txt', { d: when(spot.at), m: spot.acc }) + (late ? ' ' + t('spot.late', { d: when(spot.seen) }) : ''));
  $('spotGo').href = routeUrl(spot);
}
confirm2($('spotDel'), forgetSpot);
