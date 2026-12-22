// Distance et énergie du trajet, comptées à chaque trame reçue (sans DOM : tests/ride.test.mjs).
// Pas de minuteur : le téléphone les ralentit quand l'écran est éteint, alors que les trames continuent d'arriver.
// Trou (liaison perdue, appli fermée) : la distance manquée vient du compteur de trajet de la trottinette, au dixième de km.
import { TRIP_GAP_MS } from './calc.js';

export const GAP_S = 2; // au-delà, on ne sait plus ce qui s'est passé entre deux trames
export const SETTLE_MS = 1000; // après un trou, des trames en retard arrivent d'un coup : on attend un compteur frais
const GIVE_UP_MS = 3000; // compteur jamais reçu : on continue sans lui
const MAX_KMH = 50; // plus vite que ça pendant le trou : compteur remis à zéro ou trame abîmée
const RIDING_KMH = 8; // moyenne d'un trou de plus de 20 min pour dire « il roulait » et garder le même trajet

export function makeRide() {
  let tS = null, v0 = 0, tP = null, gapAt = null;
  return {
    /** Trame de vitesse : { km, sec } depuis la précédente (0 après un trou). */
    speed(now, v) {
      const dt = tS == null ? Infinity : (now - tS) / 1000, a = v0;
      tS = now; v0 = v;
      if (dt > GAP_S) { gapAt = now; return { km: 0, sec: 0, dv: 0 }; }
      return { km: ((a + v) / 2) * dt / 3600, sec: dt, dv: (v - a) / Math.max(dt, 0.2) };
    },
    /** Trame de puissance : secondes à compter depuis la précédente. */
    power(now) { const dt = tP == null ? Infinity : (now - tP) / 1000; tP = now; return dt > GAP_S ? 0 : dt; },
    /** Juste après un trou : le compteur de la trottinette n'a pas encore parlé. */
    settling: (now) => gapAt != null && now - gapAt < GIVE_UP_MS,
    /** Compteur de la trottinette (km, pas de 0,1). `trip.ctr` garde le repère d'un trou à l'autre, même appli relancée.
     *  Renvoie la distance manquée pendant le trou (0 le plus souvent). */
    counter(now, wall, c, trip) {
      if (gapAt != null && now - gapAt < SETTLE_MS) return 0;
      const gap = gapAt != null, k = trip.ctr; gapAt = null;
      let miss = 0;
      if (k && gap && c > k.c) {
        const sec = (wall - k.at) / 1000;
        // Le compteur vaut entre c et c + 0,1 : on prend le milieu. Repère : dernier changement de dixième vu.
        const km = c + 0.05 - (k.tick + trip.dist - k.d);
        if (km > 0 && km <= (MAX_KMH * sec) / 3600 + 0.1 && (sec * 1000 <= TRIP_GAP_MS || km / (sec / 3600) >= RIDING_KMH)) miss = km;
      }
      const d = trip.dist + miss;
      if (!k || gap || c < k.c) trip.ctr = { c, tick: c + 0.05, d, at: wall };
      else if (c > k.c) trip.ctr = { c, tick: c, d, at: wall };
      else k.at = wall;
      return miss;
    },
    reset() { tS = tP = gapAt = null; v0 = 0; },
  };
}

/** Ajoute au trajet la distance manquée ; temps et énergie sont déduits de la moyenne du trajet (estimation). */
export function fillGap(trip, km, gapSec) {
  const kmh = trip.moveSec > 30 && trip.dist > 0.1 ? trip.dist / (trip.moveSec / 3600) : 20;
  if (trip.wh > 0 && trip.dist > 0.1) trip.wh += (km * trip.wh) / trip.dist;
  trip.moveSec += Math.min(gapSec, (km / kmh) * 3600);
  trip.dist += km; trip.filled = (trip.filled || 0) + km;
}
