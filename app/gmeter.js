// G-mètre : téléphone sur un support incliné. Sans DOM (testé dans Node).
// Principe : à l'arrêt, accelerationIncludingGravity = gravité seule (vecteur g0, repère téléphone).
// On en tire un repère « route » : haut = g0 normé, avant = axe du téléphone le plus horizontal
// (dos du téléphone ou haut de l'écran), latéral = avant × haut. Ensuite chaque mesure a :
// linéaire = a − g0, puis projection sur avant / latéral → G longitudinal et latéral, quelle que soit l'inclinaison.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mul = (a, k) => a.map((x) => x * k);
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const G0 = 9.80665;

/** Droite de l'écran dans le repère du téléphone selon screen.orientation.angle (0/90/180/270). */
function screenRight(angle = 0) {
  return { 0: [1, 0, 0], 90: [0, -1, 0], 180: [-1, 0, 0], 270: [0, 1, 0] }[((angle % 360) + 360) % 360] ?? [1, 0, 0];
}

/** Repère route à partir de la gravité moyenne mesurée à l'arrêt. */
export function makeFrame(g0, angle = 0) {
  const up = norm(g0);
  const flat = (v) => sub(v, mul(up, dot(v, up))); // projection dans le plan horizontal
  // Sur un support de guidon, la droite de l'écran reste perpendiculaire à l'axe de la trottinette,
  // que le téléphone soit incliné en avant/arrière ou penché sur le côté. Repli : le dos du téléphone (−Z).
  let lat = flat(screenRight(angle)), fwd;
  if (len(lat) > 0.3) { lat = norm(lat); fwd = cross(up, lat); } else { fwd = norm(flat([0, 0, -1])); lat = cross(fwd, up); }
  return { g0: [...g0], up, fwd, lat, sign: 1 };
}

/** Mesure brute (m/s², gravité incluse) → { lon, lat, g } en G. lon > 0 = accélération, lat > 0 = vers la droite. */
export function project(a, f) {
  const lin = sub(a, f.g0);
  const lon = (f.sign * dot(lin, f.fwd)) / G0, lat = (f.sign * dot(lin, f.lat)) / G0;
  return { lon, lat, g: Math.hypot(lon, lat) };
}

/** Moyenne d'échantillons [x,y,z] ; null si le téléphone a bougé pendant la calibration. */
export function averageStill(samples, tol = 0.6) {
  if (samples.length < 10) return null;
  const m = mul(samples.reduce((s, v) => s.map((x, i) => x + v[i]), [0, 0, 0]), 1 / samples.length);
  if (Math.abs(len(m) - G0) > 1.5) return null; // pas de gravité lisible
  return samples.every((v) => len(sub(v, m)) < tol) ? m : null;
}

/** Couleur du point : vert < 0,3 G, orange < 0,5 G, rouge au-delà (adhérence d'un petit pneu sur route ≈ 0,7–0,8 G). */
export const level = (g) => (g < 0.3 ? 'ok' : g < 0.5 ? 'mid' : 'high');

const tiltTo = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180) / Math.PI;
/**
 * Zéro tout seul : à l'arrêt, téléphone immobile 1,5 s → la gravité mesurée devient le zéro. Renvoie le nouveau g0, ou null.
 * Écart de moins de 8° (rue en pente, support qui bouge un peu) : on n'avance que de 20 %, les pentes s'annulent d'un arrêt à l'autre.
 * Au-delà (téléphone tourné, remis autrement) : remplacé d'un coup. Un seul zéro par arrêt, sauf si le téléphone bouge encore.
 */
export function makeAutoZero(tilt = 8) {
  let buf = [], t0 = 0, done = null;
  return function feed(v, tMs, stopped, g0) {
    if (!stopped) { buf = []; done = null; return null; }
    if (!buf.length) t0 = tMs;
    buf.push(v);
    if (tMs - t0 < 1500) return null;
    const m = averageStill(buf); buf = [];
    if (!m || (done && tiltTo(m, done) < 2)) return null;
    done = m;
    return !g0 || tiltTo(m, g0) > tilt ? m : g0.map((x, i) => x + 0.2 * (m[i] - x));
  };
}
const mean = (sum, n) => { const m = mul(sum, 1 / n); return Math.abs(len(m) - G0) < 1.5 ? m : null; };

/**
 * G-mètre complet : zéro automatique, sens avant, pics. Une fenêtre de 3 s sert de contrôle : en roulant les accélérations
 * se compensent, la moyenne reste donc proche de la gravité. À plus de 20° du zéro (écran tourné, téléphone remis autrement) :
 * nouveau zéro provisoire (`rough`), et les pics des deux dernières fenêtres sont jetés.
 */
export function makeGMeter(saved, angle0 = 0) {
  const ok = saved && (saved.a == null || saved.a === angle0); // écran tourné depuis : l'ancien zéro est faux
  const m = { f: ok ? { ...makeFrame(saved.g0, angle0), sign: saved.sign ?? 1 } : null, rough: false, cur: { lon: 0, lat: 0, g: 0 } };
  const auto = makeAutoZero();
  let corr = 0, sum = [0, 0, 0], n = 0, from = null, peak = 0, held = 0;
  const window0 = () => { sum = [0, 0, 0]; n = 0; from = null; };
  const drop = () => { peak = held = 0; window0(); };
  m.zero = (g0, angle, sign = 1, rough = false) => { m.f = { ...makeFrame(g0, angle), sign }; m.rough = rough; m.cur = { lon: 0, lat: 0, g: 0 }; corr = 0; };
  m.drop = drop;
  /** Trajet terminé : pic pas encore confirmé, rendu tout de suite. */
  m.flush = () => { const p = Math.max(peak, held); drop(); return p; };
  m.turned = () => { m.f = null; m.cur = { lon: 0, lat: 0, g: 0 }; drop(); };
  /** v : m/s², t : ms ; s = { stopped, riding, dv (m/s² ×3,6 : km/h par s), angle }. Renvoie { save } (zéro à garder) et { peak } (G max sûr). */
  m.feed = (v, t, { stopped, riding, dv = 0, angle = 0 }) => {
    const out = {};
    const z = auto(v, t, stopped, m.rough ? null : m.f?.g0);
    if (z) { m.zero(z, angle, m.f && !m.rough ? m.f.sign : 1); out.save = true; }
    from ??= t; sum = sum.map((x, i) => x + v[i]); n++;
    if (t - from >= 3000) {
      const g = n >= 10 ? mean(sum, n) : null; window0();
      if (g && (!m.f || tiltTo(g, m.f.g0) > 20)) { m.zero(g, angle, 1, true); drop(); }
      else { if (held) out.peak = held; held = peak; peak = 0; }
    }
    if (!m.f) return out;
    const p = project(v, m.f), k = 0.15; // lissage ~60 Hz → ~0,1 s
    // Sens avant inconnu (téléphone retourné, iOS inversé) : déduit des accélérations mesurées par la trottinette, vibrations ignorées.
    if (!m.rough && Math.abs(dv) > 2 && Math.abs(p.lon) > 0.15) {
      corr = Math.max(-10, Math.min(10, corr + Math.sign(p.lon) * Math.sign(dv)));
      if (corr <= -8) { m.f.sign *= -1; corr = 0; out.save = true; }
    }
    m.cur.lon += k * (p.lon - m.cur.lon); m.cur.lat += k * (p.lat - m.cur.lat); m.cur.g = Math.hypot(m.cur.lon, m.cur.lat);
    if (riding) peak = Math.max(peak, m.cur.g);
    return out;
  };
  return m;
}
