// Autonomie en direct (calc.js estimateRange + README), distance de retour, et aide « Autonomie ».
import { $, ls } from './util.js';
import { S, st, prefs, savePrefs, cons, capacity, ble, U, nf, dst, modeName, hooks } from './state.js';
import { cache, set, helpExtra, toast } from './ui.js';
import { t, lang } from './i18n.js';
import { estimateRange, TIRE_PROFILES, UNITS, dayAgo, pressCheck } from './calc.js';
import { chargeH } from './battery.js';
import { currentTemp, refreshWeather } from './sensors.js';
import { homePoint, pinHome } from './park.js';
import { backKm, tooFar } from './geo.js';

const okBar = (bar, p) => (pressCheck(bar, p) === 'bad' ? undefined : bar); // vieille faute de frappe (avant la 1.4) : ignorée
const rangeIn = (mode, soc, T, tire = TIRE_PROFILES[prefs.tireProf]) => estimateRange({ ...cons.forMode(mode), soc, temp: T.t, mode, bar: okBar(ls.get('tires', {}).bar, tire), targetBar: tire.min, fullWh: capacity.full() });
let at = -Infinity, last = null, soc = null, far = false;
/** { r : fourchette (km) ou null, T : température, back : km pour rentrer ou null, far : retour à peine possible }. Recalculé 1 fois par seconde. */
export function rangeNow(now = performance.now()) {
  if (last && now - at < 1000 && soc === S.battery) return last;
  at = now; soc = S.battery;
  const T = currentTemp(), r = rangeIn(S.mode ?? 1, S.battery, T);
  const p = st.lastPos, fresh = ble() && p && p.accuracy <= 100 && Date.now() - st.lastPosAt < 120e3; // démo, ou GPS perdu : pas de retour affiché
  const back = fresh ? backKm(homePoint(), { lat: p.latitude, lon: p.longitude }) : null;
  if (back != null && r) far = tooFar(far, back, r.lo); // GPS perdu un moment : on ne redit pas la même alerte à son retour
  return (last = { r, T, back, far });
}
export const rangeTxt = (r) => `≈ ${r ? `${nf(dst(r.lo))}–${nf(dst(r.hi))}` : '--'} ${UNITS[U()].dist}`;

helpExtra['help.range'] = () => {
  const T = currentTemp(), w = cons.whKm(), h = homePoint(), soc = S.battery ?? 100;
  return {
    html: `<h3>${t('range.byMode', { b: nf(soc) })}</h3><ul class="kv">${[0, 1, 2, 3].map((m) => `<li><span>${modeName(m)}</span><b>${rangeTxt(rangeIn(m, soc, T))}</b></li>`).join('')}</ul>
      <p>${t('range.detail', { e: capacity.full() ? t('range.capOwn', { w: nf(Math.round(capacity.full() / 10) * 10) }) : t('range.capNew'), t: nf(T.t), wh: w && cons.s.km >= 3 ? nf(w / dst(1), 1) : '—', km: nf(dst(cons.s.km), 1), u: UNITS[U()].dist })}</p>
      <p>${t('back.help')} ${t(h?.pin ? 'back.pinned' : 'back.auto')}</p>
      <p><button class="btn" type="button" id="homeBtn">${t(h?.pin ? 'back.unpin' : 'back.pin')}</button></p>
      <p><button class="btn" type="button" id="weatherBtn">${t(prefs.weather ? 'range.wxNow' : 'range.wxOn')}</button></p>
      <p class="fine">${t('range.attr')} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p>`,
    wire: () => {
      $('homeBtn').addEventListener('click', () => { const pin = !h?.pin; toast(t(pinHome(pin) ? (pin ? 'back.done' : 'back.unpinned') : prefs.gpsTrace === false ? 'back.gpsOff' : 'back.noGps')); $('helpDlg').close(); });
      $('weatherBtn').addEventListener('click', async (e) => {
        prefs.weather = true; savePrefs(); e.target.classList.add('busy');
        await refreshWeather(true); e.target.classList.remove('busy'); $('helpDlg').close(); hooks.render();
        toast(ls.get('weather', null) ? t('range.wxOk', { t: nf(ls.get('weather').t) }) : t('range.wxFail'));
      });
    },
  };
};

/* ---------------- dernier relevé : batterie connue, trottinette déconnectée (accueil) ---------------- */
let dirty = false, seen = ls.get('seen', null); // { soc, mode, at }
if (!(seen?.soc >= 0 && seen.soc <= 100 && Number.isFinite(seen.at))) seen = null;
/** Batterie lue sur la vraie trottinette, sans effort du moteur (en pleine accélération, le % plonge). */
export function noteSoc() { if (S.battery != null && (!seen || (S.power ?? 0) < 100)) seen = { soc: S.battery, mode: S.mode, at: Date.now() }, dirty = true; }
export const saveSoc = () => { if (dirty) { ls.put('seen', seen); dirty = false; } };
addEventListener('pagehide', saveSoc); // déconnectée puis fermée aussitôt
const dayTxt = (at, now) => {
  const n = dayAgo(at, now), time = new Date(at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  return t('last.at', { d: n < 7 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-n, 'day') : t('last.on', { d: new Date(at).toLocaleDateString(lang, { day: 'numeric', month: 'long', ...(n > 300 && { year: 'numeric' }) }) }), h: time });
};
export function renderLast(now = Date.now()) {
  if (t('last.at') === 'last.at') return; // textes pas encore chargés
  const key = seen && `${seen.at}|${lang}|${U()}|${Math.floor(now / 60e3)}`;
  if (cache.get('last') === key) return;
  cache.set('last', key); $('last').hidden = !seen;
  if (!seen) return;
  set('lastSoc', `${nf(seen.soc)} %`); set('lastRange', rangeTxt(rangeIn(seen.mode ?? 1, seen.soc, currentTemp())));
  $('last').classList.toggle('low', seen.soc <= prefs.battLow);
  set('lastTxt', `${dayTxt(seen.at, now)}. ${seen.soc >= 97 ? t('last.full') : t('last.charge', { h: nf(chargeH(seen.soc), chargeH(seen.soc) % 1 ? 1 : 0) })}`);
}
