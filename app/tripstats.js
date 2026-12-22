// Calculs purs sur les trajets (sans DOM) : bilans, réduction d'échantillons, exports GPX / CSV, tracés SVG.
// Échantillon = [s depuis le départ, vitesse×10, batterie %, puissance W, moteur °C, lat×1e5, lon×1e5] (null si absent).
const T = 0, V = 1, B = 2, P = 3, M = 4, LA = 5, LO = 6;
const r1 = (x) => Math.round(x * 10) / 10;

// Énergie (Wh) = puissance intégrée sur le temps, pour les trajets sans « wh ». Trou > 10 s ignoré. null sans donnée de puissance.
export function whFromSamples(samples) {
  let wh = 0, ok = false;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i], dt = b[T] - a[T];
    if (a[P] == null || b[P] == null || dt <= 0 || dt > 10) continue;
    wh += ((Math.max(0, a[P]) + Math.max(0, b[P])) / 2) * dt / 3600; ok = true;
  }
  return ok ? wh : null;
}

// Bilan depuis lundi 0 h (semaine) ou le 1er du mois 0 h, en heure locale.
// Somme de trajets. Trajets sans énergie (avant la 1.3) : comptés à la conso moyenne des autres, sinon le coût serait trop bas.
function total() {
  let n = 0, km = 0, moveSec = 0, wh = 0, kmWh = 0;
  return {
    add(x) { n++; km += x.dist || 0; moveSec += x.moveSec || 0; if (x.wh != null) { wh += x.wh; kmWh += x.dist || 0; } },
    end: () => ({ n, km, moveSec, wh: kmWh > 0 ? (wh * km) / kmWh : wh }),
  };
}
export function periodStats(trips, now, kind) {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (kind === 'all') d.setTime(0); else if (kind === 'month') d.setDate(1); else d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const from = d.getTime(), r = total();
  for (const x of trips) if (x.start >= from) r.add(x);
  return r.end();
}

const gpsPts = (samples) => samples.filter((s) => s[LA] != null && s[LO] != null);
const iso = (trip, s) => new Date(trip.start + s[T] * 1000).toISOString();

/** Les `n` dernières semaines (lundi 0 h, heure locale), de la plus ancienne à celle en cours : { from, n, km, moveSec, wh }. */
export function weeks(trips, now, n = 12) {
  const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * n);
  const out = Array.from({ length: n }, () => { d.setDate(d.getDate() + 7); return { from: d.getTime(), r: total() }; }); // setDate : juste aussi au changement d'heure
  for (const x of trips) {
    let i = out.length - 1; while (i >= 0 && x.start < out[i].from) i--;
    out[i]?.r.add(x);
  }
  return out.map((w) => ({ from: w.from, ...w.r.end() }));
}
/** Coût de l'électricité prise au mur : le chargeur et la batterie en perdent environ 15 %. */
export const costOf = (wh, kwhPrice) => (wh / 0.85 / 1000) * kwhPrice;

// GPX 1.1 : une trace, un point par échantillon GPS. null sans aucun point.
export function toGPX(trip, samples) {
  const pts = gpsPts(samples);
  if (!pts.length) return null;
  const name = new Date(trip.start).toISOString();
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="iX4 Custom" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${name}</name><trkseg>\n`
    + pts.map((s) => `<trkpt lat="${(s[LA] / 1e5).toFixed(5)}" lon="${(s[LO] / 1e5).toFixed(5)}"><time>${iso(trip, s)}</time></trkpt>`).join('\n')
    + '\n</trkseg></trk>\n</gpx>\n';
}

/**
 * Tableau CSV qui s'ouvre tel quel dans Excel : en français « ; » entre les colonnes et virgule dans les nombres, sinon « , » et point.
 * La marque du début (BOM) garde les accents. `head` : noms de colonnes séparés par « | ».
 */
function csv(lang, head, rows) {
  const fr = lang === 'fr', sep = fr ? ';' : ',';
  const cell = (v) => (v == null || Number.isNaN(v) ? '' : typeof v === 'number' ? (fr ? String(v).replace('.', ',') : String(v)) : /[";,\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  return '\ufeff' + [head.split('|'), ...rows].map((r) => r.map(cell).join(sep)).join('\r\n') + '\r\n';
}
const rd = (v, d) => (v == null ? null : +v.toFixed(d));
const stamp = (ms) => { // date et heure du téléphone, reconnues comme une date par les tableurs
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
export function tripsCSV(trips, { lang, head, kwh }) {
  return csv(lang, head, trips.map((x) => [stamp(x.start), stamp(x.end ?? x.start + (x.moveSec || 0) * 1000), rd(x.dist, 2), rd(x.moveSec / 60, 1), rd(x.avg, 1), rd(x.vmax, 1), rd(x.gmax, 2), rd(x.tmax, 0),
    rd(x.bstart, 0), rd(x.bend ?? x.bmin, 0), rd(x.wmax, 0), rd(x.wh, 1), x.wh != null && x.dist >= 0.05 ? rd(x.wh / x.dist, 1) : null, x.wh != null && kwh ? rd(costOf(x.wh, kwh), 3) : null]));
}
export function samplesCSV(trip, samples, { lang, head }) {
  return csv(lang, head, samples.map((s) => [stamp(trip.start + s[T] * 1000), s[V] == null ? null : s[V] / 10, s[B], s[P], s[M], s[LA] == null ? null : s[LA] / 1e5, s[LO] == null ? null : s[LO] / 1e5]));
}

// Tracé GPS : [{ x, y, i (n° d'échantillon), v (km/h) }] ; projection équirectangulaire (longitude × cos(latitude)), ajusté à w×h avec marge pad.
export function pathXY(samples, w, h, pad = 0) {
  const pts = samples.map((s, i) => ({ s, i })).filter(({ s }) => s[LA] != null && s[LO] != null);
  if (pts.length < 2) return null;
  const lat0 = pts.reduce((a, { s }) => a + s[LA], 0) / pts.length / 1e5, k = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map(({ s }) => [(s[LO] / 1e5) * k, -(s[LA] / 1e5)]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of xy) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const dx = x1 - x0, dy = y1 - y0, aw = w - 2 * pad, ah = h - 2 * pad;
  const sc = dx || dy ? Math.min(dx ? aw / dx : Infinity, dy ? ah / dy : Infinity) : 1;
  const ox = pad + (aw - dx * sc) / 2, oy = pad + (ah - dy * sc) / 2;
  return xy.map(([x, y], n) => ({ x: r1(ox + (x - x0) * sc), y: r1(oy + (y - y0) * sc), i: pts[n].i, v: pts[n].s[V] / 10 }));
}

// Courbe en points SVG ; l'abscisse suit l'index, les valeurs nulles sont sautées. null s'il reste moins de 2 points.
export function linePoints(values, w, h) {
  const ok = values.map((v, i) => [v, i]).filter(([v]) => v != null && !Number.isNaN(v));
  if (ok.length < 2) return null;
  const lo = Math.min(...ok.map((p) => p[0])), hi = Math.max(...ok.map((p) => p[0])), n = values.length - 1;
  return ok.map(([v, i]) => `${r1((i / n) * w)},${r1(hi === lo ? h / 2 : h - 1 - ((v - lo) / (hi - lo)) * (h - 2))}`).join(' ');
}

// Série d'une courbe : au plus `max` points, deux par tranche (l'abscisse reste juste), en gardant le min et le max de chaque tranche (pics et arrêts restent visibles).
export function minMax(values, max) {
  const n = values.length;
  if (n <= max) return values;
  const b = Math.max(1, Math.floor(max / 2)), out = [];
  for (let k = 0; k < b; k++) {
    let lo = null, hi = null, iLo = 0, iHi = 0;
    for (let i = Math.floor((k * n) / b); i < Math.floor(((k + 1) * n) / b); i++) {
      const v = values[i]; if (v == null) continue;
      if (lo == null || v < lo) { lo = v; iLo = i; }
      if (hi == null || v > hi) { hi = v; iHi = i; }
    }
    out.push(...(iLo < iHi ? [lo, hi] : [hi, lo]));
  }
  return out;
}
