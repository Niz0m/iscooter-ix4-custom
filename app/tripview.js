// Détail d'un trajet : chiffres, courbes à toucher, tracé GPS coloré par la vitesse, exports, image à partager.
import { $, download } from './util.js';
import { prefs, U, nf, spd, dst, hm } from './state.js';
import { toast, confirm2 } from './ui.js';
import { t, lang } from './i18n.js';
import { UNITS, localDay } from './calc.js';
import { allTrips, getSamples, deleteTrip } from './store.js';
import { minMax, whFromSamples, costOf, toGPX, samplesCSV, pathXY, linePoints } from './tripstats.js';

export const euro = (v) => (v > 0 && v < 0.005 ? '< ' : '') + Math.max(v, v > 0 ? 0.01 : 0).toLocaleString(lang, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const hhmm = (ms) => new Date(ms).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
const tripEnd = (x) => x.end ?? x.start + (x.moveSec || 0) * 1000;
const lbl = (v, k) => { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = v; d.append(b, t(k)); return d; };
const SVGNS = 'http://www.w3.org/2000/svg';
let cur = null; // { trip, samples, gpx }
const day = (x) => localDay(x.start);

function curve(cls, name, vals, unit, d = 0) { // courbe SVG (pics gardés) + libellé + min / max du trajet entier
  const pts = linePoints(minMax(vals, 300), 300, 70);
  if (!pts) return null;
  const ok = vals.filter((v) => v != null), box = document.createElement('div'); box.className = 'chart ' + cls;
  const head = document.createElement('div'); head.className = 'k';
  const em = document.createElement('em'); em.textContent = `${nf(Math.min(...ok), d)} – ${nf(Math.max(...ok), d)} ${unit}`;
  head.append(t(name), em);
  const svg = document.createElementNS(SVGNS, 'svg'), line = document.createElementNS(SVGNS, 'polyline');
  svg.setAttribute('viewBox', '0 0 300 70'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const at = document.createElementNS(SVGNS, 'line'); at.setAttribute('class', 'at'); at.setAttribute('y1', 0); at.setAttribute('y2', 70);
  line.setAttribute('points', pts); svg.append(line, at); box.append(head, svg);
  return box;
}

let after = null; // à refaire après une suppression (liste)
/** `ex` : trajet d'exemple { trip, samples }, sans export ni suppression. */
export async function openTrip(start, onDelete, ex) {
  after = onDelete;
  const trip = ex?.trip ?? (await allTrips()).find((x) => x.start === start);
  if (!trip) return;
  const samples = ex?.samples ?? (await getSamples(start)), u = UNITS[U()], dlg = $('tripDlg');
  const wh = trip.wh ?? (samples.length ? whFromSamples(samples) : null), gpx = toGPX(trip, samples);
  cur = { trip, samples, gpx, wh };
  $('tdTitle').textContent = `${new Date(trip.start).toLocaleDateString(lang)} · ${hhmm(trip.start)}–${hhmm(tripEnd(trip))}`;
  const used = trip.bstart != null && (trip.bend ?? trip.bmin) != null ? Math.max(0, trip.bstart - (trip.bend ?? trip.bmin)) : null; // bmin seul (avant 1.4) : creux en pleine accélération, un peu trop
  const cells = [
    [`${nf(dst(trip.dist), 1)} ${u.dist}`, 'trips.dist'], [hm(trip.moveSec), 'trips.moving'], [`${nf(spd(trip.avg))} ${u.speed}`, 'trips.avg'], [`${nf(spd(trip.vmax))} ${u.speed}`, 'trips.max'],
    [wh == null ? '--' : `${nf(wh, 1)} Wh`, 'trips.energy'], [wh == null || trip.dist < 0.05 ? '--' : `${nf(wh / dst(trip.dist), 1)} Wh/${u.dist}`, 'trips.cons'],
    [used == null ? '--' : `${nf(used)} %`, 'trips.batt'], [wh == null || !prefs.kwh ? '--' : euro(costOf(wh, prefs.kwh)), 'trips.cost'], [trip.tmax == null ? '--' : `${nf(trip.tmax)} °C`, 'trips.tmax'], [trip.gmax == null ? '--' : `${nf(trip.gmax, 2)} G`, 'trips.gmax'],
  ];
  $('tdGrid').replaceChildren(...cells.map(([v, k]) => lbl(v, k)));
  const charts = samples.length >= 2 ? [
    curve('c-speed', 'trips.cSpeed', samples.map((x) => spd(x[1] / 10)), u.speed),
    curve('c-power', 'trips.cPower', samples.map((x) => x[3]), 'W'),
    curve('c-batt', 'trips.cBatt', samples.map((x) => x[2]), '%'),
  ].filter(Boolean) : [];
  $('tdCharts').replaceChildren(...charts);
  $('tdNote').hidden = charts.length > 0;
  $('tdFilled').hidden = !(trip.filled >= 0.05); $('tdFilled').textContent = t('trips.filled', { d: nf(dst(trip.filled || 0), 1), u: u.dist });
  const xy = pathXY(samples, 300, 200, 12); track = new Map(xy?.map((p) => [p.i, p]));
  $('tdPathBox').hidden = !xy;
  if (xy) {
    drawTrack(xy);
    $('tdA').setAttribute('cx', xy[0].x); $('tdA').setAttribute('cy', xy[0].y); $('tdZ').setAttribute('cx', xy.at(-1).x); $('tdZ').setAttribute('cy', xy.at(-1).y);
    $('tdFast').textContent = `${nf(spd(45))} ${u.speed}`;
  }
  $('tdScrub').hidden = !charts.length;
  if (charts.length) { const r = $('tdAt'), v = samples.map((x) => x[1]); r.max = v.length - 1; r.value = v.indexOf(Math.max(...v)); showAt(+r.value); } // au départ : l'instant le plus rapide
  $('tdGpx').hidden = !gpx || !!ex; $('tdCsv').hidden = !samples.length || !!ex; $('tdShare').hidden = $('tdDel').hidden = !!ex;
  const del = $('tdDel'); if (del.classList.contains('arm')) { clearTimeout(del._t); del.classList.remove('arm'); del.textContent = del._lbl; } // rouvert : plus armé
  dlg.showModal(); dlg.scrollTop = 0;
}
// Tracé : un ton plus fort quand ça roule plus vite. Un morceau par palier de 9 km/h, points communs aux jonctions.
function drawTrack(xy) {
  const step = Math.ceil(xy.length / 600), pts = xy.filter((p, k) => k % step === 0 || k === xy.length - 1), parts = [];
  const lv = (p) => Math.min(4, Math.floor(p.v / 9));
  for (const p of pts) {
    const last = parts.at(-1);
    if (last && last.q === lv(p)) last.pts.push(p); else parts.push({ q: lv(p), pts: last ? [last.pts.at(-1), p] : [p] });
  }
  $('tdTrack').replaceChildren(...parts.map((x) => {
    const l = document.createElementNS(SVGNS, 'polyline'); l.setAttribute('class', 'q' + x.q); l.setAttribute('points', x.pts.map((p) => `${p.x},${p.y}`).join(' ')); return l;
  }));
}
// Un seul instant choisi (curseur, ou doigt sur une courbe) : trait sur chaque courbe, point sur le tracé, valeurs en texte.
let track = new Map();
function showAt(i) {
  const s = cur?.samples[i]; if (!s) return;
  const n = cur.samples.length - 1, u = UNITS[U()], x = n ? (i / n) * 300 : 0;
  const txt = [`${hhmm(cur.trip.start + s[0] * 1000)}`, `${nf(spd(s[1] / 10))} ${u.speed}`, s[3] == null ? '' : `${nf(s[3])} W`, s[2] == null ? '' : `${nf(s[2])} %`, s[4] == null ? '' : `${nf(s[4])} °C`].filter(Boolean).join(' · ');
  $('tdNow').textContent = txt; $('tdAt').setAttribute('aria-valuetext', txt);
  for (const l of $('tdCharts').querySelectorAll('.at')) { l.setAttribute('x1', x); l.setAttribute('x2', x); }
  const p = track.get(i), dot = $('tdDot'); dot.setAttribute('visibility', p ? 'visible' : 'hidden');
  if (p) { dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); }
}
$('tdAt').oninput = (e) => showAt(+e.target.value);
let before = 0; // instant choisi avant le geste : rendu si le doigt faisait défiler la page
const follow = (e) => {
  const svg = e.target.closest?.('.chart svg'); if (!svg || (e.type === 'pointermove' && e.pointerType === 'mouse' && !e.buttons)) return;
  if (e.type === 'pointerdown') before = +$('tdAt').value;
  const b = svg.getBoundingClientRect(), i = Math.round(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * (cur.samples.length - 1));
  $('tdAt').value = i; showAt(i);
};
$('tdCharts').addEventListener('pointerdown', follow); $('tdCharts').addEventListener('pointermove', follow);
$('tdCharts').addEventListener('pointercancel', () => { $('tdAt').value = before; showAt(before); });
$('tdClose').onclick = () => $('tripDlg').close();
$('tdGpx').onclick = () => cur?.gpx && download(`trajet-${day(cur.trip)}.gpx`, cur.gpx, 'application/gpx+xml');
$('tdCsv').onclick = () => cur && download(`trajet-${day(cur.trip)}-detail.csv`, samplesCSV(cur.trip, cur.samples, { lang, head: t('csv.samples') }), 'text/csv');
confirm2($('tdDel'), async () => { if (!cur) return; await deleteTrip(cur.trip.start); $('tripDlg').close(); after?.(); toast(t('trip.deleted')); });
$('tdShare').onclick = async () => {
  if (!cur) return;
  const name = `ix4-trajet-${day(cur.trip)}.png`, blob = await shareImage(cur.trip, cur.wh);
  if (!blob) return toast(t('trip.shareFail'));
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'iX4 Custom' }); } catch { /* partage annulé */ } } else download(name, blob, 'image/png');
};

// Image 1080×1080 à partager : stats seulement, jamais le tracé GPS (vie privée).
function shareImage(trip, wh) {
  const c = document.createElement('canvas'); c.width = c.height = 1080;
  const g = c.getContext('2d'), cs = getComputedStyle(document.body), v = (n, d) => cs.getPropertyValue(n).trim() || d, u = UNITS[U()];
  const f = (px, w = 600) => `${w} ${px}px ui-rounded, -apple-system, system-ui, "Segoe UI", Roboto, sans-serif`;
  const bg = g.createLinearGradient(0, 0, 1080, 1080); bg.addColorStop(0, v('--bg', '#000')); bg.addColorStop(1, v('--panel', '#1c1c1e'));
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
  g.fillStyle = v('--neon', '#0a84ff'); g.fillRect(0, 0, 1080, 14);
  const txt = v('--txt', '#fff'), dim = v('--dim', 'rgba(235,235,245,.6)');
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = v('--neon', '#0a84ff'); g.font = f(56, 800); g.fillText('iX4 Custom', 80, 130);
  g.fillStyle = dim; g.font = f(40, 500); g.fillText(`${new Date(trip.start).toLocaleDateString(lang, { dateStyle: 'long' })}`, 80, 195);
  g.fillStyle = txt; g.font = f(250, 700); g.fillText(nf(dst(trip.dist), 1), 80, 470);
  const w = g.measureText(nf(dst(trip.dist), 1)).width; g.fillStyle = dim; g.font = f(80, 600); g.fillText(u.dist, 100 + w, 470);
  const rows = [
    [t('trips.moving'), hm(trip.moveSec)], [t('trips.avg'), `${nf(spd(trip.avg))} ${u.speed}`],
    [t('trips.max'), `${nf(spd(trip.vmax))} ${u.speed}`], [t('trips.cons'), wh == null || trip.dist < 0.05 ? '--' : `${nf(wh / dst(trip.dist), 1)} Wh/${u.dist}`],
  ];
  rows.forEach(([k, val], i) => {
    const x = 80 + (i % 2) * 480, y = 640 + Math.floor(i / 2) * 200;
    g.fillStyle = dim; g.font = f(38, 500); g.fillText(k, x, y); g.fillStyle = txt; g.font = f(82, 700); g.fillText(val, x, y + 90);
  });
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}
