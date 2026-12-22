// Entretien : pression des pneus (rappel par jours) et contrôles tous les X km (visserie, freins, usure des pneus).
import { $, ls, haptic } from './util.js';
import { S, prefs, savePrefs, stale, U, nf, dst, pressTxt, hooks } from './state.js';
import { toast, banner, closeBanner } from './ui.js';
import { t, lang } from './i18n.js';
import { UNITS, toPress, TIRE_PROFILES, REMIND_DAYS, tireDue, pressCheck, parsePress, careOdo, careList } from './calc.js';
import { currentTemp } from './sensors.js';

if (!ls.get('care', null)) { // passage à la 1.4 : le repère d'usure quitte la fiche des pneus ; « last » sans pression = jamais vérifiée, juste la date du 1er rappel
  const { odoAt, last, bar } = ls.get('tires', {});
  ls.put('care', { items: { tread: { odo: odoAt ?? null } } });
  if (last) ls.put('tires', bar == null ? { from: last } : { last, bar });
}
const pDigits = () => (U() === 'imperial' ? 0 : 1);
export function renderCare() {
  const p = TIRE_PROFILES[prefs.tireProf], tr = ls.get('tires', {});
  $('tireProf').value = prefs.tireProf;
  $('tireDays').innerHTML = REMIND_DAYS.map((d) => `<option value="${d}">${t('tire.days', { d })}</option>`).join('');
  $('tireDays').value = String(prefs.tireDays);
  $('tireTarget').textContent = t('tire.target', { p: pressTxt(p) });
  $('tireIn').placeholder = nf(toPress(p.min, U()), pDigits());
  $('tireLast').textContent = tr.last ? t('tire.lastTxt', { d: new Date(tr.last).toLocaleDateString(lang), p: tr.bar ? `${nf(toPress(tr.bar, U()), pDigits())} ${UNITS[U()].press}` : t('tire.noValue') }) : t('tire.never');
  const u = UNITS[U()].dist;
  $('careList').replaceChildren(...careList(ls.get('care', {})).map((x) => {
    const row = document.createElement('div'); row.className = 'field care' + (x.due ? ' due' : '');
    const txt = document.createElement('div'), b = document.createElement('b'), small = document.createElement('small'), ok = document.createElement('button');
    b.textContent = t('care.' + x.k); small.textContent = [t('care.x.' + x.k), x.left == null ? t('care.wait') : x.due ? t('care.now') : t('care.left', { d: nf(dst(x.left)), u }),
      x.at ? t('care.last', { d: new Date(x.at).toLocaleDateString(lang) }) : ''].filter(Boolean).join(' ');
    ok.type = 'button'; ok.dataset.k = x.k; ok.className = 'btn'; ok.textContent = t('care.ok'); ok.setAttribute('aria-label', `${t('care.ok')} : ${t('care.' + x.k)}`); ok.onclick = () => careDone(x.k);
    txt.append(b, small); row.append(txt, ok); return row;
  }));
}
function careDone(k) {
  const c = ls.get('care', {});
  ls.put('care', { ...c, items: { ...c.items, [k]: { at: Date.now(), odo: c.odo ?? null } } });
  closeBanner('care'); careBanners(); // la liste a changé
  renderCare(); document.querySelector(`#careList [data-k="${k}"]`).focus(); toast(t('care.done')); haptic(20);
}
/** Compteur total reçu (telemetry.js), vraie trottinette seulement. */
let lastOdo = null, seen = 0;
export function noteOdo(km) {
  if (km !== lastOdo) { lastOdo = km; seen = 0; }
  if (++seen !== 5) return; // 5 trames d'accord : une seule trame abîmée remettrait tout à zéro
  ls.put('care', careOdo(ls.get('care', {}), km));
  if (!$('v-more').hidden) renderCare();
}

function tireChecked(input) {
  const s = input.value.trim(), bar = s ? parsePress(s, U()) : undefined; // pas de valeur tapée : on n'en invente pas
  const p = TIRE_PROFILES[prefs.tireProf], is = s ? pressCheck(bar, p) : 'ok';
  if (is === 'bad') { toast(t('tire.bad', { p: pressTxt(p) })); return input.focus(); } // faute de frappe : elle fausserait l'autonomie
  ls.put('tires', { last: Date.now(), bar }); closeBanner('tire'); renderCare(); careBanners(); $('tireIn').value = ''; toast(t(is === 'ok' ? 'tire.thanks' : `tire.${is}`, { p: pressTxt(p) })); haptic(20);
}
$('tireOk').onclick = () => tireChecked($('tireIn'));
$('tireProf').onchange = (e) => { prefs.tireProf = e.target.value; savePrefs(); renderCare(); };
$('tireDays').onchange = (e) => { prefs.tireDays = +e.target.value; savePrefs(); renderCare(); };

/* ---------------- rappels : à l'arrêt seulement ; « Plus tard » = demain ---------------- */
const later = (k) => ls.put('later', { ...ls.get('later', {}), [k]: Date.now() + 20 * 3600e3 });
const quiet = (k) => banner.has(k) || Date.now() < (ls.get('later', {})[k] ?? 0);
const LATER = () => `<button class="btn ghost" type="button" data-later>${t('btn.later')}</button>`;
/** Langue ou unités changées : le rappel affiché est réécrit, même en roulant (« bar » lu comme « psi » donnerait une valeur impossible). */
export function redoCareBanners(sameUnits = false) {
  const typed = sameUnits ? $('tireBIn')?.value : '';
  if (!['tire', 'care'].filter((k) => banner.has(k) && (closeBanner(k), true)).length) return;
  careBanners(true); if (typed && $('tireBIn')) $('tireBIn').value = typed;
}
export function careBanners(force = false) {
  if (!force && ((S.speed ?? 0) > 3 || stale())) return;
  // Premier lancement : le premier rappel vient le lendemain (pas de bannière avant même d'avoir vu l'appli).
  if (!ls.get('tires', null)) ls.put('tires', { from: Date.now() - (prefs.tireDays - 1) * 86400e3 });
  const p = TIRE_PROFILES[prefs.tireProf];
  const tr = ls.get('tires', {});
  if (!banner.has('care') && tireDue({ last: tr.last ?? tr.from ?? 0, days: prefs.tireDays, temp: currentTemp().t }).pressure && !quiet('tire')) {
    banner('tire', `<p><b>${t('tire.bannerT')}</b> ${t('tire.bannerX', { p: pressTxt(p) })}</p>
      <div class="field"><label for="tireBIn">${t('tire.measured')} (${UNITS[U()].press})</label><input id="tireBIn" type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="${nf(toPress(p.min, U()), pDigits())}"></div>
      <div class="actions"><button class="btn primary" type="button" data-ok>${t('tire.ok')}</button>${LATER()}</div>`,
    (el) => { el.querySelector('[data-ok]').onclick = () => tireChecked(el.querySelector('input')); el.querySelector('[data-later]').addEventListener('click', () => { later('tire'); careBanners(); }); }, 'warn');
  }
  const due = careList(ls.get('care', {})).filter((x) => x.due);
  if (due.length && !quiet('care') && !banner.has('tire')) { // un seul rappel à la fois : deux cachent le compteur sur un petit écran
    banner('care', `<p><b>${t('care.bannerT')}</b> ${due.map((x) => t('care.' + x.k)).join(', ')}.</p><div class="actions"><button class="btn primary" type="button" data-ok>${t('care.see')}</button>${LATER()}</div>`,
      (el) => {
        el.querySelector('[data-ok]').onclick = () => { later('care'); closeBanner('care'); seeCare(); };
        el.querySelector('[data-later]').addEventListener('click', () => later('care'));
      }, 'warn');
  }
}
function seeCare() { // l'onglet change après le clic (hashchange) et remonte en haut : on défile ensuite
  const show = () => requestAnimationFrame(() => $('careCard').scrollIntoView({ block: 'start' }));
  if (!$('v-more').hidden) return show();
  addEventListener('hashchange', show, { once: true }); hooks.go('more');
}
setInterval(() => { if ((S.speed ?? 0) > 5) { closeBanner('tire'); closeBanner('care'); } }, 1000); // on part : l'écran est au compteur, le rappel reviendra à l'arrêt
