// Alertes de conduite : détecte le moment où un seuil est franchi (une seule annonce, pas en boucle).
// Sans DOM : testé dans tests/alerts.test.mjs. La vitesse n'est jamais annoncée en continu.
export const REPEAT_MS = 60e3; // même alerte au plus une fois par minute
const HYST = { batt: 2, over: 2, temp: 5 }; // marge de retour pour réarmer (évite l'alerte qui clignote)

// s = { battery, battLow, speed, over, motorTemp, warn, hot, back }
export function makeAlerter() {
  const on = {}, last = {};
  return function feed(s, now) {
    const out = [];
    const edge = (k, active, rearm) => {
      if (active && !on[k]) { on[k] = true; if (last[k] == null || now - last[k] >= REPEAT_MS) { last[k] = now; out.push(k); } }
      else if (on[k] && rearm) on[k] = false;
    };
    if (s.battery != null) edge('batt', s.battery <= s.battLow, s.battery > s.battLow + HYST.batt);
    if (s.over > 0 && s.speed != null) edge('over', s.speed > s.over, s.speed < s.over - HYST.over);
    if (s.motorTemp != null) {
      edge('hot', s.motorTemp >= s.hot, s.motorTemp < s.hot - HYST.temp);
      edge('warm', s.motorTemp >= s.warn && s.motorTemp < s.hot, s.motorTemp < s.warn - HYST.temp);
    }
    if (s.back != null) edge('back', s.back, !s.back); // marge déjà dans geo.js tooFar
    return out;
  };
}

/**
 * Annonce tous les `every` (km ou miles, 0 = jamais) : renvoie la distance ronde atteinte, une seule fois, sinon null.
 * `key` : trajet et unités ; s'ils changent (démo, trajet repris), on repart de là sans rien dire. Palier dépassé pendant une coupure : trop tard, on se tait.
 */
export function makeMilestones() {
  let last = 0, was = [];
  return function feed(dist, every, ...key) {
    const k = [every, ...key], n = every > 0 ? Math.floor(dist / every + 1e-9) : 0;
    if (k.some((x, i) => x !== was[i])) { was = k; last = n; return null; }
    if (n <= last) return null; // distance corrigée un peu à la baisse après une coupure : pas deux fois la même
    last = n; return dist - n * every < 0.3 ? n * every : null;
  };
}

/** Défaut qui se répète : vrai dès `n` fois en `ms`, faux tout seul quand ça s'arrête. Une fois isolée ne compte pas. */
export function makeBurst(n = 3, ms = 10e3) {
  let at = [], end = -Infinity; // tenue `ms` après le dernier défaut répété : pas d'alerte qui clignote
  return { add(now) { at = [...at.filter((x) => now - x < ms), now].slice(-n); if (at.length === n) end = now + ms; }, on: (now) => now < end };
}
