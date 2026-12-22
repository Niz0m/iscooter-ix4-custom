// Démo sans trottinette : trames réalistes et réactions aux commandes (comme vu dans le journal HCI).
import { capOf, parseFrame, buildFrame } from './protocol.js';

export const SIM = { mode: 3, vmax: 45, cruise: false, kick: false, light: false, lock: false };

export async function simWrite(u8) {
  const f = parseFrame(u8), d = f.data;
  setTimeout(() => ({ 0x36: () => (SIM.vmax = d[0]), 0x35: () => (SIM.mode = d[0]), 0x38: () => (SIM.cruise = d[0] !== 0),
    0x39: () => (SIM.kick = d[0] === 1), 0x33: () => (SIM.light = d[1] !== 0), 0x32: () => (SIM.lock = d[0] === 2) })[f.cmd]?.(), 150);
}

// Trajet réaliste (commence par 3 s à l'arrêt, comme une vraie connexion) : 0 → 45 km/h en ~11 s (Sport), croisière ~40 km/h à ~610 W (≈ 15 Wh/km), batterie 87 % qui baisse,
// tension 13S cohérente (4,2 V/cellule à 100 %), moteur qui chauffe jusqu'à ~58 °C, compteur total 842 km.
export function simFrames(t) {
  const cap = SIM.lock ? 0 : capOf(SIM.mode, SIM.vmax), cyc = (t + 41) % 44, top = Math.min(cap, 50 * (1 - Math.exp(-14 / 4.8)));
  const cruise = Math.min(cap, 40 + 2 * Math.sin(t));
  const sp = cyc < 14 ? Math.min(cap, 50 * (1 - Math.exp(-cyc / 4.8))) : cyc < 30 ? cruise : cyc < 37 ? Math.max(0, Math.max(top, cruise) - (cyc - 30) * 7) : 0;
  const soc = Math.max(5, 87 - Math.floor(t / 40));
  const amps = cyc < 14 && sp < cap - 0.5 ? 16 : cyc < 30 && sp > 1 ? 12 : 0.2;
  const volt = 13 * (3.45 + 0.75 * soc / 100) - amps * 0.05, pw = volt * amps;
  const s10 = Math.round(sp * 10), v100 = Math.round(volt * 100), a100 = Math.round(amps * 100), p10 = Math.round(pw * 10);
  const brake = cyc >= 30 && cyc < 37 ? 0x08 : 0, temp = 28 + Math.round(30 * (1 - Math.exp(-t / 600)));
  return [
    buildFrame(0x20, 0x03, [SIM.light ? 0x18 : 0, brake | (SIM.lock ? 0x20 : 0), 0, soc, s10 & 255, 0x93, 0, SIM.vmax, s10 >> 8, 0,
      SIM.mode | (SIM.lock ? 0x10 : 0), (SIM.cruise ? 0x40 : 0) | (SIM.kick ? 0x80 : 0), 0x20, 0x20, 0x20, 2, 3, 0x0d]),
    buildFrame(0x21, 0x03, [p10 & 255, p10 >> 8, v100 & 255, v100 >> 8, a100 & 255, a100 >> 8, Math.floor(t / 10) & 255, 0, 842 & 255, 842 >> 8, 0, 0, 0, 0, temp, 0x0f, 3, 0x0d]),
  ];
}

/** Trajets d'exemple de la démo : [{ trip, samples }], du plus récent au plus ancien. Calculés, jamais enregistrés. Tracé inventé, au milieu de l'océan (0, 0). */
export function demoTrips(now) {
  const LIST = [[1, 18, 7.6, 91], [2, 8, 7.4, 84], [5, 17, 4.1, 76], [8, 10, 15.2, 98], [12, 18, 7.5, 88], [16, 8, 3.3, 62], [23, 15, 11.8, 95], [31, 18, 7.6, 80]]; // jours, heure, km, batterie au départ
  return LIST.map(([days, h, km, b0], k) => {
    const d = new Date(now); d.setDate(d.getDate() - days); d.setHours(h, 7 * k % 60, 0, 0);
    const samples = [], R = km / (2 * Math.PI * 1.1), start = d.getTime(); let v = 0, dist = 0, wh = 0, sec = 0, vmax = 0, wmax = 0, t = 0;
    for (; dist < km; t += 2) {
      const i = t / 2, want = i % (55 + 9 * (k % 4)) < 7 ? 0 : 27 + 9 * Math.sin(i / 17 + k) + 3 * Math.sin(i / 5), was = v;
      v = Math.max(0, was + Math.max(-7, Math.min(4, want - was)));
      const w = v < 0.5 ? 0 : 110 + 10 * v + 90 * Math.max(0, v - was), a = (2 * Math.PI * dist) / km, r = R * (1 + 0.28 * Math.sin(3 * a + k) + 0.1 * Math.sin(5 * a));
      dist += (v * 2) / 3600; wh += (w * 2) / 3600; if (v > 1) sec += 2; vmax = Math.max(vmax, v); wmax = Math.max(wmax, w);
      samples.push([t, Math.round(v * 10), Math.round(b0 - wh / 6.5), Math.round(w), Math.round(27 + 24 * (1 - Math.exp(-t / 700))), Math.round((r * Math.sin(a) / 111.2) * 1e5), Math.round((r * Math.cos(a) / 111.2) * 1e5)]);
    }
    const end = samples.at(-1);
    return { samples, trip: { start, end: start + t * 1000, dist, moveSec: sec, avg: dist / (sec / 3600), vmax, gmax: 0.21 + (k % 3) * 0.04, tmax: end[4], bstart: b0, bmin: end[2], bend: end[2], wmax: Math.round(wmax), wh } };
  });
}
