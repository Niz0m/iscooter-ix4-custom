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
