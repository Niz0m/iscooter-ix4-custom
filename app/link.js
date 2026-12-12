// Liaison avec la trottinette : Bluetooth (BLE), démo, saisie manuelle. Écritures : uniquement via control.js (liste blanche + relecture).
import { $, sleep, haptic } from './util.js';
import { S, st, newTrip, ble, linked, danger, hooks } from './state.js';
import { set, toast, help } from './ui.js';
import { t } from './i18n.js';
import { SERVICE, NOTIFY, WRITE, CMD } from './protocol.js';
import { makeControl } from './control.js';
import { simWrite, simFrames } from './sim.js';
import { startGps, wakeSync } from './sensors.js';

export function setLink(state, key) { $('link').className = `pill link ${state}`; $('linkTxt').dataset.i18n = key; $('linkTxt').textContent = t(key); }
let writeChar = null, helloSent = false, wantLink = false;
let realTrip = null; // trajet réel mis de côté pendant la démo ou la saisie manuelle

async function attach() {
  setLink('wait', 'link.wait');
  const srv = await st.device.gatt.connect();
  const svc = await srv.getPrimaryService(SERVICE);
  const ch = await svc.getCharacteristic(NOTIFY);
  ch.addEventListener('characteristicvaluechanged', (e) => { const v = e.target.value; hooks.onFrame(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); });
  await ch.startNotifications(); // télémétrie poussée par la trottinette (~3 trames/s) : aucun polling
  writeChar = await svc.getCharacteristic(WRITE);
  helloSent = false;
  setLink('on', 'link.on'); onLinkChange(); startGps();
  if (writeOk()) await hello();
}
export const writeOk = () => localStorage.getItem('ix4.writeOk') === '1';
async function write(u8) {
  if (st.simTimer) return simWrite(u8);
  if (!ble() || !writeChar) throw new Error(t('err.notLinked'));
  await writeChar.writeValueWithoutResponse(u8);
}
export async function hello() { // même début de session que l'app officielle : 41 00, 30 01, puis battement de cœur chaque seconde
  if (helloSent || st.simTimer) return;
  helloSent = true;
  for (const f of CMD.hello()) await ctl.send(f);
}
setInterval(() => { if (helloSent && ble()) ctl.send(CMD.heartbeat()).catch(() => {}); }, 1000);
export const ctl = makeControl({ state: S, write, storage: localStorage, sim: () => !!st.simTimer });
const errTxt = (e) => (e.key ? t('ctl.' + e.key, { what: t('set.k.' + e.vars?.what) }) : e.message);
const TICK = { 'Préchauffage': 'ctl.warmOn', 'Moteur chaud': 'ctl.warmDone', 'Préchauffage ré-appliqué': 'ctl.warmAgain', 'Fin du Boost': 'ctl.boostEnd', 'Boost coupé (alerte)': 'ctl.boostCut', 'Extrême coupé (alerte) → Sport': 'ctl.extremeCut', 'Bridage ré-appliqué': 'ctl.bridAgain' };

export async function act(fn) {
  if (!writeOk()) { hooks.go('scooter'); return toast(t('set.gateFirst')); }
  if (!st.simTimer && !ble()) return toast(t('err.notLinked'));
  try {
    await hello();
    const o = ctl.saveOrigin(); if (o) hooks.renderOrigin(o);
    await fn();
    toast(t('set.confirmed')); haptic(20);
  } catch (e) { toast('✗ ' + errTxt(e)); }
}
setInterval(async () => {
  try {
    if ((ctl.bridage() || ctl.warmCfg().on) && ble() && writeOk()) await hello();
    const m = await ctl.tick({ danger: danger(), live: writeOk() && (ble() || !!st.simTimer) }); if (m) toast(t(TICK[m] ?? m)); } catch (e) { toast('✗ ' + errTxt(e)); }
}, 1000);

/* ---------------- connexion, reconnexion ---------------- */
const visible = () => (document.hidden ? new Promise((r) => document.addEventListener('visibilitychange', r, { once: true })) : null);
async function reconnectLoop() { // backoff 1 → 2 → 4 → 8 → 10 s ; en pause quand l'appli est en arrière-plan
  for (let wait = 1000; wantLink && st.device && !ble(); wait = Math.min(wait * 2, 10000)) {
    await visible();
    setLink('wait', 'link.retry');
    try { await attach(); return; } catch { await sleep(wait); }
  }
}
async function connect() {
  if (!navigator.bluetooth) return help('help.ble');
  const b = $('connect'); b.classList.add('busy');
  try {
    st.device ??= await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'ix4' }, { namePrefix: 'iX4' }], optionalServices: [SERVICE] });
    st.device.ongattserverdisconnected = onGattLost;
    wantLink = true;
    if (st.simTimer) stopSim();
    if (st.manualOn) toggleManual(false);
    await attach();
  } catch (e) {
    setLink('off', 'link.off');
    if (e.name !== 'NotFoundError') { toast(t('err.connect', { m: e.message })); if (wantLink) reconnectLoop(); }
  } finally { b.classList.remove('busy'); }
  startGps();
}
function onGattLost() { onLinkChange(); if (wantLink) reconnectLoop(); else setLink('off', 'link.off'); }
function disconnect() {
  if (st.simTimer) return stopSim();
  if (st.manualOn) return toggleManual(false);
  wantLink = false; st.device?.gatt.disconnect(); setLink('off', 'link.off'); onLinkChange();
}
$('connect').onclick = connect;
$('disconnect').onclick = disconnect;
// Reconnexion auto après rechargement si Chrome se souvient de l'appareil.
navigator.bluetooth?.getDevices?.().then((ds) => {
  st.device = ds.find((d) => /ix4/i.test(d.name || '')) || null;
  if (st.device) { wantLink = true; st.device.ongattserverdisconnected = onGattLost; reconnectLoop(); }
}).catch(() => {});
export function onLinkChange() {
  set('discTxt', t(st.simTimer ? 'btn.stopDemo' : st.manualOn ? 'btn.stopManual' : 'btn.disconnect'));
  if (!ble() && !st.simTimer) ctl.warmReset(); // prochaine connexion = nouveau préchauffage
  wakeSync(); hooks.render();
  if (!linked()) hooks.maybeApplyUpdate();
}

/* ---------------- démo (sans trottinette) ---------------- */
export function startSim() {
  if (ble()) return toast(t('demo.busy'));
  if (st.manualOn) toggleManual(false);
  realTrip = st.trip; st.trip = newTrip();
  const t0 = performance.now();
  st.simTimer = setInterval(() => simFrames((performance.now() - t0) / 1000).forEach((f) => hooks.onFrame(f)), 300);
  $('sim').textContent = t('btn.stopDemo'); setLink('on', 'link.demo'); hooks.go('dash'); onLinkChange();
}
function stopSim() {
  clearInterval(st.simTimer); st.simTimer = null; st.trip = realTrip ?? st.trip; realTrip = null;
  for (const k of Object.keys(S)) delete S[k];
  $('sim').textContent = t('btn.demo'); setLink('off', 'link.off'); onLinkChange();
}
$('sim').onclick = () => (st.simTimer ? stopSim() : startSim());
$('demoBtn').onclick = startSim;

/* ---------------- saisie manuelle : le tableau de bord sans Bluetooth (iPhone/Safari) ---------------- */
function toggleManual(on = !st.manualOn) {
  if (on && ble()) return toast(t('demo.busy'));
  if (on && st.simTimer) stopSim();
  st.manualOn = on; $('manual').hidden = !on;
  $('manualBtn').textContent = t(on ? 'btn.stopManual' : 'demo.manual');
  if (on) { realTrip = st.trip; st.trip = newTrip(); S.battery = +$('manBatt').value; S.speed = +$('manSpeed').value; setLink('on', 'link.manual'); }
  else { st.trip = realTrip ?? st.trip; realTrip = null; for (const k of Object.keys(S)) delete S[k]; setLink('off', 'link.off'); }
  onLinkChange();
}
$('manualBtn').onclick = () => toggleManual();
