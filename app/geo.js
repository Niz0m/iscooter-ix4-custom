// Calculs de position purs (testables) : distance, choix de la meilleure position, lien d'itinéraire.
const RAD = Math.PI / 180, R_KM = 6371;
/** Distance à vol d'oiseau en km entre deux points { lat, lon }. */
export function distKm(a, b) {
  const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}
/**
 * Dernière position connue de la trottinette, { lat, lon, acc (m), at }. Une mesure floue (garage, intérieur) ne remplace pas
 * une mesure précise du même endroit prise il y a moins de 10 min. Trop floue (> 100 m) : ignorée.
 */
export function nextFix(old, fix) {
  if (!(fix.acc <= 100)) return old;
  if (!old || fix.at - old.at > 600e3 || fix.acc <= Math.max(20, old.acc) || distKm(old, fix) * 1000 > fix.acc + old.acc) return fix;
  return old;
}
/** Itinéraire à pied jusqu'au point, dans l'appli de cartes du téléphone ou dans le navigateur. */
export const routeUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)},${p.lon.toFixed(6)}&travelmode=walking`;

// Retour au point de départ. Les rues ne vont pas tout droit : en ville, un trajet fait en moyenne ~1,3 fois la ligne droite.
const DETOUR = 1.3, MAX_BACK_KM = 80; // plus loin qu'une batterie pleine : trottinette transportée, le départ n'a plus de sens
export function backKm(home, p) {
  if (home?.lat == null) return null;
  const km = distKm(home, p) * DETOUR;
  return km > MAX_BACK_KM && !home.pin ? null : km;
}
/** Le retour ne passe plus (à 10 % près) dans l'autonomie basse. Marge pour ne pas clignoter ; sous 1 km, rien à dire. */
export const tooFar = (was, back, lo) => back >= (was ? 0.8 : 1) && back >= lo * (was ? 0.75 : 0.9);
/**
 * Point où il faut rentrer, { lat, lon, soc, seen, due?, pin? } : l'endroit où la trottinette a été reliée après sa dernière charge.
 * noteCharge, à chaque lecture de la batterie : remontée d'au moins 8 % après 10 min sans liaison = chargée (due).
 * nextHome, à la première position trouvée dans les 5 min : le point de départ change. Un point choisi (pin) ne bouge pas.
 */
export function noteCharge(home, soc, now) {
  const h = { ...home, soc, seen: now };
  if (home?.seen != null && now - home.seen >= 600e3 && soc >= home.soc + 8) h.due = now;
  return h;
}
export function nextHome(home, fix, now) {
  if (!home || home.pin || !(fix.acc <= 100) || (home.lat != null && home.due == null)) return home;
  const { due, ...h } = home;
  return h.lat != null && now - due > 300e3 ? h : { ...h, lat: fix.lat, lon: fix.lon };
}

/**
 * Compteur contre GPS : écart moyen en %, à vitesse stable seulement (le GPS a environ 1 s de retard).
 * s = { v, g, n } : sommes des vitesses compteur et GPS, avec oubli lent (~ 20 dernières minutes utiles).
 */
const STEADY_MS = 5000, STEADY_KMH = 1.5, KEEP = 0.999;
export function makeGpsCheck(saved) {
  const s = { v: 0, g: 0, n: 0, ...saved };
  let last = [];
  return {
    s,
    speed(t, v) { if (last.length && t - last.at(-1)[0] > 1000) last = []; last.push([t, v]); while (t - last[0][0] > STEADY_MS + 500) last.shift(); },
    /** Mesure GPS (km/h). Renvoie true si elle a été retenue. */
    gps(t, g) {
      const vs = last.map((x) => x[1]), m = vs.reduce((a, b) => a + b, 0) / vs.length;
      if (vs.length < 8 || t - last.at(-1)[0] > 1000 || last.at(-1)[0] - last[0][0] < STEADY_MS - 500) return false; // pas assez de recul, ou trames arrêtées
      if (m < 12 || Math.max(...vs) - Math.min(...vs) > STEADY_KMH || Math.abs(g / m - 1) > 0.3) return false; // trop lent, instable, ou saut de GPS
      s.v = s.v * KEEP + m; s.g = s.g * KEEP + g; s.n = s.n * KEEP + 1; return true;
    },
    /** % affiché en trop par la trottinette (négatif : pas assez). null avant ~ 1 min de mesures. */
    pct: () => (s.n >= 50 ? (s.v / s.g - 1) * 100 : null),
  };
}

/** Hauteur du soleil en degrés (négative sous l'horizon), à 0,1° près. Formule courte de l'Observatoire naval américain. */
export function sunAlt(p, ms) {
  const d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const h = (280.46062 + 360.98564737 * d + p.lon) * RAD - ra, lat = p.lat * RAD;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)) / RAD;
}
/** Fait-il nuit ? Entre le coucher et le lever du soleil. Sans position connue : de 19 h à 7 h. */
export function isNight(p, date) {
  if (p?.lat == null) { const h = date.getHours(); return h >= 19 || h < 7; }
  return sunAlt(p, date.getTime()) < -0.833;
}
