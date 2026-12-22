// Connexion Bluetooth robuste, sans DOM (testée avec un faux appareil : tests/ble.test.mjs).
// - une seule connexion GATT à la fois (jamais « GATT operation already in progress ») ;
// - une seule boucle de reconnexion, avec attente croissante 1 → 2 → 4 → 8 → 10 s, en pause si l'appli est cachée ;
// - après chaque reconnexion, service, caractéristiques et notifications sont refaits ;
// - le même écouteur est réutilisé : jamais de trame reçue en double.
import { SERVICE, NOTIFY, WRITE, makeFramer } from './protocol.js';

export const BACKOFF = [1000, 2000, 4000, 8000, 10000];

// Type d'erreur Web Bluetooth → clé de message (err.ble.*).
export function bleError(e) {
  return { NotFoundError: 'cancel', SecurityError: 'security', NetworkError: 'network', NotSupportedError: 'unsupported', InvalidStateError: 'state', NotAllowedError: 'security' }[e?.name] ?? 'other';
}

// Chien de garde : la liaison peut rester ouverte alors que plus aucune vitesse n'arrive (~3 par seconde d'habitude).
// 'stall' après 2,5 s (valeurs figées à effacer), 'restart' après 8 s (couper et refaire la liaison), 3 fois au plus sans donnée.
// Appli endormie par le téléphone : au réveil, on laisse aux trames en attente le temps d'arriver.
export const STALL_MS = 2500, RESTART_MS = 8000, RESTART_MAX = 3, SLEPT_MS = 3000;
export function makeWatch() {
  let last = null, seen = null, stalled = false, asked = false, restarts = 0;
  return {
    get stalled() { return stalled; },
    start(now) { last = seen = now; stalled = asked = false; },
    stop() { last = null; stalled = asked = false; restarts = 0; },
    /** Vitesse reçue. Renvoie true si elle met fin à un silence. */
    frame(now) { if (last == null) return false; const was = stalled; last = now; stalled = asked = false; restarts = 0; return was; },
    /** À appeler régulièrement : null, 'stall' ou 'restart' (une seule fois chacun par silence).
     *  `hold` : ne pas raccrocher maintenant (appli cachée : la reconnexion attendrait son retour à l'écran). */
    check(now, hold = false) {
      if (last == null) return null;
      if (now - seen > SLEPT_MS) last = Math.max(last, now - (stalled ? STALL_MS : 0));
      seen = now;
      if (!stalled && now - last > STALL_MS) { stalled = true; return 'stall'; }
      if (stalled && !asked && !hold && now - last > RESTART_MS && restarts < RESTART_MAX) { asked = true; restarts++; return 'restart'; }
      return null;
    },
  };
}

// onValue(u8) : trame reçue. onState(état, n) : 'wait' | 'on' | 'retry' (n = essai) | 'lost' | 'off'.
export function makeLink({ onValue, onState, sleep, visible = () => null }) {
  let device = null, writeChar = null, want = false, attaching = null, looping = null, tries = 0, framer = makeFramer();
  // Prête = liaison GATT ouverte ET caractéristique d'écriture trouvée (une attache à moitié faite est refaite).
  const connected = () => !!device?.gatt.connected && !!writeChar;
  const onChar = (e) => { const v = e.target.value; for (const f of framer(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))) onValue(f); };

  // « Déconnecter » appuyé pendant la connexion : on raccroche au lieu de passer « connecté » malgré tout.
  const stillWanted = (d) => { if (want) return; d.gatt.disconnect(); throw Object.assign(new Error('annulé'), { name: 'NotFoundError' }); };
  async function doAttach() {
    framer = makeFramer(); // nouvelle liaison : le bout d'avant ne compte plus
    const d = device, srv = await d.gatt.connect(); stillWanted(d);
    const svc = await srv.getPrimaryService(SERVICE);
    const ch = await svc.getCharacteristic(NOTIFY);
    ch.addEventListener('characteristicvaluechanged', onChar); // même fonction : le navigateur ne l'ajoute pas deux fois
    await ch.startNotifications(); // télémétrie poussée par la trottinette (~3 trames/s) : aucun polling
    const w = await svc.getCharacteristic(WRITE); stillWanted(d);
    writeChar = w;
    tries = 0; onState('on');
  }
  // Un seul essai de connexion en cours : un second appel attend le même.
  const attach = () => (attaching ??= doAttach().finally(() => { attaching = null; }));

  async function loop() {
    for (let i = 0; want && device && !connected(); i++) {
      await visible();
      if (!want) break;
      onState('retry', ++tries);
      try { await attach(); return true; } catch { await sleep(BACKOFF[Math.min(i, BACKOFF.length - 1)]); }
    }
    return connected();
  }
  function lost() { writeChar = null; if (!want) return; onState('lost'); reconnect(); } // déconnexion voulue : rien à signaler
  const reconnect = () => (looping ??= loop().finally(() => { looping = null; }));

  return {
    connected,
    get device() { return device; },
    get tries() { return tries; },
    get wanted() { return want; },
    get retrying() { return !!looping; },
    // Choisit l'appareil (sans se connecter) : reconnexion auto après rechargement.
    use(d) { if (device !== d) { device = d; d.ongattserverdisconnected = lost; } want = true; },
    // Connexion demandée par l'utilisateur : en cas d'échec, l'erreur remonte (la boucle prend le relais si besoin).
    async open(d) { this.use(d); if (connected()) return; onState('wait'); await attach(); },
    reconnect,
    // Liaison ouverte mais muette : on raccroche, la boucle de reconnexion prend le relais.
    restart() { if (!connected()) return; device.gatt.disconnect(); if (writeChar) lost(); },
    close() { want = false; writeChar = null; device?.gatt.disconnect(); onState('off'); },
    async write(u8) {
      if (!connected() || !writeChar) throw Object.assign(new Error('not linked'), { key: 'notLinked' });
      await writeChar.writeValueWithoutResponse(u8);
    },
  };
}
