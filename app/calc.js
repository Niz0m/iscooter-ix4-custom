// Calculs purs (sans DOM, testés dans Node) : unités, versions, autonomie, pneus, chrono 0→45.
// Sources et démonstrations : README, section « Sources & calculs ».

/* ---------------- unités ---------------- */
export const KM_PER_MI = 1.609344; // définition exacte du mile international
export const PSI_PER_BAR = 14.5037738; // 1 bar = 100 000 Pa ; 1 psi = 6 894,757 Pa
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
export const BATT_WH = 48 * 15, USABLE = 0.9;
// Wh/km par défaut (avant d'avoir mesuré la conduite) : moteur arrière 800 W, pneus tout-terrain 10x2.75, pilote ~80 kg.
export const DEFAULT_WHKM = [11, 14, 18, 21]; // MARCHE, ÉCO, RACE, SPORT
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
export const seasonalTemp = (month, lat = 45) => MONTH_T[lat < 0 ? (month + 6) % 12 : month];
export const season = (t) => (t < 5 ? 'winter' : t < 15 ? 'mid' : 'summer');
// Pneus sous-gonflés : la résistance au roulement monte. Repli prudent : +1,5 % de conso par 0,1 bar sous la cible, max +15 %.
export function pressureFactor(bar, targetBar) {
  if (!bar || !targetBar || bar >= targetBar) return 1;
  return 1 / (1 + Math.min(0.15, ((targetBar - bar) / 0.1) * 0.015));
}

/**
 * Autonomie restante (km) = batterie % × 720 Wh × 90 % × f(température) × f(pression) / Wh/km.
 * Fourchette : ±7 % si la conso a été mesurée sur ≥ 3 km, ±12 % sinon (conso par défaut du mode).
 */
export function estimateRange({ soc, temp, whKm, measuredKm = 0, mode = 1, bar, targetBar }) {
  if (soc == null) return null;
  const wh = (soc / 100) * BATT_WH * USABLE * tempFactor(temp) * pressureFactor(bar, targetBar);
  const known = measuredKm >= 3 && whKm > 3;
  const mid = wh / (known ? whKm : DEFAULT_WHKM[mode] ?? 16);
  const spread = known ? 0.07 : 0.12;
  return { lo: mid * (1 - spread), mid, hi: mid * (1 + spread), known };
}

/** Moyenne glissante de la conso : énergie et distance avec oubli exponentiel (~ les 10 derniers km). */
export function makeConsumption(saved) {
  const s = { wh: 0, km: 0, ...saved };
  return {
    s,
    add(watts, kmh, dtSec) {
      if (kmh < 3 || dtSec <= 0 || dtSec > 2) return; // à l'arrêt : rien à apprendre
      const km = (kmh * dtSec) / 3600, keep = Math.exp(-km / 10);
      s.wh = s.wh * keep + (Math.max(0, watts) * dtSec) / 3600;
      s.km = s.km * keep + km;
    },
    whKm: () => (s.km > 0.05 ? s.wh / s.km : null),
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
export const TREAD_KM = 500; // contrôle visuel usure / coupures tous les 500 km (pneu tout-terrain ≈ 2 000-3 000 km)
/** Rappel dû ? Intervalle divisé par 2 (min 7 j) sous 5 °C : -20 °C d'écart = -0,27 bar à 3 bar. */
export function tireDue({ last = 0, days = 14, temp, odo, odoAt, now = Date.now() }) {
  const effDays = temp != null && temp < 5 ? Math.max(7, Math.round(days / 2)) : days;
  const pressure = now - last >= effDays * 86400e3;
  const tread = odo != null && odoAt != null && odo - odoAt >= TREAD_KM;
  return { pressure, tread, effDays };
}

/* ---------------- chrono 0 → cible ---------------- */
// Départ : vitesse > 1 km/h confirmée 200 ms. Instant de départ et d'arrivée interpolés linéairement entre deux trames
// (≈ 3 trames vitesse / s → erreur de chaque bout ≲ ±0,1 s ; avec la latence BLE variable, précision annoncée ±0,2 s).
export const CHRONO_START_KMH = 1, CHRONO_CONFIRM_MS = 200;
const cross = (t0, v0, t1, v1, v) => (v1 === v0 ? t1 : t0 + ((v - v0) * (t1 - t0)) / (v1 - v0));
export function makeChrono() {
  const c = { state: 'idle', t0: 0, elapsed: 0, result: null, target: 45, prev: null, armedAt: 0 };
  // `t` = horodatage de réception de la trame (ms), `v` = km/h. États : idle → arming → run → done.
  c.feed = (t, v, target = 45) => {
    const p = c.prev; c.prev = [t, v];
    if (c.state === 'done') { if (v < 0.5) c.state = 'idle'; return c; } // nouvel essai : repasser à l'arrêt
    if (c.state === 'idle') {
      if (v <= CHRONO_START_KMH || !p || p[1] > CHRONO_START_KMH) return c; // à l'arrêt, ou départ lancé
      Object.assign(c, { state: 'arming', target, armedAt: t, t0: cross(p[0], p[1], t, v, CHRONO_START_KMH) });
    }
    if (v <= CHRONO_START_KMH) { c.state = 'idle'; c.elapsed = 0; return c; } // retour à l'arrêt : essai annulé
    if (c.state === 'arming' && t - c.armedAt >= CHRONO_CONFIRM_MS) c.state = 'run';
    c.elapsed = t - c.t0;
    if (v >= c.target) {
      c.result = (cross(p[0], p[1], t, v, c.target) - c.t0) / 1000;
      c.elapsed = c.result * 1000; c.state = 'done';
    } else if (c.elapsed > 60000) c.state = 'idle'; // plus d'une minute : pas un essai
    return c;
  };
  return c;
}
