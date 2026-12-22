// Calculs purs (sans DOM, testés dans Node) : unités, versions, autonomie, pneus, chrono 0→45.
// Sources et démonstrations : README, section « Sources & calculs ».

/* ---------------- unités ---------------- */
const KM_PER_MI = 1.609344; // définition exacte du mile international
const PSI_PER_BAR = 14.5037738; // 1 bar = 100 000 Pa ; 1 psi = 6 894,757 Pa
export const UNITS = {
  metric: { speed: 'km/h', dist: 'km', press: 'bar', k: 1, pd: 1 },
  imperial: { speed: 'mph', dist: 'mi', press: 'psi', k: 1 / KM_PER_MI, pd: 0 },
};
export const toSpeed = (kmh, u) => kmh * UNITS[u].k;
export const toDist = (km, u) => km * UNITS[u].k;
export const toPress = (bar, u) => (u === 'imperial' ? bar * PSI_PER_BAR : bar);
export const fromPress = (v, u) => (u === 'imperial' ? v / PSI_PER_BAR : v);

/* ---------------- versions (SemVer) ---------------- */
export function cmpVer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  return 0;
}
/** 'force' (sous le minimum requis), 'notify' (majeure/mineure), 'silent' (correctif) ou null (à jour). */
export function updateKind(installed, { currentVersion, minRequiredVersion } = {}) {
  if (minRequiredVersion && cmpVer(installed, minRequiredVersion) < 0) return 'force';
  if (!currentVersion) return null;
  const c = cmpVer(installed, currentVersion);
  if (c === 0) return null;
  if (c > 0) return 'silent'; // version publiée plus ancienne (retour arrière) : on suit le site, sans bannière
  const [ma, mi] = installed.split('.'), [mb, mj] = currentVersion.split('.');
  return ma !== mb || mi !== mj ? 'notify' : 'silent';
}

/* ---------------- autonomie ---------------- */
// Batterie iX4 : 48 V × 15 Ah = 720 Wh nominal (13S, 54,6 V plein). On garde 90 % utilisables :
// le BMS coupe avant 0 % réel et la tension s'effondre sous charge en fin de décharge.
const BATT_WH = 48 * 15, USABLE = 0.9;
// Wh/km par défaut (avant d'avoir mesuré la conduite) : moteur arrière 800 W, pneus tout-terrain 10x2.75, pilote ~80 kg.
const DEFAULT_WHKM = [11, 14, 18, 21]; // MARCHE, ÉCO, RACE, SPORT
// Capacité restituée selon la température (cellules NMC 18650/21700, décharge ~0,5 C).
// Repères : ~100 % à 20-25 °C, ~85 % à 0 °C, ~70 % à -10 °C, ~50-55 % à -20 °C (voir README).
const TEMP_CURVE = [[-20, 0.55], [-10, 0.71], [0, 0.85], [10, 0.95], [20, 1], [35, 1], [45, 0.97]];
export function tempFactor(t) {
  if (t == null || Number.isNaN(t)) return 1;
  const c = TEMP_CURVE;
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (t <= c[i][0]) {
    const [t0, f0] = c[i - 1], [t1, f1] = c[i];
    return f0 + ((f1 - f0) * (t - t0)) / (t1 - t0);
  }
  return c.at(-1)[1];
}
// Températures moyennes mensuelles (France métropolitaine, normales ~1991-2020) : repli sans météo.
const MONTH_T = [5, 6, 9, 12, 15, 19, 21, 21, 17, 13, 8, 5];
const TROPIC_T = 26; // entre les tropiques : presque la même température toute l'année
export const seasonalTemp = (month, lat = 45) => (Math.abs(lat) < 23.5 ? TROPIC_T : MONTH_T[lat < 0 ? (month + 6) % 12 : month]);
// Sans météo, la latitude vient du fuseau horaire du téléphone : outre-mer tropical, sinon France métropolitaine.
const TROPIC_TZ = /^(America\/(Guadeloupe|Martinique|Cayenne|Marigot|St_Barthelemy|Port_of_Spain|Puerto_Rico)|Indian\/(Reunion|Mayotte)|Pacific\/(Noumea|Tahiti|Marquesas|Gambier|Wallis))$/;
export const guessLat = (tz) => (TROPIC_TZ.test(tz) ? 16 : 45);
export const season = (t) => (t < 5 ? 'winter' : t < 15 ? 'mid' : 'summer');
// Pneus sous-gonflés : la résistance au roulement monte. Repli prudent : +1,5 % de conso par 0,1 bar sous la cible, max +15 %.
function pressureFactor(bar, targetBar) {
  if (!bar || !targetBar || bar >= targetBar) return 1;
  return 1 / (1 + Math.min(0.15, ((targetBar - bar) / 0.1) * 0.015));
}

/**
 * Autonomie restante (km) = batterie % × énergie utilisable × f(température) × f(pression) / Wh/km.
 * Énergie utilisable : 90 % des 720 Wh annoncés, ou 95 % de la capacité mesurée (fullWh, battery.js) quand on la connaît.
 * Fourchette : ±7 % si la conso a été mesurée sur ≥ 3 km dans ce mode, ±12 % sinon (`rough` : conso déduite d'un autre mode).
 */
export function estimateRange({ soc, temp, whKm, measuredKm = 0, rough = false, mode = 1, bar, targetBar, fullWh }) {
  if (soc == null) return null;
  const wh = (soc / 100) * (fullWh ? fullWh * 0.95 : BATT_WH * USABLE) * tempFactor(temp) * pressureFactor(bar, targetBar);
  const known = measuredKm >= 3 && whKm > 3;
  const mid = wh / (known ? whKm : DEFAULT_WHKM[mode] ?? 16);
  const spread = known && !rough ? 0.07 : 0.12;
  return { lo: mid * (1 - spread), mid, hi: mid * (1 + spread), known };
}

/** Moyenne glissante de la conso : énergie et distance avec oubli exponentiel (~ les 10 derniers km), en tout et par mode (m). */
export function makeConsumption(saved) {
  const s = { wh: 0, km: 0, ...saved, m: { ...saved?.m } };
  const roll = (x, wh, km) => { const keep = Math.exp(-km / 10); return { wh: x.wh * keep + wh, km: x.km * keep + km }; };
  return {
    s,
    add(watts, kmh, dtSec, mode) {
      if (kmh < 3 || dtSec <= 0 || dtSec > 2) return; // à l'arrêt : rien à apprendre
      const km = (kmh * dtSec) / 3600, wh = (Math.max(0, watts) * dtSec) / 3600;
      Object.assign(s, roll(s, wh, km));
      if (DEFAULT_WHKM[mode]) s.m = { ...s.m, [mode]: roll(s.m[mode] ?? { wh: 0, km: 0 }, wh, km) };
    },
    whKm: () => (s.km > 0.05 ? s.wh / s.km : null),
    /** Conso à attendre dans un mode, pour estimateRange : mesurée dans ce mode, sinon déduite des autres (même pilote, mêmes routes). */
    forMode(mode) {
      const own = s.m[mode]; if (own?.km >= 3) return { whKm: own.wh / own.km, measuredKm: own.km };
      let km = 0, ref = 0, wh = 0;
      for (const [k, x] of Object.entries(s.m)) { km += x.km; wh += x.wh; ref += x.km * DEFAULT_WHKM[k]; }
      if (km >= 3 && DEFAULT_WHKM[mode]) return { whKm: (DEFAULT_WHKM[mode] * wh) / ref, measuredKm: km, rough: true };
      return { whKm: s.km > 0.05 ? s.wh / s.km : null, measuredKm: s.km }; // conso d'avant la 1.4, sans le mode
    },
  };
}

/* ---------------- pneus ---------------- */
// iX4 : pneus 10x2.75-6.5 tubeless tout-terrain. iScooter ne publie pas de valeur ; fourchettes retenues (README) :
export const TIRE_PROFILES = {
  std: { min: 40 / PSI_PER_BAR, max: 45 / PSI_PER_BAR }, // 40-45 psi = 2,8-3,1 bar : usage route/chemin, pilote < 90 kg
  heavy: { min: 45 / PSI_PER_BAR, max: 50 / PSI_PER_BAR }, // 45-50 psi = 3,1-3,4 bar : pilote ≥ 90 kg ou chargé (ne jamais dépasser le max du flanc)
  offroad: { min: 35 / PSI_PER_BAR, max: 40 / PSI_PER_BAR }, // 35-40 psi = 2,4-2,8 bar : terre, herbe, graviers (plus d'adhérence, plus de conso)
};
/** Loi des gaz parfaits à volume constant : P_abs ∝ T (K). Pressions relatives en bar. */
export const pressureAt = (bar, fromC, toC) => (bar + 1.01325) * ((toC + 273.15) / (fromC + 273.15)) - 1.01325;
export const REMIND_DAYS = [7, 14, 21, 30];
/** « 2,5 », « 2.5 bar » ou « 36 psi » → bar. Sans unité écrite : celle des réglages. NaN si ce n'est pas un nombre. */
export function parsePress(txt, u) {
  const m = /^(\d+(?:[.,]\d*)?)\s*(bar|psi)?$/i.exec(txt.trim());
  return m ? fromPress(Number(m[1].replace(',', '.')), m[2] ? (m[2].toLowerCase() === 'psi' ? 'imperial' : 'metric') : u) : NaN;
}
/** Pression tapée, en bar : 'bad' (impossible : faute de frappe ou mauvaise unité), 'low', 'high' ou 'ok' par rapport au conseil { min, max }. */
export const pressCheck = (bar, p) => (!(bar >= 0.5 && bar <= 6) ? 'bad' : bar < p.min - 0.05 ? 'low' : bar > p.max + 0.05 ? 'high' : 'ok');
/** Rappel dû ? Intervalle divisé par 2 (min 7 j) sous 5 °C : -20 °C d'écart = -0,27 bar à 3 bar. */
export function tireDue({ last = 0, days = 14, temp, now = Date.now() }) {
  const effDays = temp != null && temp < 5 ? Math.max(7, Math.round(days / 2)) : days;
  return { pressure: now - last >= effDays * 86400e3, effDays };
}
// Contrôles au kilomètre : repères prudents choisis pour cette appli (iScooter ne publie pas de calendrier). Pneu tout-terrain ≈ 2 000-3 000 km.
const CARE_KM = { bolts: 300, brakes: 500, tread: 500 };
/** care = { odo, items: { k: { odo, at } } }. Compteur total lu : un contrôle jamais fait part de là ; compteur plus petit (remplacé) : on repart de zéro. */
export function careOdo(care, km) {
  const items = {};
  for (const k of Object.keys(CARE_KM)) { const x = care.items?.[k]; items[k] = { ...x, odo: x?.odo == null || x.odo > km ? km : x.odo }; }
  return { odo: km, items };
}
/** Reste à rouler avant chaque contrôle (km, ≤ 0 : à faire ; null : compteur pas encore lu). */
export const careList = (care) => Object.entries(CARE_KM).map(([k, every]) => {
  const x = care.items?.[k];
  const left = care.odo == null || x?.odo == null ? null : every - (care.odo - x.odo);
  return { k, every, at: x?.at ?? null, left, due: left != null && left <= 0 };
});

/* ---------------- chrono 0 → cible (+ temps intermédiaires 0→25, 0→35, 0→45) ---------------- */
// Départ : vitesse > 1 km/h confirmée 200 ms. Instant de départ et d'arrivée interpolés linéairement entre deux trames
// (≈ 3 trames vitesse / s → erreur de chaque bout ≲ ±0,1 s ; avec la latence BLE variable, précision annoncée ±0,2 s).
// Essai raté (state 'fail', chrono affiché à 0) : plus de 30 s, vitesse qui retombe de 3 km/h, ou plus de progrès pendant 3 s
// (plafond atteint sous la cible, croisière). Les temps intermédiaires déjà passés restent valables.
const CHRONO_START_KMH = 1, CHRONO_CONFIRM_MS = 200;
export const CHRONO_SPLITS = [25, 35, 45], CHRONO_MAX_MS = 30000, CHRONO_STALL_MS = 3000, CHRONO_DROP_KMH = 3;
const CHRONO_GAP_MS = 800; // plus d'une trame perdue de suite (~330 ms entre deux d'habitude) : l'instant de passage ne se devine plus
const cross = (t0, v0, t1, v1, v) => (v1 === v0 ? t1 : t0 + ((v - v0) * (t1 - t0)) / (v1 - v0));
export function makeChrono() {
  const c = { state: 'idle', t0: 0, elapsed: 0, result: null, target: 45, prev: null, armedAt: 0, splits: {}, peak: 0, peakAt: 0 };
  // `t` = horodatage de réception de la trame (ms), `v` = km/h. États : idle → arming → run → done | fail.
  c.reset = () => Object.assign(c, { state: 'idle', elapsed: 0, result: null, prev: null, splits: {} });
  c.feed = (t, v, target = 45) => {
    let p = c.prev; c.prev = [t, v];
    if (p && t - p[0] > CHRONO_GAP_MS) { p = null; if (c.state === 'arming' || c.state === 'run') { c.state = 'fail'; c.elapsed = 0; return c; } }
    if (c.state === 'done' || c.state === 'fail') { if (v < 0.5) c.state = 'idle'; return c; } // nouvel essai : repasser à l'arrêt
    if (c.state === 'idle') {
      if (v <= CHRONO_START_KMH || !p || p[1] > CHRONO_START_KMH) return c; // à l'arrêt, ou départ lancé
      Object.assign(c, { state: 'arming', target, armedAt: t, t0: cross(p[0], p[1], t, v, CHRONO_START_KMH), splits: {}, result: null, peak: v, peakAt: t });
    }
    if (v <= CHRONO_START_KMH) { c.state = 'idle'; c.elapsed = 0; return c; } // retour à l'arrêt : essai annulé
    if (c.state === 'arming' && t - c.armedAt >= CHRONO_CONFIRM_MS) c.state = 'run';
    for (const s of [...CHRONO_SPLITS.filter((x) => x < c.target), c.target]) {
      if (c.splits[s] == null && v >= s) c.splits[s] = (cross(p[0], p[1], t, v, s) - c.t0) / 1000;
    }
    c.elapsed = t - c.t0;
    if (v >= c.target) { c.result = c.splits[c.target]; c.elapsed = c.result * 1000; c.state = 'done'; return c; }
    if (v >= c.peak + 0.5) { c.peak = v; c.peakAt = t; }
    if (c.elapsed > CHRONO_MAX_MS || t - c.peakAt > CHRONO_STALL_MS || v < c.peak - CHRONO_DROP_KMH) { c.state = 'fail'; c.elapsed = 0; }
    return c;
  };
  return c;
}

/* ---------------- double appui à fond sur l'accélérateur → Boost ---------------- */
// La télémétrie ne donne pas la gâchette : on lit le COURANT (trame 21, ~3 / s). Gâchette lâchée = courant ≈ 0 ;
// à fond = gros appel de courant. Deux montées « < 3 A → ≥ seuil » en moins de 2,5 s = double appui.
// Seuil = max(8 A, 50 % du plus fort courant vu) pour ignorer les petites reprises de gaz.
const TAP_LOW_A = 3, TAP_MIN_HIGH_A = 8, TAP_WINDOW_MS = 2500;
export function makeDoubleTap() {
  let peak = 0, released = false, firstAt = -Infinity;
  return {
    feed(t, amps) {
      if (amps == null || Number.isNaN(amps)) return false;
      peak = Math.max(peak, amps);
      const high = Math.max(TAP_MIN_HIGH_A, peak * 0.5);
      if (amps < TAP_LOW_A) { released = true; return false; }
      if (!released || amps < high) return false;
      released = false;
      if (t - firstAt <= TAP_WINDOW_MS) { firstAt = -Infinity; return true; }
      firstAt = t; return false;
    },
    /** Trames pas fiables (réveil du téléphone) : il faudra lâcher, puis deux vrais appuis. Le plus fort courant vu reste. */
    reset() { released = false; firstAt = -Infinity; },
  };
}

/* ---------------- trajet : clôture automatique (aucun trajet perdu si on oublie « Terminer ») ---------------- */
export const TRIP_GAP_MS = 20 * 60e3; // 20 min sans rouler = trajet terminé
export const tripHasContent = (tr) => !!tr && (tr.dist >= 0.05 || tr.moveSec >= 30); // ≥ 50 m ou ≥ 30 s en mouvement
const lastMove = (tr) => tr.last ?? tr.start + (tr.moveSec || 0) * 1000; // anciens trajets (avant 1.3) : sans « last »
// Trajet à clore : plus de 20 min sans rouler, ou un autre jour (heure locale).
export function tripStale(tr, now) {
  if (!tr) return false;
  const last = lastMove(tr);
  return now - last > TRIP_GAP_MS || new Date(last).toDateString() !== new Date(now).toDateString();
}
// Fiche d'historique : fin = dernier moment en mouvement, moyenne sur le temps en mouvement.
export function finishTrip(tr, end = lastMove(tr)) {
  const x = { ...tr, end, avg: tr.moveSec ? tr.dist / (tr.moveSec / 3600) : 0 };
  delete x.ctr; return x; // repère du compteur : inutile une fois le trajet fini
}

/** Jours de calendrier entre deux instants : 0 = aujourd'hui, 1 = hier (même à 5 min d'écart, autour de minuit). */
export const dayAgo = (ms, now) => Math.max(0, Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(ms).setHours(12, 0, 0, 0)) / 864e5));

// Jour « AAAA-MM-JJ » à l'heure du téléphone (toISOString donne le jour UTC : déjà demain le soir en Guadeloupe).
export function localDay(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Couleurs lisibles : rapport de contraste WCAG, et couleur assombrie (fond clair) ou éclaircie (fond sombre)
// jusqu'au rapport voulu. Sert à la couleur principale choisie par l'utilisateur (blanc sur fond blanc → gris lisible).
export const hexRgb = (h) => { if (h.length === 4) h = '#' + [...h.slice(1)].map((x) => x + x).join(''); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }; // #000 ou #000000
export const rgbHex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
export const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export function readable(rgb, bg, min = 4.5) {
  const to = lum(bg) > 0.4 ? 0 : 255;
  for (let k = 0; k <= 20; k++) { const c = rgb.map((v) => Math.round(v + ((to - v) * k) / 20)); if (contrast(c, bg) >= min) return c; }
  return to ? [255, 255, 255] : [0, 0, 0];
}
