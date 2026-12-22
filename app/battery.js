// Santé de la batterie : ESTIMATION à partir de la télémétrie seule (aucune commande envoyée).
// Batterie 13S (13 éléments en série) : tension par élément = tension totale / 13.
// Résistance interne ≈ −ΔU / ΔI quand le courant change vite (accélération) : la tension chute d'autant plus
// que la batterie vieillit. On garde la médiane de nombreux essais, puis une valeur par jour pour suivre l'évolution.
export const CELLS = 13;
export const cellV = (v) => (v > 0 ? v / CELLS : null);

const MIN_DI = 5; // A : écart de courant minimal pour une mesure fiable
const MAX_DT = 1500; // ms : deux trames rapprochées (la charge n'a pas le temps de bouger)
const R_MIN = 0.02, R_MAX = 1; // Ω : en dehors, la mesure est fausse (trame abîmée, frein moteur…)

export function makeResistance(max = 200) {
  let prev = null;
  const vals = [];
  return {
    vals,
    // Renvoie la mesure retenue (Ω) ou null.
    feed(tMs, volt, amp) {
      if (!(volt > 0) || amp == null) { prev = null; return null; }
      const p = prev; prev = { t: tMs, v: volt, i: amp };
      if (!p || tMs - p.t > MAX_DT) return null;
      const di = amp - p.i, dv = volt - p.v;
      if (Math.abs(di) < MIN_DI || Math.sign(dv) === Math.sign(di)) return null; // la tension doit baisser quand le courant monte
      const r = -dv / di;
      if (r < R_MIN || r > R_MAX) return null;
      vals.push(r); if (vals.length > max) vals.shift();
      return r;
    },
    median() { return median(vals); },
  };
}

export function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Historique : une valeur par jour (médiane du jour, ≥ 10 mesures), 365 jours au plus.
// hist = [{ d: 'AAAA-MM-JJ', r: Ω, n }] ; renvoie un nouveau tableau.
export function addDay(hist, day, vals, min = 10) {
  if (vals.length < min || hist.some((h) => h.d === day && h.n > vals.length)) return hist; // appli relancée le même jour : la valeur la mieux mesurée reste
  const r = median(vals), rest = hist.filter((h) => h.d !== day);
  return [...rest, { d: day, r, n: vals.length }].sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-365);
}

// Évolution : moyenne des 5 premières journées comparée aux 5 dernières (en %). null si moins de 10 journées.
export function trend(hist) {
  if (hist.length < 10) return null;
  const avg = (xs) => xs.reduce((s, h) => s + h.r, 0) / xs.length;
  const first = avg(hist.slice(0, 5)), last = avg(hist.slice(-5));
  return { pct: Math.round(((last - first) / first) * 100), since: hist[0].d };
}

/* ---------------- capacité réelle : énergie sortie (Wh) pour chaque % de batterie ---------------- */
// Un relevé tous les 3 % perdus d'un seul tenant, d'un changement de % au suivant. En pleine accélération le % plonge
// puis remonte : il n'est lu que sans gros effort du moteur. Charge ou trou dans les trames : relevé jeté (énergie inconnue).
// Ramené à 20 °C (`cold` = part de capacité restituée à cette température), pour ne pas prendre l'hiver pour de l'usure.
const STEP = 3, HOLE_S = 10, CALM_W = 150, FORGET = 0.97; // oubli lent : ~ les 100 derniers % utilisés
const CAP_MIN_PCT = 18; // ~ 20 % de batterie utilisée, vu l'oubli
export const CAP_NEW = 48 * 15; // Wh, batterie neuve
export function makeCapacity(saved) {
  const s = { wh: 0, pct: 0, ...saved };
  let from = null, low = null, exact = false, wh = 0, at = null;
  const restart = (soc, ex) => { from = low = soc; exact = ex; wh = 0; };
  return {
    s,
    /** Trame de puissance. now : s ; soc : % lu. Renvoie true quand un relevé vient de finir. */
    feed(now, soc, watts, cold = 1) {
      if (soc == null || watts == null) return false;
      const dt = at == null ? Infinity : now - at; at = now;
      if (from == null || dt > HOLE_S || soc > low + 5) { restart(watts > CALM_W ? null : soc, false); return false; }
      wh += (watts * dt) / 3600;
      if (soc >= low || watts > CALM_W) return false;
      if (!exact && low - soc > 2) { restart(soc, false); return false; } // vieux % d'avant une coupure
      low = soc;
      if (!exact) { restart(soc, true); return false; } // début au milieu d'un % : on part du premier changement
      const pct = from - low; if (pct < STEP) return false;
      const one = wh / pct / cold; restart(low, true);
      if (one * 100 < CAP_NEW * 0.4 || one * 100 > CAP_NEW * 1.25) return false; // impossible : % recalé d'un coup, trames abîmées
      s.wh = s.wh * FORGET + one * pct; s.pct = s.pct * FORGET + pct; return true;
    },
    /** Batterie pleine, en Wh à 20 °C. null tant qu'on n'a pas mesuré ~20 % de batterie. */
    full: () => (s.pct >= CAP_MIN_PCT ? (100 * s.wh) / s.pct : null),
  };
}

/** Heures pour une charge complète. Chargeur d'origine : 54,6 V 2 A, 6 à 8 h pour tout le pack (fiche iX4, iscooterglobal.eu). Demi-heure près. */
export const chargeH = (soc) => Math.max(0.5, Math.round((100 - soc) / 100 * 7 * 2) / 2);
