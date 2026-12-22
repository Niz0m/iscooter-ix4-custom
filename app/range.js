// Autonomie en direct (calc.js estimateRange + README), distance de retour, et aide « Autonomie ».
import { $, ls } from './util.js';
import { S, st, prefs, savePrefs, cons, capacity, ble, U, nf, dst, modeName, hooks } from './state.js';
import { helpExtra, toast } from './ui.js';
import { t } from './i18n.js';
import { estimateRange, TIRE_PROFILES, UNITS } from './calc.js';
import { currentTemp, refreshWeather } from './sensors.js';
import { homePoint, pinHome } from './park.js';
import { backKm, tooFar } from './geo.js';

const rangeIn = (mode, soc, T) => estimateRange({ ...cons.forMode(mode), soc, temp: T.t, mode, bar: ls.get('tires', {}).bar, targetBar: TIRE_PROFILES[prefs.tireProf].min, fullWh: capacity.full() });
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
      <p>${t('range.detail', { e: capacity.full() ? t('range.capOwn', { w: nf(Math.round(capacity.full() / 10) * 10) }) : t('range.capNew'), t: nf(T.t), wh: w && cons.s.km >= 3 ? nf(w, 1) : '—', km: nf(dst(cons.s.km), 1) })}</p>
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
