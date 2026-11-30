// Tableau de bord + réglages iX4. Écritures : uniquement via control.js (liste blanche + relecture).
import { SERVICE, NOTIFY, WRITE, MODES, MODE_CAP, capOf, CMD, parseFrame, decodeReport, buildFrame, hex } from './protocol.js';
import { makeControl, PROFILES, BRIDAGE_KMH } from './control.js';

const $ = (id) => document.getElementById(id);
const GAUGE_MAX = 50; // km/h en bout de jauge
// shortcut: seuils prudents choisis à la main, à ajuster après de vraies sorties.
const ALERT = { tempWarn: 80, tempHot: 100, battLow: 15, voltLow: 42 };

const S = {}; // dernier état reçu (fusion des trames 0x20 et 0x21)
let trip = loadTrip();
let device = null, wantLink = false, simTimer = null, wakeLock = null;

/* ---------------- jauge ---------------- */
const ang = (v) => (225 - (270 * Math.min(v, GAUGE_MAX)) / GAUGE_MAX) * Math.PI / 180;
const pt = (v, r) => [100 + r * Math.cos(ang(v)), 100 - r * Math.sin(ang(v))];
(function drawTicks() {
  let h = '';
  for (let v = 0; v <= GAUGE_MAX; v += 2.5) {
    const maj = v % 10 === 0;
    const [x1, y1] = pt(v, maj ? 62 : 66), [x2, y2] = pt(v, 70);
    h += `<line class="${maj ? 'maj' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (maj) { const [tx, ty] = pt(v, 53); h += `<text x="${tx}" y="${ty}">${v}</text>`; }
  }
  $('ticks').innerHTML = h;
  $('battSegs').innerHTML = '<i></i>'.repeat(10);
})();

/* ---------------- rendu ---------------- */
const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '--' : v.toFixed(d));
const hms = (s) => { s = Math.floor(s); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function render() {
  const sp = S.speed ?? 0;
  $('speed').textContent = Math.round(sp);
  $('arc').style.strokeDasharray = `${(Math.min(sp, GAUGE_MAX) / GAUGE_MAX) * 100} 101`;
  $('arc').style.opacity = sp < 0.5 ? 0 : 1; // sinon les bouts arrondis dessinent des points à 0 km/h
  const cap = S.mode != null && S.vmax != null ? capOf(S.mode, S.vmax) : null; // vrai plafond (fixe sauf en Sport)
  if (cap != null) {
    const [x1, y1] = pt(cap, 74), [x2, y2] = pt(cap, 88);
    const mk = $('vmaxMark');
    mk.setAttribute('x1', x1); mk.setAttribute('y1', y1); mk.setAttribute('x2', x2); mk.setAttribute('y2', y2);
  }
  $('vmax').textContent = fmt(cap);
  $('batt').textContent = fmt(S.battery);
  document.querySelector('.batt').classList.toggle('low', S.battery != null && S.battery <= ALERT.battLow);
  [...$('battSegs').children].forEach((el, i) => el.classList.toggle('f', S.battery != null && i < Math.round(S.battery / 10)));
  $('odo').textContent = fmt(S.odo); $('tripSc').textContent = fmt(S.trip, 1);
  const m = $('mode'); m.textContent = S.mode != null ? MODES[S.mode] : '--'; m.className = `badge m${S.mode ?? ''}`;
  $('temp').textContent = fmt(S.motorTemp); $('volt').textContent = fmt(S.voltage, 1);
  $('amp').textContent = fmt(S.current, 1); $('watt').textContent = fmt(S.power);
  for (const [id, k] of [['fLight', 'light'], ['fBrake', 'brake'], ['fCruise', 'cruise'], ['fLock', 'locked'], ['fKick', 'kickStart']])
    $(id).classList.toggle('on', !!S[k]);
  $('fBrid').classList.toggle('on', ctl.bridage());
  document.body.classList.toggle('police', ctl.bridage()); // mode police : cache tout ce qui dépasse 25 km/h
  renderSettings();
  $('trip').textContent = trip.dist.toFixed(2); $('dur').textContent = hms(trip.moveSec);
  $('avg').textContent = trip.moveSec > 5 ? (trip.dist / (trip.moveSec / 3600)).toFixed(0) : '0';
  $('pV').textContent = trip.vmax.toFixed(0); $('pG').textContent = trip.gmax.toFixed(2);
  $('pT').textContent = fmt(trip.tmax); $('pB').textContent = fmt(trip.bmin); $('pW').textContent = trip.wmax.toFixed(0);
  renderAlerts();
}

const danger = () => S.motorTemp >= ALERT.tempWarn || (S.battery != null && S.battery <= ALERT.battLow)
  || (S.voltage > 0 && S.voltage < ALERT.voltLow);

function renderAlerts() {
  const a = [];
  if (S.motorTemp >= ALERT.tempHot) a.push(`🔥 Moteur très chaud (${S.motorTemp} °C) — ralentis et laisse refroidir`);
  else if (S.motorTemp >= ALERT.tempWarn) a.push(`🌡 Moteur chaud (${S.motorTemp} °C)`);
  if (S.battery != null && S.battery <= ALERT.battLow) a.push(`🔋 Batterie faible (${S.battery} %)`);
  if (S.voltage != null && S.voltage > 0 && S.voltage < ALERT.voltLow) a.push(`⚡ Tension basse (${S.voltage.toFixed(1)} V)`);
  if (S.locked) a.push('🔒 Trottinette verrouillée');
  if (badSpeed) a.push(`⚠ Vitesse illisible (${badSpeed} trames ignorées) — décodage > 25 km/h à confirmer`);
  const html = a.map((t) => `<div class="alert">${t}</div>`).join('');
  if ($('alerts').innerHTML !== html) $('alerts').innerHTML = html;
}

/* ---------------- trames ---------------- */
const rawLog = [];
const rec = { on: false, t0: 0, lines: [] };
let badSpeed = 0;
function onFrame(u8) {
  rawLog.unshift(hex(u8)); rawLog.length = Math.min(rawLog.length, 12);
  if (rec.on && rec.lines.length < 50000) rec.lines.push(`${((performance.now() - rec.t0) / 1000).toFixed(2)} ${hex(u8)}`);
  const r = decodeReport(parseFrame(u8));
  if (!r) return;
  // shortcut: décodage vitesse > 25 km/h pas encore confirmé ; une valeur absurde est ignorée au lieu de fausser trajet et pics.
  if (r.speed > 80) { delete r.speed; badSpeed++; }
  Object.assign(S, r);
  if (r.motorTemp != null) trip.tmax = Math.max(trip.tmax ?? -99, r.motorTemp);
  if (r.battery != null) trip.bmin = Math.min(trip.bmin ?? 999, r.battery);
  if (r.power != null) trip.wmax = Math.max(trip.wmax, r.power);
}

/* ---------------- trajet (calculé depuis la vitesse) ---------------- */
function newTrip() { return { start: Date.now(), dist: 0, moveSec: 0, vmax: 0, gmax: 0, tmax: null, bmin: null, wmax: 0 }; }
function loadTrip() { try { return JSON.parse(localStorage.getItem('ix4.trip')) || newTrip(); } catch { return newTrip(); } }
let lastTick = performance.now(), lastSave = 0, lastSpeed = 0;
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
  const sp = S.speed ?? 0;
  if (dt < 2) { // évite un saut si l'onglet dormait
    trip.dist += (sp * dt) / 3600;
    if (sp > 1) trip.moveSec += dt;
  }
  trip.vmax = Math.max(trip.vmax, sp);
  G.dv = (sp - lastSpeed) / Math.max(dt, 0.05); lastSpeed = sp;
  render();
  $('raw').textContent = rawLog.join('\n');
  if (now - lastSave > 5000) { localStorage.setItem('ix4.trip', JSON.stringify(trip)); lastSave = now; }
}, 250);

function trips() { try { return JSON.parse(localStorage.getItem('ix4.trips')) || []; } catch { return []; } }
function saveTrip() {
  if (trip.dist < 0.01 && trip.moveSec < 5) return toast('Trajet vide, rien à enregistrer');
  const t = { ...trip, end: Date.now(), avg: trip.moveSec ? trip.dist / (trip.moveSec / 3600) : 0 };
  localStorage.setItem('ix4.trips', JSON.stringify([t, ...trips()]));
  resetTrip(); renderTrips(); toast('Trajet enregistré');
}
function resetTrip() { trip = newTrip(); localStorage.setItem('ix4.trip', JSON.stringify(trip)); }
function renderTrips() {
  $('tripList').innerHTML = trips().map((t) => `<li class="card"><div class="k">${new Date(t.start).toLocaleString('fr-FR')}</div>
    <div class="t"><div><b>${t.dist.toFixed(2)} km</b>distance</div><div><b>${hms(t.moveSec)}</b>en mouvement</div>
    <div><b>${t.avg.toFixed(0)} km/h</b>moyenne</div><div><b>${t.vmax.toFixed(0)} km/h</b>max</div>
    <div><b>${t.gmax.toFixed(2)} G</b>max</div><div><b>${t.tmax ?? '--'} °C</b>max</div></div></li>`).join('')
    || '<p class="note">Aucun trajet enregistré.</p>';
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const COLS = ['start', 'end', 'dist', 'moveSec', 'avg', 'vmax', 'gmax', 'tmax', 'bmin', 'wmax'];
$('expCsv').onclick = () => download('trajets-ix4.csv',
  [COLS.join(';'), ...trips().map((t) => COLS.map((c) => (c === 'start' || c === 'end' ? new Date(t[c]).toISOString() : t[c] ?? '')).join(';'))].join('\n'), 'text/csv');
$('expJson').onclick = () => download('trajets-ix4.json', JSON.stringify(trips(), null, 2), 'application/json');
$('save').onclick = saveTrip;
$('reset').onclick = () => { if (confirm('Remettre le trajet en cours à zéro ?')) resetTrip(); };

/* ---------------- Bluetooth ---------------- */
function setLink(state, txt) { $('link').className = `link ${state}`; $('linkTxt').textContent = txt; }
async function attach() {
  setLink('wait', 'Connexion…');
  const srv = await device.gatt.connect();
  const svc = await srv.getPrimaryService(SERVICE);
  const ch = await svc.getCharacteristic(NOTIFY);
  ch.addEventListener('characteristicvaluechanged', (e) => {
    const v = e.target.value; onFrame(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  });
  await ch.startNotifications(); // s'abonner tout de suite (comme l'app officielle)
  writeChar = await svc.getCharacteristic(WRITE);
  helloSent = false;
  setLink('on', 'Connectée'); $('connect').textContent = 'Déconnecter';
  keepAwake();
  if (writeOk()) await hello();
}

/* ---------------- écriture ---------------- */
let writeChar = null, helloSent = false;
const writeOk = () => localStorage.getItem('ix4.writeOk') === '1';
async function write(u8) {
  if (simTimer) return simWrite(u8);
  if (!device?.gatt.connected || !writeChar) throw new Error('Trottinette non connectée');
  await writeChar.writeValueWithoutResponse(u8);
}
// Même début de session que l'app officielle : 41 00, 30 01, puis battement de cœur chaque seconde.
async function hello() {
  if (helloSent || simTimer) return;
  helloSent = true;
  for (const f of CMD.hello()) await ctl.send(f);
}
setInterval(() => { if (helloSent && device?.gatt.connected) ctl.send(CMD.heartbeat()).catch(() => {}); }, 1000);

const ctl = makeControl({ state: S, write, storage: localStorage });

async function act(fn) {
  if (!writeOk()) { document.querySelector('[data-v=v-set]').click(); return toast('Active d\'abord les réglages (en haut de la page).'); }
  if (!simTimer && !device?.gatt.connected) return toast('Connecte d\'abord la trottinette.');
  try {
    await hello();
    const o = ctl.saveOrigin(); if (o) renderOrigin(o);
    await fn();
    toast('✓ Confirmé par la trottinette');
  } catch (e) { toast('✗ ' + e.message); }
}
setInterval(async () => {
  try { const m = await ctl.tick({ danger: danger() }); if (m) toast(m); } catch (e) { toast('✗ ' + e.message); }
}, 1000);
async function reconnectLoop() {
  for (let wait = 1000; wantLink && device && !device.gatt.connected; wait = Math.min(wait * 2, 10000)) {
    setLink('wait', 'Reconnexion…');
    try { await attach(); return; } catch { await new Promise((r) => setTimeout(r, wait)); }
  }
}
async function connect() {
  if (simTimer) stopSim();
  if (device?.gatt.connected) { wantLink = false; device.gatt.disconnect(); return; }
  if (!navigator.bluetooth) return toast('Bluetooth web indisponible : ouvre la page dans Chrome (Android), en HTTPS.');
  try {
    device ??= await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'ix4' }, { namePrefix: 'iX4' }], optionalServices: [SERVICE] });
    device.ongattserverdisconnected = () => {
      $('connect').textContent = 'Connecter';
      if (wantLink) reconnectLoop(); else setLink('off', 'Déconnectée');
    };
    wantLink = true;
    await attach();
  } catch (e) {
    setLink('off', 'Déconnectée');
    if (e.name !== 'NotFoundError') { toast('Connexion impossible : ' + e.message); if (wantLink) reconnectLoop(); }
  }
  startSensors();
}
$('connect').onclick = connect;
// Reconnexion auto après rechargement si Chrome se souvient de l'appareil.
navigator.bluetooth?.getDevices?.().then((ds) => {
  device = ds.find((d) => /ix4/i.test(d.name || '')) || null;
  if (device) { wantLink = true; device.ongattserverdisconnected = () => wantLink && reconnectLoop(); reconnectLoop(); }
}).catch(() => {});

async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && (device?.gatt.connected || simTimer)) keepAwake(); });

/* ---------------- GPS ---------------- */
let gpsWatch = null;
function startGps() {
  if (gpsWatch != null || !navigator.geolocation) return;
  gpsWatch = navigator.geolocation.watchPosition((p) => {
    const ok = p.coords.accuracy < 25;
    $('gpsTag').className = `gps ${ok ? 'on' : 'off'}`;
    $('gps').textContent = p.coords.speed != null ? (p.coords.speed * 3.6).toFixed(0) : '--';
  }, () => { $('gpsTag').className = 'gps off'; }, { enableHighAccuracy: true, maximumAge: 1000 });
}

/* ---------------- Force G (capteurs du téléphone) ---------------- */
const G = { g0: null, cal: [], lat: null, fwd: null, sign: 1, corr: 0, acc: 0, brk: 0, latV: 0, dv: 0 };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mul = (a, k) => a.map((x) => x * k);
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function calibrate() { G.g0 = null; G.cal = []; G.corr = 0; toast('Calibration : ne bouge pas pendant 1 s'); }
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const v = [a.x, a.y, a.z];
  if (!G.g0) {
    G.cal.push(v);
    if (G.cal.length >= 50) { // ~1 s
      G.g0 = mul(G.cal.reduce((s, x) => s.map((y, i) => y + x[i])), 1 / G.cal.length);
      const gU = norm(G.g0);
      G.lat = norm(sub([1, 0, 0], mul(gU, gU[0]))); // axe X du téléphone, à plat par rapport à la gravité
      G.fwd = norm(cross(G.lat, gU));
      toast('Force G calibrée');
    }
    return;
  }
  const lin = sub(v, G.g0);
  const lon = (G.sign * dot(lin, G.fwd)) / 9.81, lat = dot(lin, G.lat) / 9.81;
  // Sens avant inconnu (téléphone tourné ?) : on le déduit de la vitesse de la trottinette.
  if (Math.abs(G.dv) > 2) { G.corr += Math.sign(lon) * Math.sign(G.dv); if (G.corr < -8) { G.sign *= -1; G.corr = 0; } }
  const k = 0.2; // lissage
  G.acc += k * (Math.max(lon, 0) - G.acc); G.brk += k * (Math.max(-lon, 0) - G.brk); G.latV += k * (Math.abs(lat) - G.latV);
  trip.gmax = Math.max(trip.gmax, G.acc, G.brk, G.latV);
  for (const [bar, val] of [['gAcc', G.acc], ['gBrk', G.brk], ['gLat', G.latV]]) {
    $(bar).style.width = `${Math.min(val / 1, 1) * 100}%`; $(bar + 'V').textContent = val.toFixed(2);
  }
}
let sensorsOn = false;
async function startSensors() {
  startGps();
  if (sensorsOn) return; sensorsOn = true;
  try { if (DeviceMotionEvent?.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  addEventListener('devicemotion', onMotion);
}
$('calib').onclick = () => { startSensors(); calibrate(); };

/* ---------------- simulation (sans trottinette) ---------------- */
const SIM = { mode: 3, vmax: 45, cruise: false, kick: false, light: false, lock: false };
async function simWrite(u8) { // réagit comme la vraie trottinette (vu dans le journal HCI)
  const f = parseFrame(u8); const d = f.data;
  setTimeout(() => ({ 0x36: () => (SIM.vmax = d[0]), 0x35: () => (SIM.mode = d[0]), 0x38: () => (SIM.cruise = d[0] !== 0),
    0x39: () => (SIM.kick = d[0] === 1), 0x33: () => (SIM.light = d[1] !== 0), 0x32: () => (SIM.lock = d[0] === 2) })[f.cmd]?.(), 150);
}
function simFrames(t) {
  const cyc = t % 40; // 0-12 s accélération, 12-28 croisière, 28-34 freinage, 34-40 arrêt
  let sp = cyc < 12 ? cyc * 3.2 : cyc < 28 ? 38 + 2 * Math.sin(t) : cyc < 34 ? Math.max(0, 38 - (cyc - 28) * 6.5) : 0;
  sp = SIM.lock ? 0 : Math.min(sp, capOf(SIM.mode, SIM.vmax));
  const amps = cyc < 12 ? 14 : cyc < 28 ? 7 : 0.2, volt = 51.9 - amps * 0.06, pw = volt * amps;
  const s10 = Math.round(sp * 10), v100 = Math.round(volt * 100), a100 = Math.round(amps * 100), p10 = Math.round(pw * 10);
  const brake = cyc >= 28 && cyc < 34 ? 0x08 : 0;
  return [
    buildFrame(0x20, 0x03, [SIM.light ? 0x18 : 0, brake | (SIM.lock ? 0x20 : 0), 0, 83 - Math.floor(t / 60), s10 & 255, 0x93, 0, SIM.vmax, s10 >> 8, 0,
      SIM.mode | (SIM.lock ? 0x10 : 0), (SIM.cruise ? 0x40 : 0) | (SIM.kick ? 0x80 : 0), 0x20, 0x20, 0x20, 2, 3, 0x0d]),
    buildFrame(0x21, 0x03, [p10 & 255, p10 >> 8, v100 & 255, v100 >> 8, a100 & 255, a100 >> 8, Math.floor(t / 10), 0, 0x9a, 0x02, 0, 0, 0, 0, 25 + Math.floor(t / 20), 0x0f, 3, 0x0d]),
  ];
}
function stopSim() { clearInterval(simTimer); simTimer = null; $('sim').textContent = 'Démarrer la simulation'; setLink('off', 'Déconnectée'); }
$('sim').onclick = () => {
  if (simTimer) return stopSim();
  const t0 = performance.now();
  simTimer = setInterval(() => simFrames((performance.now() - t0) / 1000).forEach(onFrame), 300);
  $('sim').textContent = 'Arrêter la simulation'; setLink('on', 'Simulation'); keepAwake();
};

/* ---------------- enregistreur de trames (pour l'analyse) ---------------- */
$('recBtn').onclick = () => {
  if (!rec.on) { Object.assign(rec, { on: true, t0: performance.now(), lines: [] }); $('recBtn').textContent = '⏺ Arrêter l\'enregistrement'; return; }
  rec.on = false; $('recBtn').textContent = 'Enregistrer les trames';
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  download(`trames-ix4-${stamp}.txt`, rec.lines.join('\n'), 'text/plain');
  toast(`${rec.lines.length} trames exportées`);
};

/* ---------------- réglages (UI) ---------------- */
const customs = () => { try { return JSON.parse(localStorage.getItem('ix4.custom')) || []; } catch { return []; } };
const matches = (p) => p.mode === S.mode && (p.mode !== 3 || Math.min(p.vmax, ctl.bridage() ? BRIDAGE_KMH : 99) === S.vmax)
  && p.cruise === S.cruise && p.kickStart === S.kickStart;
const desc = (p) => `${MODES[p.mode]} · ${capOf(p.mode, p.vmax)} km/h · ${p.cruise ? 'régul.' : 'sans régul.'} · ${p.kickStart ? 'élan' : 'départ arrêté'}`;

function buildSettings() {
  $('profiles').innerHTML = Object.entries(PROFILES).map(([k, p]) =>
    `<button class="prof${p.risky ? ' risky' : ''}" data-p="${k}" title="${p.why}"><b>${p.name}</b><small>${desc(p)}</small><small>${p.why}</small></button>`).join('');
  $('profiles').querySelectorAll('.prof').forEach((b) => b.onclick = () => {
    const p = PROFILES[b.dataset.p];
    if (p.risky && !confirm(`${p.name} : ${p.vmax} km/h. Casque, gants, route dégagée ?`)) return;
    act(() => ctl.apply({ ...p, key: b.dataset.p }, { danger: danger() }));
  });
  $('modeBtns').innerHTML = MODES.map((m, i) => `<button data-m="${i}">${m}<br><small>${MODE_CAP[i] ?? 'réglable'}${MODE_CAP[i] ? ' km/h' : ''}</small></button>`).join('');
  $('modeBtns').querySelectorAll('button').forEach((b) => b.onclick = () => act(() => ctl.setOne('mode', +b.dataset.m)));
  document.querySelectorAll('.tg').forEach((b) => b.onclick = () => {
    const k = b.dataset.k, cur = k === 'lock' ? S.locked : S[k];
    if (cur == null) return toast('État inconnu : attends la télémétrie');
    act(() => ctl.setOne(k, !cur));
  });
  renderCustoms();
  const o = ctl.origin(); if (o) renderOrigin(o);
  $('gate').hidden = writeOk();
}
function renderCustoms() {
  $('customList').innerHTML = customs().map((p, i) =>
    `<li><button class="btn" data-a="${i}"><b>${p.name}</b> <small>${desc(p)}</small></button><button class="btn ghost" data-d="${i}" style="flex:0 0 56px">✕</button></li>`).join('');
  $('customList').querySelectorAll('[data-a]').forEach((b) => b.onclick = () => act(() => ctl.apply(customs()[+b.dataset.a], { danger: danger() })));
  $('customList').querySelectorAll('[data-d]').forEach((b) => b.onclick = () => {
    const c = customs(); if (!confirm(`Supprimer « ${c[+b.dataset.d].name} » ?`)) return;
    c.splice(+b.dataset.d, 1); localStorage.setItem('ix4.custom', JSON.stringify(c)); renderCustoms();
  });
}
const renderOrigin = (o) => { $('originTxt').textContent = desc(o); };

function renderSettings() {
  $('profiles').querySelectorAll('.prof').forEach((b) => b.classList.toggle('on', matches(PROFILES[b.dataset.p])));
  $('modeBtns').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.m === S.mode));
  document.querySelectorAll('.tg').forEach((b) => b.classList.toggle('on', !!(b.dataset.k === 'lock' ? S.locked : S[b.dataset.k])));
  $('vmaxIn').max = ctl.bridage() ? BRIDAGE_KMH : 45;
  const left = ctl.boost.end ? Math.max(0, Math.ceil((ctl.boost.end - Date.now()) / 1000)) : 0;
  for (const id of ['boostBtn', 'boostDash']) {
    $(id).classList.toggle('on', !!left); $(id).textContent = left ? `BOOST ${left}s — stop` : 'BOOST';
    $(id).disabled = !left && (ctl.bridage() || danger());
  }
}

$('gateOk').onclick = () => { localStorage.setItem('ix4.writeOk', '1'); $('gate').hidden = true; toast('Réglages activés. Un réglage à la fois, roue levée.'); };
$('vmaxIn').oninput = () => { $('vmaxOut').textContent = $('vmaxIn').value; };
$('vmaxApply').onclick = () => act(() => ctl.setOne('vmax', +$('vmaxIn').value));
const boostClick = () => (ctl.boost.end ? act(() => ctl.stopBoost()) : act(() => ctl.startBoost(+$('boostSec').value, { danger: danger() })));
$('boostBtn').onclick = boostClick; $('boostDash').onclick = boostClick;
$('customSave').onclick = () => {
  const name = $('customName').value.trim();
  if (!name || S.vmax == null) return toast(name ? 'Attends la télémétrie' : 'Donne un nom');
  const p = { name, ...ctl.snapshot() };
  localStorage.setItem('ix4.custom', JSON.stringify([...customs(), p])); $('customName').value = ''; renderCustoms(); toast(`« ${name} » enregistré`);
};
$('originBtn').onclick = () => { const o = ctl.origin(); if (!o) return toast('Rien à restaurer'); act(() => ctl.apply(o)); };

// Mode police (bridage 25 km/h) : appui long (1,5 s) sur la jauge. Discret : un petit point, Extrême/Boost cachés.
let pressT = null;
$('gauge').addEventListener('pointerdown', () => {
  pressT = setTimeout(() => {
    try { navigator.vibrate?.(80); } catch {}
    if (!ctl.bridage()) act(() => ctl.setBridage(true));
    else if (confirm('Quitter le mode police ?')) { ctl.setBridage(false); toast('Mode police levé (la vitesse ne remonte pas toute seule)'); }
  }, 1500);
});
$('gauge').addEventListener('contextmenu', (e) => e.preventDefault());
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('gauge').addEventListener(ev, () => clearTimeout(pressT));
buildSettings();

/* ---------------- divers ---------------- */
function toast(msg) {
  const d = document.createElement('div'); d.className = 'alert'; d.style.animation = 'none'; d.textContent = msg;
  Object.assign(d.style, { position: 'fixed', left: '12px', right: '12px', bottom: '84px', zIndex: 40, background: '#0a1630', borderColor: 'var(--neon)', color: 'var(--txt)' });
  document.body.append(d); setTimeout(() => d.remove(), 3000);
}
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('.tabs button, .view').forEach((el) => el.classList.remove('on'));
  b.classList.add('on'); $(b.dataset.v).classList.add('on');
  if (b.dataset.v === 'v-trips') renderTrips();
});
const tickClock = () => { $('clock').textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
tickClock(); setInterval(tickClock, 10000);
setTimeout(() => $('splash').classList.add('gone'), 1300);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Bouton « Installer » : Chrome propose l'installation, on l'affiche en gros au lieu du menu ⋮.
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('installBtn').hidden = false; });
addEventListener('appinstalled', () => { $('installBtn').hidden = true; toast('Appli installée : ouvre-la depuis l\'écran d\'accueil'); });
$('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('installBtn').hidden = true; };
const APP_VERSION = '2026-11-30.10'; // à changer à chaque publication
$('appVer').textContent = APP_VERSION;
$('updBtn').onclick = async () => {
  if (!navigator.onLine) return toast('Pas de réseau : mise à jour impossible pour l\'instant');
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
  location.reload();
};
