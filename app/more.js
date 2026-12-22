// Onglet Plus : préférences, profils d'affichage (style), sauvegarde, santé de la batterie.
import { $, ls, reduceMotion, download } from './util.js';
import { APP_VERSION, S, st, prefs, capacity, savePrefs, U, nf, spd, hooks } from './state.js';
import { cache, toast, confirm2, say, speak } from './ui.js';
import { t, lang, setLang } from './i18n.js';
import { UNITS, TIRE_PROFILES, REMIND_DAYS, hexRgb, rgbHex, lum, contrast, readable, localDay } from './calc.js';
import { ctl } from './link.js';
import { renderWake } from './sensors.js';
import { renderCare } from './care.js';
import { forgetPlaces, place } from './park.js';
import { isNight } from './geo.js';
import { drawGauge, startSweep } from './dash.js';
import { allTrips, addTrip, getSamples, putSamples } from './store.js';
import { cellV, median, trend, CAP_NEW } from './battery.js';
import { battR, trackTxt } from './telemetry.js';
import { rangeNow } from './range.js';
import { makeBackup, parseBackup, backupDue, unsaved, BAK_LATER_DAYS } from './backup.js';

/* ---------------- préférences ---------------- */
export function buildPrefs() {
  $('langSel').value = lang; $('unitSel').value = U(); showKwh(); $('battSel').value = String(prefs.battLow);
  $('overSel').innerHTML = `<option value="0">${t('pref.off')}</option>` + [25, 30, 35, 40, 45].map((v) => `<option value="${v}">${nf(spd(v))} ${UNITS[U()].speed}</option>`).join('');
  $('overSel').value = String(prefs.over); $('soundSel').value = prefs.sound;
  $('saySel').innerHTML = [0, 1, 2, 5, 10].map((v) => `<option value="${v}">${v ? t('pref.sayEvery', { d: v, u: UNITS[U()].dist }) : t('pref.sayOff')}</option>`).join(''); $('saySel').value = String(prefs.sayEvery);
  renderCare(); renderWake(); buildStyle(); renderBackup();
}
$('langSel').onchange = async (e) => { prefs.lang = e.target.value; savePrefs(); await setLang(prefs.lang); hooks.afterLang(); };
$('unitSel').onchange = (e) => { prefs.units = e.target.value; savePrefs(); drawGauge(); buildPrefs(); hooks.redoCareBanners(); };
$('gpsChk').checked = prefs.gpsTrace !== false;
$('gpsChk').onchange = (e) => { prefs.gpsTrace = e.target.checked; savePrefs(); if (!prefs.gpsTrace) forgetPlaces(); };
$('battSel').onchange = (e) => { prefs.battLow = +e.target.value; savePrefs(); };
$('overSel').onchange = (e) => { prefs.over = +e.target.value; savePrefs(); };
$('saySel').onchange = (e) => { prefs.sayEvery = +e.target.value; savePrefs(); if (prefs.sayEvery) { const x = trackTxt(prefs.sayEvery, rangeNow().r); speak(x); toast(x); } }; // exemple tout de suite : l'iPhone n'autorise la voix qu'après un geste
const showKwh = () => { $('kwhIn').value = prefs.kwh.toLocaleString(lang, { maximumFractionDigits: 4 }); };
$('kwhIn').onchange = (e) => { const v = Number(e.target.value.trim().replace(',', '.') || NaN); if (v >= 0 && v <= 5) { prefs.kwh = v; savePrefs(); } showKwh(); };
$('soundSel').onchange = (e) => { prefs.sound = e.target.value; savePrefs(); say(t('say.test')); };

/* ---------------- profils de conducteur (onglet Plus → Style) ---------------- */
// Un profil = un type de conducteur : quelles tuiles, dans quel ordre, quelle disposition, quelles couleurs.
// Sources (README) : écrans prêts à choisir des tableaux de bord moto, règle des 2 s de coup d'œil, boutons ≥ 22 mm,
// ambre peu lumineux la nuit, noir sur blanc au soleil, pouce droit pris par l'accélérateur.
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
const STYLE0 = { profile: 'ecran', accent: null, anim: true, size: 'm', side: 'left', hide: [], nightAuto: false };
let sty = { ...STYLE0, ...ls.get('style', {}) };
if (!PROFILES_UI[sty.profile]) sty.profile = 'ecran'; // anciens réglages (ambiances 1.4)
let dark = false; // couleurs de nuit posées par l'heure (la disposition choisie reste)
export function applyStyle(colorsOnly = false) {
  const key = ctl.bridage() ? 'daily' : sty.profile, P = PROFILES_UI[key], r = document.documentElement.style, body = document.body;
  dark = sty.nightAuto && isNight(place(), new Date());
  const { pal, g } = dark ? PROFILES_UI.night : P;
  Object.assign(body.dataset, { profile: key, arr: P.arr, pal, size: sty.size, side: sty.side });
  r.setProperty('--cols', P.cols);
  const acc = sty.accent || ACCENT[pal];
  ['--neon', '--neon-d', '--on-neon', '--c-mid', '--c-hi'].forEach((v) => r.removeProperty(v));
  const css = getComputedStyle(body), col = (v) => hexRgb(css.getPropertyValue(v).trim() || '#000000');
  if (acc && pal !== 'night' && pal !== 'sun') { // couleur choisie rendue lisible sur le thème (clair ou sombre)
    const bg = col('--panel3'), c = readable(hexRgb(acc), bg), hex = rgbHex(c); // --panel3 : le fond le plus proche du texte (boutons, cases cochées)
    r.setProperty('--neon', hex); r.setProperty('--neon-d', hex + (lum(bg) > 0.4 ? '1f' : '33'));
    r.setProperty('--on-neon', contrast(c, [0, 0, 0]) > contrast(c, [255, 255, 255]) ? '#000' : '#fff');
  }
  document.querySelectorAll('#grad stop').forEach((s, i) => s.setAttribute('stop-color', g[i]));
  const page = col('--bg'); // chiffre de vitesse aux couleurs de l'anneau, assez foncé / clair pour rester lisible
  r.setProperty('--c-mid', rgbHex(readable(hexRgb(g[1]), page, 3))); r.setProperty('--c-hi', rgbHex(readable(hexRgb(g[2]), page, 3)));
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = rgbHex(page); }); // barre du téléphone : même fond
  r.background = rgbHex(page); r.colorScheme = pal === 'night' ? 'dark' : pal === 'sun' ? 'light' : ''; // rebond du défilement et menus : pas de blanc la nuit
  $('sideSel').closest('.field').hidden = P.arr !== 'sport'; // ne sert qu'au profil Sport
  $('accentIn').closest('.field').hidden = pal === 'night' || pal === 'sun'; // palettes fixes : la couleur n'y change rien
  document.querySelectorAll('[data-tile]').forEach((el) => {
    const i = P.tiles.indexOf(el.dataset.tile);
    el.hidden = i < 0 || sty.hide.includes(el.dataset.tile); el.style.order = i;
  });
  // 2 colonnes : une tuile seule en fin de grille prend toute la largeur (pas de trou)
  const WIDE = key === 'tech' ? ['range', 'chrono'] : ['range', 'chrono', 'g'];
  const singles = [...document.querySelectorAll('[data-tile]')].filter((el) => !el.hidden && !WIDE.includes(el.dataset.tile)).sort((a, b) => a.style.order - b.style.order);
  singles.forEach((el, i) => el.classList.toggle('fill', P.cols === 2 && P.arr !== 'sport' && singles.length % 2 === 1 && i === singles.length - 1));
  if (!colorsOnly) document.querySelector('details.more').open = !!P.more; // couleurs seules (heure, thème du téléphone) : un détail ouvert le reste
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
  $('nightChk').checked = sty.nightAuto; $('animChk').checked = sty.anim; $('sizeSel').value = sty.size; $('sideSel').value = sty.side;
  $('tileChk').innerHTML = P.tiles.map((k) => `<label><input type="checkbox" data-k="${k}" ${sty.hide.includes(k) ? '' : 'checked'}>${t('sty.t.' + k)}</label>`).join('');
  $('tileChk').querySelectorAll('input').forEach((c) => c.onchange = () => {
    sty.hide = [...$('tileChk').querySelectorAll('input:not(:checked)')].map((x) => x.dataset.k); saveStyle();
  });
}
$('accentIn').oninput = (e) => { sty.accent = e.target.value; ls.put('style', sty); applyStyle(); };
$('nightChk').onchange = (e) => { sty.nightAuto = e.target.checked; saveStyle(); };
const dusk = () => { if (!document.hidden && (sty.nightAuto && isNight(place(), new Date())) !== dark) applyStyle(true); };
setInterval(dusk, 30e3); document.addEventListener('visibilitychange', dusk);
$('animChk').onchange = (e) => { sty.anim = e.target.checked; saveStyle(); if (sty.anim && !reduceMotion) startSweep(300); }; // aperçu tout de suite
$('sizeSel').onchange = (e) => { sty.size = e.target.value; saveStyle(); };
$('sideSel').onchange = (e) => { sty.side = e.target.value; saveStyle(); };
confirm2($('styleReset'), () => { sty = { ...STYLE0 }; saveStyle(); toast(t('sty.done')); });
applyStyle();

/* ---------------- sauvegarde / restauration ---------------- */
const BAK_KEYS = ['prefs', 'style', 'custom', 'gcal', 'tires', 'care', 'records', 'chronoLast', 'cons', 'capa', 'gpsCheck', 'battR']; // jamais les réglages de la trottinette
async function saveBackup() {
  const data = Object.fromEntries(BAK_KEYS.map((k) => [k, ls.get(k, null)]).filter(([, v]) => v != null)), samples = {};
  let trips; try { trips = await allTrips(true); } catch { return toast(t('bak.err.read')); } // jamais un fichier sans trajets présenté comme une sauvegarde
  for (const x of trips) { const s = await getSamples(x.start); if (s.length) samples[x.start] = s; }
  download(`ix4-sauvegarde-${localDay(Date.now())}.json`, makeBackup({ version: APP_VERSION, data, trips, samples }), 'application/json');
  ls.put('bak', { at: Date.now(), ids: trips.map((x) => x.start) }); toast(t('bak.made')); renderBackup();
}
$('bakSave').onclick = $('bakNow').onclick = saveBackup;
$('bakLater').onclick = () => { ls.put('bak', { ...ls.get('bak', {}), later: Date.now() + BAK_LATER_DAYS * 86400e3 }); renderBackup(); };
/** État dans Plus → Sauvegarde, et rappel dans Trajets (jamais sur le tableau de bord : rien à lire en roulant). */
async function renderBackup() {
  const trips = await allTrips(), bak = ls.get('bak', null), n = unsaved(trips, bak), due = backupDue(trips, bak, Date.now());
  const kept = await navigator.storage?.persisted?.().catch(() => null);
  $('bakState').textContent = [bak?.at ? t('bak.last', { d: new Date(bak.at).toLocaleDateString(lang) }) : t('bak.never'),
    n ? t(n === 1 ? 'bak.todo1' : 'bak.todo', { n }) : '', kept == null ? '' : t(kept ? 'bak.kept' : 'bak.notKept')].filter(Boolean).join(' ');
  $('bakDue').hidden = !due; $('bakDueTxt').textContent = due ? t('bak.due', { n: due }) : '';
}
hooks.renderBackup = renderBackup;
$('bakLoad').onclick = () => { $('bakFile').value = ''; $('bakFile').click(); };
$('bakFile').onchange = async (e) => {
  const f = e.target.files?.[0]; if (!f) return;
  try {
    if (f.size > 30e6) throw Object.assign(new Error(), { key: 'tooBig' });
    const r = parseBackup(await f.text(), { tireProfiles: Object.keys(TIRE_PROFILES), remindDays: REMIND_DAYS, styleProfiles: Object.keys(PROFILES_UI), tiles: [...document.querySelectorAll('[data-tile]')].map((el) => el.dataset.tile) });
    st.restoring = true;
    for (const [k, v] of Object.entries(r.data)) ls.put(k, k === 'prefs' || k === 'style' ? { ...ls.get(k, {}), ...v } : v);
    const have = new Set((await allTrips()).map((x) => x.start)); let n = 0;
    for (const x of r.trips) if (!have.has(x.start)) { if (r.samples[x.start]) await putSamples(x.start, r.samples[x.start]); await addTrip(x); n++; }
    const bak = ls.get('bak', {}); ls.put('bak', { ...bak, at: Math.max(bak.at ?? 0, r.at ?? 0) || undefined, ids: [...new Set([...bak.ids ?? [], ...r.trips.map((x) => x.start)])] }); // ces trajets sont dans le fichier
    toast(t('bak.done', { n })); setTimeout(() => location.reload(), 1500); // tout relire proprement
  } catch (err) { st.restoring = false; toast(t('bak.err.' + (err.key ?? 'notJson'))); }
};

/* ---------------- santé de la batterie (estimation) ---------------- */
export function renderBattHealth() {
  const hist = ls.get('battR', []), r = median(battR.today.length ? battR.today : hist.map((h) => h.r)), tr = trend(hist), cv = cellV(S.voltage);
  $('bhCell').textContent = cv == null ? '--' : `${nf(cv, 2)} V`;
  $('bhR').textContent = r == null ? '--' : `${nf(r * 1000)} mΩ`;
  const full = capacity.full();
  $('bhCap').textContent = full == null ? '--' : `${nf(Math.round(full / 10) * 10)} Wh`;
  $('bhCapTxt').textContent = full == null ? t('bh.capWait') : t('bh.capTxt', { p: nf((100 * full) / CAP_NEW), w: nf(CAP_NEW) });
  $('bhDays').textContent = t('bh.days', { n: hist.length });
  $('bhTrend').textContent = tr ? t('bh.trend', { p: (tr.pct > 0 ? '+' : '') + tr.pct, d: new Date(`${tr.since}T00:00`).toLocaleDateString(lang) }) : t('bh.wait', { n: Math.max(0, 10 - hist.length) });
}
setInterval(() => { if (!$('v-more').hidden) renderBattHealth(); }, 2000);

matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => applyStyle(true)); // thème du téléphone changé : couleurs recalculées
