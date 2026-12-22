// Réglages de la trottinette : profils, Boost, bridage. Sans DOM (testé dans Node).
// Chaque écriture est VÉRIFIÉE en relisant la télémétrie ; sinon erreur et arrêt de la séquence.
import { CMD, CONFIRM, VMAX_MAX, capOf } from './protocol.js';

export const BRIDAGE_KMH = 25;
// En roulant doucement (≤ 20 km/h), tous les réglages restent permis ; au-dessus, seulement réduire la vitesse.
export const SLOW_KMH = 20;
// Verrou : seulement à l'arrêt (la roue se bloque). Déverrouiller reste toujours permis.
export const LOCK_KMH = 3;
// Préchauffage : ÉCO (25 km/h, accélération douce) tant que le moteur est sous WARM_C ; ensuite le profil choisi.
// Sécurité : si la sonde ne monte pas (hiver), le profil est appliqué au bout de 10 min quand même.
export const WARM_C = 30, WARM_MAX_MS = 10 * 60e3;
// Liaison perdue plus longtemps que ça : c'est une nouvelle sortie, le préchauffage recommence.
export const WARM_GAP_MS = 30 * 60e3;
// Erreurs : message FR (tests) + clé stable pour la traduction dans l'app.
const fail = (key, msg, vars) => Object.assign(new Error(msg), { key, vars });
const LABEL = { vmax: 'Vitesse max', mode: 'Mode', cruise: 'Régulateur', kickStart: 'Démarrage', light: 'Phare', lock: 'Verrou' };

// Ce que l'iX4 permet VRAIMENT : mode (plafond fixe 15/25/35, ou Sport = vitesse max 1-45), régulateur, démarrage avec élan.
// Pas de courant max ni de rampe en BLE : le mode règle aussi la nervosité (Sport le plus vif, Marche/Éco les plus doux).
// `vmax` ne joue qu'en Sport ; on le règle quand même dans Pluie pour qu'un appui sur le bouton Sport reste prudent.
export const PROFILES = {
  pluie: { name: 'Pluie', mode: 0, vmax: 15, cruise: false, kickStart: true,
    why: 'Mode MARCHE : 15 km/h fixés par la trottinette et l\'accélération la plus douce. Démarrage avec élan (pas de patinage), pas de régulateur.' },
  eco: { name: 'Éco', mode: 1, cruise: true, kickStart: false,
    why: 'Mode ÉCO : 25 km/h fixes, accélération douce, régulateur pour une vitesse stable = meilleure autonomie.' },
  sport: { name: 'Sport', mode: 3, vmax: 40, cruise: true, kickStart: false,
    why: 'Mode SPORT (accélération la plus vive) bridé à 40 km/h, au-dessus du mode Race (35).' },
  extreme: { name: 'Extrême', mode: 3, vmax: VMAX_MAX, cruise: false, kickStart: false, risky: true,
    why: `Tout ce que l'iX4 accepte : SPORT + ${VMAX_MAX} km/h. Régulateur coupé pour garder la main. Coupé auto si alerte.` },
};
const KEYS = ['mode', 'vmax', 'cruise', 'kickStart']; // ordre d'envoi : le mode d'abord (peut toucher la vitesse)
// Vers Sport : la vitesse max d'abord (elle ne joue qu'en Sport) → jamais de plafond trop haut entre les deux écritures.
const KEYS_SPORT = ['vmax', 'mode', 'cruise', 'kickStart'];

export function makeControl({ state, write, storage, sim = () => false, delay = (ms) => new Promise((r) => setTimeout(r, ms)), timeout = 3000 }) {
  let queue = Promise.resolve();
  // Démo commencée ou quittée : `era` change, et un réglage encore en cours s'arrête là. Il ne finit jamais sur l'autre trottinette.
  let era = 0;
  const same = (e) => { if (e !== era) throw fail('demoEnd', 'Démo terminée : réglage abandonné'); };
  const send = (frame, e = era) => (queue = queue.catch(() => {}).then(() => { same(e); return write(frame); }));
  const get = (k, d) => { try { return JSON.parse(storage.getItem('ix4.' + k)) ?? d; } catch { return d; } };
  const put = (k, v) => storage.setItem('ix4.' + k, JSON.stringify(v));
  // Démo : rien de ce qui décrit la VRAIE trottinette (origine, profil actif, Boost à défaire) n'est lu ni écrit.
  const keep = (k, v) => { if (!sim()) put(k, v); };
  let simActive = null;
  const active = () => (sim() ? simActive : get('active', null));
  const setActive = (k) => { if (sim()) simActive = k; else put('active', k); };
  const moving = () => !sim() && (state.speed ?? Infinity) > SLOW_KMH; // démo : rien de réel, tout est permis
  // Vitesse inconnue (trottinette muette, liaison à peine ouverte) : comme en roulant, on ne fait que baisser.
  const blind = () => !sim() && state.speed == null;
  const refuse = (key, msg) => (blind() ? fail('waitData', 'Attends que la trottinette envoie ses données') : fail(key, msg));
  const boost = { end: 0, saved: null, doubt: false }; // doubt : départ raté, on ne sait pas ce que la trottinette a pris
  // off → warming → done (remis à off à la déconnexion). choice : réglage fait par le pilote pendant la chauffe.
  const warm = { phase: 'off', since: 0, seen: 0, choice: null };
  let realWarm = null;
  const warmCfg = () => ({ on: false, profile: 'sport', ...get('warmup', {}) });
  let busy = false;

  async function waitFor(fn) {
    for (const t0 = Date.now(); Date.now() - t0 < timeout; await delay(100)) if (fn()) return true;
    return fn();
  }
  async function set(key, value, force = false) { // force : envoyé même si l'état lu dit que c'est déjà bon (il peut être en retard)
    if (!force && CONFIRM[key](state, value)) return;
    const e = era;
    await send(CMD[key](value)); // CMD lève une erreur si la valeur est hors liste blanche
    const ok = await waitFor(() => e !== era || CONFIRM[key](state, value));
    same(e);
    if (!ok) throw fail('notConfirmed', `${LABEL[key]} : non confirmé par la trottinette`, { what: key });
  }
  const bridage = () => get('bridage', false);
  // Bridé : Race (35 fixe) interdit → Éco ; vitesse max ≤ 25 pour que le bouton Sport reste à 25.
  // Vitesse max permise par la trottinette (lecture 62) : 25 si bridée sur la trottinette, 45 sinon.
  const top = () => state.speedMax ?? VMAX_MAX;
  const fit = (p) => (p.vmax == null || p.vmax <= top() ? p : { ...p, vmax: top() });
  // Race interdit seulement s'il dépasse 25 (35 normalement ; 15 si la trottinette est bridée sur elle-même).
  const raceOver = () => capOf(2, null, top()) > BRIDAGE_KMH;
  const clamp = (p) => fit(!bridage() ? p
    : { ...p, mode: p.mode === 2 && raceOver() ? 1 : p.mode, vmax: Math.min(p.vmax ?? state.vmax ?? BRIDAGE_KMH, BRIDAGE_KMH) });
  const capNow = () => capOf(state.mode, state.vmax, top());
  const capFor = (p) => capOf(p.mode ?? state.mode, p.vmax ?? state.vmax, top());
  const bridageBroken = () => state.vmax > BRIDAGE_KMH || (state.mode === 2 && raceOver());
  async function run(fn) {
    if (busy) throw fail('busy', 'Un réglage est déjà en cours');
    busy = true;
    try { return await fn(); } finally { busy = false; }
  }
  // Réglage choisi pendant un Boost : il compte. Le Boost finit au prochain `tick`, qui remet le reste d'avant sans écraser ce choix.
  function duringBoost(p) {
    if (!boost.end) return;
    for (const k of ['mode', 'vmax', 'kickStart']) if (p[k] != null) boost.saved = { ...boost.saved, [k]: p[k] };
    keep('boost', boost.saved);
    if (p.mode != null || p.vmax != null) boost.end = 1;
  }
  // Choix fait dans l'appli pendant la chauffe, noté avant l'envoi : plus lent que le profil prévu, c'est lui qui restera.
  function duringWarm(p) {
    if (warm.phase !== 'warming' || (p.mode == null && p.vmax == null)) return;
    warm.choice = { ...(p.mode != null && p.vmax != null ? null : warm.choice) };
    for (const k of ['mode', 'vmax']) if (p[k] != null) warm.choice[k] = p[k];
    keep('warmChoice', { ...warm.choice, at: Date.now() }); // appli rechargée pendant la chauffe : le choix reste
  }
  // Profil prévu une fois chaud, jamais plus rapide que ce que le pilote a choisi entre-temps.
  function afterWarm(key) {
    const p = clamp({ ...(PROFILES[key] ?? PROFILES.sport) }), c = warm.choice && clamp(warm.choice);
    if (c?.mode != null && capFor(c) < capFor(p)) return { p: { mode: c.mode, vmax: c.vmax }, mine: true };
    if (c?.vmax < p.vmax && c.mode == null) p.vmax = c.vmax;
    return { p, mine: false };
  }
  // Appli fermée ou rechargée en plein Boost : la trottinette est restée en Sport 45. On reprend le retour aux réglages,
  // seulement s'il ne fait pas monter le plafond (sinon les réglages ont été changés entre-temps : on oublie).
  function resumeBoost() {
    if (boost.end || sim()) return;
    const saved = get('boost', null);
    if (!saved || state.mode == null || state.vmax == null) return;
    // Bouton passé sur un mode plus lent : la vitesse max reste à défaire, sinon le bouton Sport donnerait 45 (stopBoost garde le mode lent).
    if (capFor(saved) <= capNow() || (state.mode !== 3 && saved.vmax < state.vmax)) { boost.saved = saved; boost.end = 1; } else put('boost', null);
  }
  async function applyRaw(p, force) { const e = era; for (const k of (p.mode === 3 ? KEYS_SPORT : KEYS)) if (p[k] != null) { same(e); await set(k, p[k], force); } }

  return {
    send, set, moving, bridage, clamp, boost, warm, warmCfg,
    setWarmup(cfg) { put('warmup', cfg); if (!cfg.on) warm.phase = 'off'; },
    warmReset() { warm.phase = 'off'; },
    /** Début ou fin de démo : l'état en mémoire ne passe jamais de la démo à la vraie trottinette (ni l'inverse). */
    forget(starting = false) {
      era++; boost.end = 0; boost.saved = null; boost.doubt = false; simActive = null;
      if (starting) realWarm = { ...warm }; // préchauffage réel mis de côté pendant la démo
      Object.assign(warm, starting ? { phase: 'off', choice: null } : realWarm ?? { phase: 'off' });
      if (!starting) realWarm = null;
    },
    snapshot: () => ({ mode: state.mode, vmax: state.vmax, cruise: state.cruise, kickStart: state.kickStart }),
    /** Sauvegarde les réglages d'origine (une seule fois). */
    saveOrigin() { if (!sim() && !get('origin', null) && state.vmax != null && state.mode != null) put('origin', this.snapshot()); return get('origin', null); },
    origin: () => get('origin', null),

    /** Applique un profil. `danger` = alerte en cours (température, batterie…). */
    apply(p, { danger = false } = {}) {
      return run(async () => {
        if (p.risky && danger) throw fail('extremeBlocked', 'Alerte en cours : Extrême bloqué');
        p = clamp(p);
        if (moving()) {
          if (!(capFor(p) <= capNow())) throw refuse('onlyLower', 'En roulant, on ne peut que réduire la vitesse (sauf Boost)');
          p = { mode: p.mode, vmax: p.vmax }; // démarrage/régulateur : seulement à l'arrêt
        }
        duringWarm(p);
        await applyRaw(p);
        duringBoost(p);
        setActive(p.key ?? null);
      });
    },

    /** Un seul réglage manuel (à l'arrêt, sauf phare et baisse de vitesse). */
    setOne(key, value) {
      return run(async () => {
        if (key === 'vmax' && bridage() && value > BRIDAGE_KMH) throw fail('bridMax', `Bridé : ${BRIDAGE_KMH} km/h max`);
        if (key === 'vmax' && value > top()) throw fail('scootMax', 'Bridée sur la trottinette : vitesse max plus basse');
        if (key === 'mode' && bridage() && value === 2 && raceOver()) throw fail('bridRace', 'Bridé : Race (35 km/h) interdit');
        const lowering = (key === 'vmax' || key === 'mode') && capFor({ [key]: value }) <= capNow();
        if (moving() && key !== 'light' && !lowering) throw refuse('stopFirst', 'Ralentis sous 20 km/h pour changer ce réglage');
        if (key === 'lock' && value && !sim() && (state.speed ?? 0) > LOCK_KMH) throw fail('lockStop', 'Arrête-toi avant de verrouiller');
        duringWarm({ [key]: value });
        await set(key, value);
        duringBoost({ [key]: value });
        setActive(null);
      });
    },

    startBoost(sec, { danger = false } = {}) {
      return run(async () => {
        if (bridage()) throw fail('bridBoost', 'Bridage actif : Boost interdit');
        if (danger) throw fail('alertBoost', 'Alerte en cours : Boost interdit');
        if (warm.phase === 'warming') throw fail('warmBoost', 'Préchauffage en cours : Boost interdit');
        if (boost.end) return;
        // Sans les réglages actuels, impossible de les remettre à la fin : pas de Boost.
        if (blind() || state.mode == null || state.vmax == null) throw fail('waitData', 'Attends que la trottinette envoie ses données');
        boost.saved = { mode: state.mode, vmax: state.vmax, kickStart: state.kickStart };
        keep('boost', boost.saved); // sur le téléphone aussi : survit à une appli fermée en plein Boost
        // Plein potentiel BLE : SPORT + 45 km/h + démarrage à zéro (l'élan n'agit qu'au départ, sans risque en roulant).
        boost.end = Date.now() + sec * 1000;
        // Échec à mi-chemin (trottinette déjà en Sport ?) : Boost marqué fini → `tick` remet les réglages d'avant.
        try { await applyRaw({ mode: 3, vmax: top(), kickStart: false }); } // bridée sur la trottinette : 25 au plus
        catch (e) { if (boost.end) { boost.end = 1; boost.doubt = true; } throw e; } // démo quittée entre-temps : plus rien à défaire
      });
    },
    /** Appui sur « Arrêter » : jamais refusé parce que les réglages du départ sont encore en cours d'envoi. */
    async cancelBoost() {
      while (busy) await delay(50);
      return this.stopBoost();
    },
    async stopBoost() {
      if (!boost.end) return;
      const p = clamp(boost.saved);
      // Bouton de la trottinette passé sur un mode plus lent pendant le Boost : on garde ce mode, on ne remet que le reste.
      if (!boost.doubt && state.mode != null && state.mode !== 3 && capFor(p) > capNow()) delete p.mode;
      await run(() => applyRaw(p, boost.doubt)); // échec : Boost gardé, `tick` réessaie
      boost.end = 0; boost.doubt = false; keep('boost', null);
    },

    /** Mode police : ÉCO (25 fixe) + vitesse max ≤ 25 (le bouton Sport reste à 25). Vérifié par relecture.
     *  Seule fuite possible : le bouton de mode de la trottinette vers Race (35) → `tick` remet ÉCO. */
    async setBridage(on) {
      put('bridage', on);
      if (!on) return;
      boost.end = 0; keep('boost', null);
      // Déjà bridée sur la trottinette (tous les modes ≤ 25) : on garde le mode, sinon ÉCO serait bloqué à 10 km/h.
      const mode = top() <= BRIDAGE_KMH ? undefined : 1;
      await run(() => applyRaw({ mode, vmax: Math.min(state.vmax ?? BRIDAGE_KMH, BRIDAGE_KMH) }));
      setActive(null);
    },

    /** À appeler régulièrement : fin du Boost, coupure si alerte, bridage maintenu. */
    async tick({ danger = false, live = true, fresh = true } = {}) {
      if (busy || !live) return null; // sans liaison : rien à écrire (repris à la reconnexion)
      resumeBoost();
      // Mode pas encore relu (reconnexion) : on attend la première trame, il a pu changer au bouton.
      if (boost.end && state.mode != null && (Date.now() > boost.end || danger)) { await this.stopBoost(); return danger ? 'Boost coupé (alerte)' : 'Fin du Boost'; }
      // Seulement si ça ralentit : bouton de la trottinette sur un mode plus lent, on ne remonte pas à 40.
      if (danger && active() === 'extreme' && capFor(clamp(PROFILES.sport)) < capNow()) {
        await this.apply({ ...PROFILES.sport, key: 'sport' }); return 'Extrême coupé (alerte) → Sport';
      }
      if (bridage() && bridageBroken() && !boost.end) { await this.setBridage(true); return 'Bridage ré-appliqué'; }
      return fresh ? this.warmTick({ danger }) : null; // vitesse inconnue : on ne fait que baisser, jamais monter
    },

    /** Préchauffage moteur (appelé par tick). */
    async warmTick({ danger = false } = {}) {
      const cfg = warmCfg(), temp = state.motorTemp, cap = capNow(), now = Date.now();
      if (now - warm.seen > WARM_GAP_MS) warm.phase = 'off';
      else if (now - warm.seen > 5000) warm.since += now - warm.seen; // sans liaison, le temps de chauffe ne compte pas
      warm.seen = now;
      if (!cfg.on || temp == null || cap == null || warm.phase === 'done' || boost.end) return null;
      if (warm.phase === 'off') {
        if (temp >= WARM_C) { warm.phase = 'done'; return null; } // déjà chaud
        warm.phase = 'warming'; warm.since = now;
        const c = sim() ? null : get('warmChoice', null); warm.choice = c && now - c.at < WARM_GAP_MS ? { mode: c.mode, vmax: c.vmax } : null;
        if (cap < BRIDAGE_KMH) return null; // déjà plus lent qu'ÉCO : ne pas remonter à 25
        try { await run(() => applyRaw({ mode: 1 })); } catch (e) { warm.phase = 'off'; throw e; } // pas reçu : réessayé au prochain passage
        return 'Préchauffage';
      }
      if (temp >= WARM_C || now - warm.since > WARM_MAX_MS) {
        keep('warmChoice', null); // chauffe finie : ce choix ne revient pas à la prochaine connexion
        // Mode lent choisi entre-temps, dans l'appli ou au bouton de la trottinette : on n'accélère pas à la place du pilote.
        if (state.mode !== 1 && cap <= BRIDAGE_KMH) { warm.phase = 'done'; return null; }
        const key = cfg.profile === 'extreme' && danger ? 'sport' : cfg.profile;
        const { p: next, mine } = afterWarm(key);
        if (mine && next.mode === state.mode) { warm.phase = 'done'; return null; } // déjà en place
        let p = next;
        if (moving()) p = { mode: p.mode, vmax: p.vmax }; // démarrage/régulateur : seulement à l'arrêt
        await run(() => applyRaw(p));
        warm.phase = 'done'; if (!mine) setActive(key);
        return 'Moteur chaud';
      }
      // Mode lent choisi dans l'appli, puis bouton de la trottinette : c'est le bouton qui compte.
      if (cap <= BRIDAGE_KMH && warm.choice?.mode != null && capFor(warm.choice) <= BRIDAGE_KMH && state.mode !== warm.choice.mode) warm.choice = { mode: state.mode };
      if (cap > BRIDAGE_KMH) { await run(() => applyRaw({ mode: 1 })); return 'Préchauffage ré-appliqué'; }
      return null;
    },
  };
}
