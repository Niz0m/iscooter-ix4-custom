// Liaison avec la trottinette : Bluetooth (BLE), démo, saisie manuelle. Écritures : uniquement via control.js (liste blanche + relecture).
import { $, sleep, haptic, unlockAudio } from './util.js';
import { S, st, newTrip, cons, ble, linked, danger, hooks } from './state.js';
import { set, toast, help, say } from './ui.js';
import { t } from './i18n.js';
import { SERVICE, CMD } from './protocol.js';
import { makeLink, makeWatch, bleError } from './ble.js';
import { makeControl } from './control.js';
import { simWrite, simFrames } from './sim.js';
import { startGps, stopGps, wakeSync } from './sensors.js';

export function setLink(state, key, vars) {
  $('link').className = `pill link ${state}`;
  const el = $('linkTxt'); if (vars) delete el.dataset.i18n; else el.dataset.i18n = key; // texte avec nombre : pas retraduit tel quel
  el.textContent = t(key, vars);
}
let helloSent = false, lostAt = 0;
let aside = null; // trajet réel et ses mesures, mis de côté pendant la démo ou la saisie manuelle
const setAside = () => { aside = { trip: st.trip, samples: st.samples }; st.trip = newTrip(); st.samples = []; hooks.forgetRun(); };
const putBack = () => { if (aside) Object.assign(st, aside); aside = null; hooks.forgetRun(); }; // chrono et double appui inventés : oubliés aussi
const fakeOn = () => !!st.simTimer || st.manualOn; // démo ou saisie manuelle : son nom reste affiché pendant une reconnexion
const idle = () => (link.wanted ? setLink('wait', 'link.wait') : setLink('off', 'link.off'));
let realStats = null; // consommation et dernier chrono réels : la démo ne doit pas fausser l'autonomie
const visible = () => (document.hidden ? new Promise((r) => document.addEventListener('visibilitychange', r, { once: true })) : null);

// Liaison ouverte mais muette : vitesse effacée (jamais une vitesse fausse à l'écran), puis liaison refaite.
const watch = makeWatch();
let wasRiding = false; // on roulait quand la trottinette s'est tue
/** Vitesse reçue (telemetry.js) : la trottinette parle. */
export function alive(now) {
  if (late(beatAt, now)) beat(now);
  if (late(tickAt, now)) safety(now);
  if (ble() && !st.simTimer && watch.frame(now)) { st.stalled = false; wasRiding = false; setLink('on', 'link.on'); hooks.render(); }
}
const forgetLive = () => { for (const k of ['speed', 'power', 'current']) delete S[k]; };
setInterval(() => {
  const w = ble() ? watch.check(performance.now(), document.hidden) : null;
  if (w === 'stall') { wasRiding = (S.speed ?? 0) > 3; st.stalled = true; forgetLive(); setLink('wait', 'link.stall'); hooks.render(); }
  else if (w === 'restart') link.restart();
}, 500);

// Connexion Bluetooth (ble.js) : une seule connexion à la fois, reconnexion 1 → 2 → 4 → 8 → 10 s, en pause si l'appli est cachée.
export const link = makeLink({
  onValue: (u8) => hooks.onFrame(u8),
  sleep, visible,
  onState(s, n) {
    if (s === 'on') {
      // La vraie trottinette revient (reconnexion automatique) : la démo s'arrête avant, rien d'elle n'entre dans le trajet ou les records.
      if (st.simTimer) stopSim();
      if (st.manualOn) toggleManual(false);
      // Réglages d'avant la coupure oubliés : ils ont pu changer sur la trottinette, et la relecture doit être fraîche.
      for (const k of ['mode', 'vmax', 'cruise', 'kickStart', 'light', 'locked', 'speedMax', 'speedMin', 'motorTemp']) delete S[k];
      watch.start(performance.now()); st.stalled = false;
      helloSent = false; setLink('on', 'link.on'); onLinkChange(); startGps();
      if (writeOk()) hello().catch(() => {}); // même début de session que l'app officielle
      if (lostAt) { toast(t('link.back')); lostAt = 0; }
    } else if ((s === 'wait' || s === 'retry') && fakeOn()) return;
    else if (s === 'wait') setLink('wait', 'link.wait');
    else if (s === 'retry') { if (n > 1) setLink('wait', 'link.retryN', { n }); else setLink('wait', 'link.retry'); }
    else if (s === 'lost') onLost();
    else { watch.stop(); st.stalled = false; wasRiding = false; setLink('off', 'link.off'); stopGps(); }
  },
});
st.link = link;
// Liaison perdue : valeurs figées effacées (jamais une vitesse fausse à l'écran) ; en roulant, vibration + bip + message.
function onLost() {
  const riding = wasRiding || (S.speed ?? 0) > 3; wasRiding = false; st.stalled = false;
  forgetLive(); lostAt = Date.now();
  if (riding) say(t('link.lostRiding'), { strong: true });
  onLinkChange();
}

export const writeOk = () => localStorage.getItem('ix4.writeOk') === '1';
async function write(u8) {
  if (st.simTimer) return simWrite(u8);
  try { await link.write(u8); } catch (e) { throw e.key === 'notLinked' ? new Error(t('err.notLinked')) : e; }
}
export async function hello() { // même début de session que l'app officielle : 41 00, 30 01, puis battement de cœur chaque seconde
  if (helloSent || st.simTimer) return;
  helloSent = true;
  try { for (const f of CMD.hello()) await ctl.send(f); } catch (e) { helloSent = false; throw e; } // réessayé au prochain réglage
  readLimits().catch(() => {});
}
// Bornes de vitesse (lecture 62) : 6-25 si bridée sur la trottinette (plafonds des modes réduits).
// La trottinette ne répond pas toujours (l'app officielle l'envoie 3 fois) : jusqu'à 3 essais, 1 s d'écart.
// Les bornes connues restent valables jusqu'à la réponse ; une nouvelle lecture remplace celle en cours.
let limRun = 0;
export async function readLimits() {
  const run = ++limRun, t0 = performance.now();
  for (let i = 0; i < 3 && run === limRun && !(st.limitsAt >= t0) && ble(); i++) { await ctl.send(CMD.limits()); await sleep(1000); }
}
// Écran éteint : le téléphone ralentit les minuteurs (jusqu'à 1 par minute), pas les trames. `late` : elles prennent le relais (alive),
// sinon un Boost durerait trop longtemps et le battement de cœur s'arrêterait.
let beatAt = 0, tickAt = 0;
const late = (at, now) => now - at > 1500;
function beat(now = performance.now()) { beatAt = now; if (helloSent && ble()) ctl.send(CMD.heartbeat()).catch(() => {}); }
setInterval(beat, 1000);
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
async function safety(now = performance.now()) {
  tickAt = now;
  try {
    if ((ctl.bridage() || ctl.warmCfg().on) && ble() && writeOk()) await hello();
    const m = await ctl.tick({ danger: danger(), live: writeOk() && (ble() || !!st.simTimer), fresh: S.speed != null }); if (m) toast(t(TICK[m] ?? m)); } catch (e) { toast('✗ ' + errTxt(e)); }
}
setInterval(safety, 1000);

/* ---------------- connexion ---------------- */
const bleOff = async () => (await navigator.bluetooth.getAvailability?.().catch(() => true)) === false;
async function connect() {
  if (!navigator.bluetooth) return help('help.ble');
  unlockAudio(); // geste de l'utilisateur : le bip d'alerte pourra sonner
  const b = $('connect'); b.classList.add('busy');
  try {
    // Pas d'attente avant le choix de l'appareil : le navigateur exige un geste récent.
    const d = link.device ?? await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'ix4' }, { namePrefix: 'iX4' }], optionalServices: [SERVICE] });
    if (st.simTimer) stopSim();
    if (st.manualOn) toggleManual(false);
    await link.open(d);
  } catch (e) {
    const k = bleError(e);
    if (k === 'cancel') { if (await bleOff()) toast(t('err.ble.off')); } // choix annulé : rien à dire, sauf Bluetooth éteint
    else toast(t('err.ble.' + k, { m: e.message }));
    if (link.wanted && k !== 'cancel') link.reconnect(); else if (!ble()) setLink('off', 'link.off');
  } finally { b.classList.remove('busy'); }
}
async function disconnect() {
  if (st.simTimer) return stopSim();
  if (st.manualOn) return toggleManual(false);
  if (ctl.boost.end && ble() && writeOk()) { // jamais laisser la trottinette en Sport 45 : on défait le Boost avant de couper (4 s au plus)
    const b = $('disconnect'); b.classList.add('busy');
    const undo = async () => { for (const t0 = Date.now(); ctl.boost.end && ble() && Date.now() - t0 < 4000;) await ctl.stopBoost().catch(() => sleep(200)); }; // réglage en cours : on réessaie
    await Promise.race([undo(), sleep(4000)]); // raté : repris à la prochaine connexion
    b.classList.remove('busy');
  }
  link.close();
  forgetLive(); // jamais une vitesse figée à la reconnexion
  onLinkChange();
}
$('connect').onclick = connect;
$('disconnect').onclick = disconnect;
addEventListener('pointerdown', unlockAudio, { once: true });
// Reconnexion auto après rechargement si Chrome se souvient de l'appareil.
navigator.bluetooth?.getDevices?.().then((ds) => {
  const d = ds.find((x) => /ix4/i.test(x.name || ''));
  if (d) { link.use(d); link.reconnect(); }
}).catch(() => {});
// Bluetooth rallumé : on reprend tout de suite.
navigator.bluetooth?.addEventListener?.('availabilitychanged', (e) => { if (e.value && link.wanted && !ble()) link.reconnect(); });
export function onLinkChange() {
  set('discTxt', t(st.simTimer ? 'btn.stopDemo' : st.manualOn ? 'btn.stopManual' : 'btn.disconnect'));
  if (!ble() && !st.simTimer && !link.wanted) ctl.warmReset(); // prochaine connexion = nouveau préchauffage ; petite coupure : on continue
  wakeSync(); hooks.render();
  if (!linked()) hooks.maybeApplyUpdate();
}

/* ---------------- démo (sans trottinette) ---------------- */
export function startSim() {
  if (ble()) return toast(t('demo.busy'));
  if (st.manualOn) toggleManual(false);
  setAside(); ctl.forget(true);
  realStats = { cons: { ...cons.s }, chronoLast: st.chronoLast, chronoZero: st.chronoZero };
  const t0 = performance.now();
  st.simTimer = setInterval(() => simFrames((performance.now() - t0) / 1000).forEach((f) => hooks.onFrame(f)), 300);
  $('sim').textContent = t('btn.stopDemo'); setLink('on', 'link.demo'); hooks.go('dash'); onLinkChange();
}
function stopSim() {
  clearInterval(st.simTimer); st.simTimer = null; putBack(); ctl.forget();
  if (realStats) { Object.assign(cons.s, realStats.cons); st.chronoLast = realStats.chronoLast; st.chronoZero = realStats.chronoZero; realStats = null; }
  for (const k of Object.keys(S)) delete S[k];
  $('sim').textContent = t('btn.demo'); idle(); onLinkChange();
}
$('sim').onclick = () => (st.simTimer ? stopSim() : startSim());
$('demoBtn').onclick = startSim;

/* ---------------- saisie manuelle : le tableau de bord sans Bluetooth (iPhone/Safari) ---------------- */
function toggleManual(on = !st.manualOn) {
  if (on && ble()) return toast(t('demo.busy'));
  if (on && st.simTimer) stopSim();
  st.manualOn = on; $('manual').hidden = !on;
  $('manualBtn').textContent = t(on ? 'btn.stopManual' : 'demo.manual');
  if (on) { setAside(); S.battery = +$('manBatt').value; S.speed = +$('manSpeed').value; setLink('on', 'link.manual'); }
  else { putBack(); for (const k of Object.keys(S)) delete S[k]; idle(); }
  onLinkChange();
}
$('manualBtn').onclick = () => toggleManual();
