// Capteurs du téléphone : GPS, météo (Open-Meteo), G-mètre, écran toujours allumé.
import { $, ls, sleep, isIOS, haptic } from './util.js';
import { prefs, savePrefs, S, st, records, linked, reconnecting, real, nf, spd } from './state.js';
import { cache, set, toast, help } from './ui.js';
import { t } from './i18n.js';
import { seasonalTemp, guessLat } from './calc.js';
import { markSpot } from './park.js';
import { makeGpsCheck } from './geo.js';
import { averageStill, level, makeGMeter } from './gmeter.js';

/* ---------------- GPS ---------------- */
let gpsWatch = null;
export const gpsCheck = makeGpsCheck(ls.get('gpsCheck', {})); // compteur contre GPS, gardé avec le trajet (trip.js persist)
export function startGps() {
  if (gpsWatch != null || !navigator.geolocation) return;
  gpsWatch = navigator.geolocation.watchPosition((p) => {
    st.lastPos = p.coords; st.lastPosAt = Date.now(); markSpot(p.coords);
    const g = p.coords.speed != null && p.coords.accuracy < 25 ? p.coords.speed * 3.6 : null;
    set('gps', g == null ? '--' : nf(spd(g)));
    if (g != null && real() && !st.stalled && p.coords.accuracy < 12) gpsCheck.gps(performance.now(), g);
    // Record GPS : vraie trottinette connectée, bonne précision, cohérent avec le compteur (pas de saut GPS).
    if (g != null && real() && p.coords.accuracy < 15 && g > records.gps && g <= 80 && (S.speed ?? 0) > 5 && g <= (S.speed ?? 0) + 8) { records.gps = g; st.recDirty = true; }
    if (prefs.weather) refreshWeather();
  }, (e) => { if (e.code === 1) { navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; } }, { enableHighAccuracy: true, maximumAge: 1000 }); // refus : redemandé à la prochaine connexion
}

// Déconnexion voulue : la position n'est plus suivie (batterie du téléphone, vie privée).
export function stopGps() {
  if (gpsWatch != null) navigator.geolocation.clearWatch(gpsWatch);
  gpsWatch = null; set('gps', '--');
}

/* ---------------- météo (Open-Meteo, sans clé, CC BY 4.0) ---------------- */
export function currentTemp() {
  const w = ls.get('weather', null), now = Date.now();
  if (w && now - w.at < 48 * 3600e3) return { t: w.t, src: now - w.at < 3 * 3600e3 ? 'live' : 'cache', age: Math.round((now - w.at) / 3600e3) };
  return { t: seasonalTemp(new Date().getMonth(), w?.lat ?? guessLat(Intl.DateTimeFormat().resolvedOptions().timeZone)), src: 'season' };
}
let weatherBusy = false, weatherTry = 0; // dernier essai (réussi ou non)
export async function refreshWeather(force = false) {
  const w = ls.get('weather', null);
  if (weatherBusy || !navigator.onLine || (!force && ((w && Date.now() - w.at < 3600e3) || Date.now() - weatherTry < 600e3))) return;
  weatherBusy = true; weatherTry = Date.now(); // réseau mort : pas une requête par position GPS
  try {
    const c = st.lastPos ?? (await new Promise((ok, ko) => navigator.geolocation.getCurrentPosition((p) => ok(p.coords), ko, { maximumAge: 3600e3, timeout: 15000 })));
    // Position arrondie à ~1 km : assez pour la météo, rien de plus n'est envoyé.
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.latitude.toFixed(2)}&longitude=${c.longitude.toFixed(2)}&current=temperature_2m`);
    const tC = (await r.json())?.current?.temperature_2m;
    if (typeof tC === 'number') ls.put('weather', { t: tC, at: Date.now(), lat: Math.round(c.latitude) });
  } catch { /* hors ligne ou refus : on garde la dernière mesure, l'autonomie reste affichée */ }
  weatherBusy = false; cache.delete('rangeSrc');
}
if (prefs.weather) refreshWeather();
setInterval(() => prefs.weather && refreshWeather(), 15 * 60e3);

/* ---------------- écran toujours allumé (Wake Lock) ---------------- */
let wakeLock = null;
const wakeSupported = 'wakeLock' in navigator;
let wakeQ = Promise.resolve();
export const wakeSync = () => (wakeQ = wakeQ.then(doWakeSync)); // en file : deux appels rapprochés ne prennent pas deux verrous
async function doWakeSync() {
  const want = prefs.wake && (linked() || reconnecting()) && !document.hidden; // reste allumé pendant une reconnexion
  try {
    if (want && !wakeLock && wakeSupported) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; renderWake(); });
    } else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; } // refus (économie d'énergie, onglet caché) : on réessaiera au prochain retour
  renderWake();
}
export function renderWake() {
  $('wakeBtn').setAttribute('aria-pressed', String(!!prefs.wake && wakeSupported));
  $('wakeChk').checked = !!prefs.wake;
  set('wakeTxt', t(!wakeSupported ? 'wake.na' : prefs.wake ? (wakeLock ? 'wake.on' : 'btn.wake') : 'wake.off'));
  $('wakeNote').hidden = wakeSupported; $('wakeNote').textContent = t(isIOS ? 'wake.iosNote' : 'wake.naNote');
}
function setWake(on) { prefs.wake = on; savePrefs(); wakeSync(); }
$('wakeBtn').onclick = () => (wakeSupported ? setWake(!prefs.wake) : help('help.wake'));
$('wakeChk').onchange = (e) => setWake(e.target.checked);
document.addEventListener('visibilitychange', wakeSync);

/* ---------------- G-mètre ---------------- */
const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
const GM = makeGMeter(ls.get('gcal', null), screenAngle());
let gTrip = null, calib = null, listening = false, moving = false; // calib : mesures du calibrage à la main ; moving : le capteur donne bien des valeurs
const saveZero = () => ls.put('gcal', { g0: GM.f.g0, sign: GM.f.sign, a: screenAngle() });
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const v = [a.x, a.y, a.z]; moving = true;
  if (calib) { calib.push(v); return; }
  if (gTrip !== st.trip) { gTrip = st.trip; GM.drop(); } // autre trajet, démo : les pics d'avant ne sont pas à lui
  // Zéro automatique et G max : vraie trottinette seulement. En démo, le téléphone est dans la main.
  const live = real() && !st.stalled, r = GM.feed(v, performance.now(), { stopped: live && S.speed === 0, riding: linked() && S.speed > 3, dv: live ? st.dv : 0, angle: screenAngle() });
  if (r.save) saveZero();
  if (r.peak) st.trip.gmax = Math.max(st.trip.gmax, r.peak);
}
/** Avant de ranger un trajet : le dernier pic de G, gardé 3 à 6 s le temps d'être vérifié. */
export const flushG = () => { if (gTrip === st.trip) st.trip.gmax = Math.max(st.trip.gmax, GM.flush()); };
const listen = () => { if (!listening) { listening = true; addEventListener('devicemotion', onMotion); } };
async function sensorsOn() { // appelé pendant un geste ; seul l'iPhone attend vraiment une permission
  if (listening && moving) return true;
  if (typeof DeviceMotionEvent === 'undefined') return false;
  try { if (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== 'granted' && isIOS) return false; } catch { if (isIOS) return false; }
  listen(); return true;
}
async function calibrate() {
  const b = $('calib');
  if (!(await sensorsOn())) return help('help.gsensor');
  b.classList.add('busy'); toast(t('g.hold'));
  calib = []; await sleep(1200);
  const got = calib, g0 = averageStill(got); calib = null; b.classList.remove('busy');
  if (!got.length) return help('help.gsensor');
  if (!g0) return toast(t('g.moved'));
  GM.zero(g0, screenAngle()); saveZero(); toast(t('g.done')); haptic(30);
}
export function renderG() {
  const R = 30, c = GM.cur, d = $('gdot');
  const x = Math.max(-1, Math.min(1, c.lat)) * R, y = -Math.max(-1, Math.min(1, c.lon)) * R; // 1 G = bord du cercle
  d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  const lv = level(c.g); if (d.className !== lv) d.className = lv;
  set('gVal', nf(c.g, 1));
  set('gHint', GM.f ? t('g.lat', { v: nf(Math.abs(c.lat), 1) }) : t(isIOS && !moving ? 'g.uncal' : 'g.auto'));
}
$('calib').onclick = calibrate;
addEventListener('orientationchange', GM.turned);
screen.orientation?.addEventListener?.('change', GM.turned);
if (typeof DeviceMotionEvent !== 'undefined' && !isIOS) listen(); // Android : rien à demander
// iPhone : la permission capteurs exige un geste ; on la redemande au premier toucher si un support a déjà été calibré.
const askSensors = async () => { if (!isIOS || !ls.get('gcal', null) || (await sensorsOn())) removeEventListener('click', askSensors); };
addEventListener('click', askSensors); // iOS : « click », pas « pointerdown » ; réarmé tant que c'est refusé
