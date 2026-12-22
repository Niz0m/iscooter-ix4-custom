// Vrai chemin Bluetooth, avec une fausse trottinette (navigator.bluetooth remplacé) : elle garde ses réglages
// quand la page est rechargée, comme la vraie. Trames et réactions : celles de la démo (sim.js).
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('ix4.toured', 'true'); localStorage.setItem('ix4.writeOk', '1');
    const KEY = 'faux.trottinette', proto = () => import(new URL('./protocol.js', location.href)), sim = () => import(new URL('./sim.js', location.href));
    const ch = new EventTarget(); let timer = null;
    ch.startNotifications = async () => {
      const { SIM, simFrames } = await sim(), P = await proto(); const me = { ...SIM, mode: 1, vmax: 30, ...JSON.parse(localStorage.getItem(KEY)) };
      const save = () => localStorage.setItem(KEY, JSON.stringify(me)); save();
      ch.me = me; ch.save = save;
      // window.__muet : liaison ouverte mais plus aucune trame ; window.__t : instant du trajet de démo (vitesse).
      timer = setInterval(() => { if (window.__muet) return; const demo = { ...SIM }; Object.assign(SIM, me); const f = simFrames(window.__t ?? 0); Object.assign(SIM, demo);
        if (window.__km != null) /* compteur de la trottinette */ { const d = [...f[1].subarray(5, 23)]; d[6] = Math.round(window.__km * 10) & 255; d[7] = Math.round(window.__km * 10) >> 8; f[1] = P.buildFrame(0x21, 0x03, d); } f.forEach((v) => { ch.value = new DataView(v.buffer); ch.dispatchEvent(new Event('characteristicvaluechanged')); }); }, 100);
    };
    ch.writeValueWithoutResponse = async (u8) => {
      const f = (await proto()).parseFrame(u8), d = f.data;
      ({ 0x36: () => { ch.me.vmax = d[0]; }, 0x35: () => { ch.me.mode = d[0]; }, 0x39: () => { ch.me.kick = d[0] === 1; } })[f.cmd]?.(); ch.save();
    };
    const dev = { name: 'iX4-faux', gatt: { connected: false,
      async connect() { if (window.__loin) throw new DOMException('hors de portée', 'NetworkError'); window.__liaisons = (window.__liaisons ?? 0) + 1; dev.gatt.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async () => ch }) }; },
      disconnect() { clearInterval(timer); dev.gatt.connected = false; dev.ongattserverdisconnected?.(); } } };
    Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => dev, getDevices: async () => (sessionStorage.getItem('auto') ? [dev] : []), addEventListener() {} } });
  });
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const scooter = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('faux.trottinette')); return s && `mode ${s.mode}, ${s.vmax} km/h`; });
const connect = async (page) => { await page.locator('#connect').click(); await expect(page.locator('#mode')).toHaveText('ÉCO', { timeout: 8000 }); };
const boost = async (page) => {
  await page.evaluate(() => { location.hash = 'scooter'; });
  await page.locator('#boostBtn').click();
  await expect.poll(() => scooter(page), { timeout: 8000 }).toBe('mode 3, 45 km/h');
};

test('page rechargée en plein Boost : la trottinette retrouve ses réglages', async ({ page }) => {
  await page.goto('./'); await connect(page); await boost(page);
  await page.evaluate(() => sessionStorage.setItem('auto', '1'));
  await page.reload();
  await expect.poll(() => scooter(page), { timeout: 12000 }).toBe('mode 1, 30 km/h');
});

test('« Déconnecter » en plein Boost : les réglages reviennent avant la coupure', async ({ page }) => {
  await page.goto('./'); await connect(page); await boost(page);
  await page.evaluate(() => { location.hash = 'dash'; });
  await page.locator('#disconnect').click();
  await expect(page.locator('#linkTxt')).toHaveText('Déconnectée', { timeout: 8000 });
  expect(await scooter(page)).toBe('mode 1, 30 km/h');
});

test('Boost lancé en démo : rien n\'est envoyé ensuite à la vraie trottinette', async ({ page }) => {
  await page.goto('./?demo=1');
  await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
  await page.evaluate(() => { location.hash = 'scooter'; });
  await page.locator('#boostSec').evaluate((e) => { e.value = e.options[0].value; });
  await page.locator('#boostBtn').click();
  await expect(page.locator('#boostBtn')).toHaveClass(/on/);
  expect(await page.evaluate(() => localStorage.getItem('ix4.origin'))).toBeNull(); // réglages d'origine : jamais ceux de la démo
  await page.evaluate(() => { location.hash = 'dash'; });
  await page.locator('#disconnect').click(); await connect(page);
  await page.evaluate(() => { const n = Date.now; Date.now = () => n() + 120e3; }); // le Boost de la démo serait fini
  await page.waitForTimeout(2500);
  expect(await scooter(page)).toBe('mode 1, 30 km/h');
});

test('trottinette muette, liaison ouverte : vitesse effacée, puis liaison refaite et vitesse de retour', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.style', '{"anim":false}')); // sans l'animation de démarrage, qui fait bouger le compteur
  await page.goto('./'); await connect(page);
  await page.evaluate(() => { window.__t = 23; }); // croisière, au plafond du mode ÉCO
  await expect(page.locator('#speed')).toHaveText('25', { timeout: 5000 });
  await page.evaluate(() => { window.__muet = true; });
  await expect(page.locator('#linkTxt')).toHaveText('Pas de données…', { timeout: 5000 });
  await expect(page.locator('#speed')).toHaveText('--');
  await expect(page.locator('body')).toHaveClass(/stale/);
  await expect.poll(() => page.evaluate(() => window.__liaisons), { timeout: 12000 }).toBe(2); // raccroche et reconnecte
  await page.evaluate(() => { window.__muet = false; });
  await expect(page.locator('#speed')).toHaveText('25', { timeout: 5000 });
  await expect(page.locator('#linkTxt')).toHaveText('Connectée');
  await expect(page.locator('body')).not.toHaveClass(/stale/);
});

test('appli fermée 10 min en route : la distance manquée est reprise sur le compteur de la trottinette', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now(), at = now - 600e3;
    localStorage.setItem('ix4.trip', JSON.stringify({ start: now - 900e3, last: at, dist: 1, moveSec: 180, vmax: 25, gmax: 0, tmax: 30, bmin: 90, wmax: 300, wh: 15, bstart: 92, ctr: { c: 1, tick: 1, d: 1, at } }));
    window.__km = 4; // 1,0 km au moment de la coupure, 4,0 maintenant
  });
  await page.goto('./'); await connect(page);
  await expect(page.locator('#trip')).toHaveText('4,1', { timeout: 5000 }); // 1 + 3,05
  await expect(page.locator('#dur')).toHaveText('12:09'); // 3 min + 3,05 km à la moyenne du trajet (20 km/h)
  await expect(page.locator('.toast')).toContainText('3,1 km');
});

test('garée 2 h, puis départ pendant une coupure : la distance va au nouveau trajet, l\'ancien est rangé', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now(); // dernier mouvement il y a 2 h, mais liaison encore vue il y a 2 min
    localStorage.setItem('ix4.trip', JSON.stringify({ start: now - 7800e3, last: now - 7200e3, dist: 5, moveSec: 900, vmax: 25, gmax: 0, tmax: 30, bmin: 90, wmax: 300, wh: 75, bstart: 92, ctr: { c: 5, tick: 5, d: 5, at: now - 120e3 } }));
    window.__km = 5.9;
  });
  await page.goto('./'); await connect(page);
  await expect(page.locator('#trip')).toHaveText('1,0', { timeout: 5000 }); // 0,95 km, pas 5,95
  await page.evaluate(() => { location.hash = 'trips'; });
  await expect(page.locator('#tripList')).toContainText('5,0 km');
});

test('écran éteint (minuteurs arrêtés) : le Boost finit quand même à l\'heure, grâce aux trames', async ({ page }) => {
  await page.addInitScript(() => { const s = window.setInterval; window.setInterval = (f, ms, ...a) => (ms === 1000 ? 0 : s(f, ms, ...a)); });
  await page.goto('./'); await connect(page); await boost(page);
  await page.evaluate(() => { const n = Date.now; Date.now = () => n() + 60e3; }); // 30 s de Boost écoulées
  await expect.poll(() => scooter(page), { timeout: 8000 }).toBe('mode 1, 30 km/h');
});

test('où est ma trottinette : position gardée à la déconnexion, itinéraire, puis oubliée', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 0.1, longitude: 0.2, accuracy: 9 });
  await page.goto('./'); await connect(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ix4.spot'))?.lat)).toBe(0.1);
  await expect(page.locator('#spot')).toBeHidden(); // connectée : rien à chercher
  await page.locator('#disconnect').click(); await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#spot')).toBeHidden(); // moins d'une minute : elle est à côté
  await page.evaluate(() => { const n = Date.now; Date.now = () => n() + 2 * 3600e3; });
  await expect(page.locator('#spotTxt')).toContainText('à 9 m près');
  await expect(page.locator('#spotGo')).toHaveAttribute('href', /destination=0\.100000,0\.200000/);
  await expect(page.locator('#spotTxt')).not.toContainText('bouger');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('ix4.spot')); s.seen = s.at + 1800e3; localStorage.setItem('ix4.spot', JSON.stringify(s)); sessionStorage.setItem('garde', localStorage.getItem('ix4.spot')); });
  await page.addInitScript(() => { const g = sessionStorage.getItem('garde'); if (g) { localStorage.setItem('ix4.spot', g); sessionStorage.removeItem('garde'); const n = Date.now; Date.now = () => n() + 2 * 3600e3; } });
  await page.reload();
  await expect(page.locator('#spotTxt')).toContainText('Elle a pu bouger ensuite'); // reliée 30 min de plus, sans GPS
  await page.locator('#spotDel').click(); await page.locator('#spotDel').click();
  await expect(page.locator('#spot')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('ix4.spot'))).toBeNull();
});

test('retour : distance au point de départ, puis alerte quand l\'autonomie devient juste', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 0.1, longitude: 0.2, accuracy: 9 });
  await page.goto('./'); await connect(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ix4.home'))?.lat), { timeout: 8000 }).toBe(0.1);
  await context.setGeolocation({ latitude: 0.15, longitude: 0.2, accuracy: 9 }); // 5,6 km plus loin
  await expect(page.locator('#rangeSrc')).toHaveText('Retour ≈ 7 km', { timeout: 5000 });
  await expect(page.locator('#alerts')).not.toContainText('retour');
  await context.setGeolocation({ latitude: 0.6, longitude: 0.2, accuracy: 9 });
  await expect(page.locator('#alerts')).toContainText('Pense au retour', { timeout: 5000 });
  await page.locator('[data-help="help.range"]').click(); await page.locator('#homeBtn').click(); // « Je veux rentrer ici »
  await expect(page.locator('#alerts')).not.toContainText('retour', { timeout: 5000 });
});

test('entretien : contrôle à faire annoncé à l\'arrêt, noté, et la pression ne remet pas l\'usure à zéro', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('ix4.care')) localStorage.setItem('ix4.care', JSON.stringify({ odo: 700, items: { tread: { odo: 300 }, brakes: { odo: 700 }, bolts: { odo: 700 } } })); });
  await page.goto('./'); await connect(page);
  await page.evaluate(() => { location.hash = 'more'; });
  await expect(page.locator('#careList .due')).toHaveCount(1); // compteur de la fausse trottinette : 842 km, soit 542 km depuis le dernier contrôle
  await page.locator('#tireIn').fill('3'); await page.locator('#tireOk').click();
  await expect(page.locator('#careList .due')).toContainText('Usure des pneus');
  await page.reload();
  const b = page.locator('.banner', { hasText: 'Contrôle à faire' }); await expect(b).toContainText('Usure des pneus', { timeout: 6000 });
  await page.evaluate(() => { location.hash = 'dash'; }); await b.locator('[data-ok]').click();
  await expect(page.locator('#careCard')).toBeInViewport({ ratio: 0.3 });
  await page.locator('#careList .due button').click();
  await expect(page.locator('#careList .due')).toHaveCount(0); await expect(b).toHaveCount(0);
});

test('force G : zéro tout seul à l\'arrêt, puis juste après avoir tourné l\'écran', async ({ page }) => {
  await page.goto('./'); await connect(page); // __t = 0 : à l'arrêt
  const motion = (g, sec) => page.evaluate(async ([v, s]) => {
    for (let i = 0; i < s * 40; i++) { dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: v[0], y: v[1], z: v[2] } })); await new Promise((r) => setTimeout(r, 25)); }
  }, [g, sec]);
  await expect(page.locator('#gHint')).toHaveText('Se règle tout seul au prochain arrêt');
  await motion([0, 6.934, 6.934], 2.2);
  await expect(page.locator('#gHint')).toHaveText('Latéral 0,0 G');
  await motion([3, 6.934, 6.934], 1); // poussée de 0,3 G sur le côté
  await expect(page.locator('#gVal')).toHaveText('0,3');
  await page.evaluate(() => { window.__t = 23; dispatchEvent(new Event('orientationchange')); });
  await expect(page.locator('#gHint')).toHaveText('Se règle tout seul au prochain arrêt'); // jamais l'ancien zéro, faux
  await motion([6.934, 0, 6.934], 4);
  await expect(page.locator('#gVal')).toHaveText('0,0');
});

test('dernière batterie connue : montrée sur l\'accueil après la déconnexion, et à la prochaine ouverture', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#empty')).toBeVisible(); await expect(page.locator('#last')).toBeHidden(); // rien d'inventé
  await connect(page); await expect(page.locator('#batt')).toHaveText('87');
  await page.locator('#disconnect').click();
  await expect(page.locator('#last')).toContainText('87 %'); await expect(page.locator('#last')).toContainText('Dernier relevé aujourd’hui à'); await expect(page.locator('#last')).toContainText('Charge complète : environ 1 h');
  await page.reload(); await expect(page.locator('#last')).toContainText('87 %');
  await page.evaluate(() => localStorage.setItem('ix4.seen', JSON.stringify({ soc: 12, mode: 3, at: Date.now() - 86400e3 })));
  await page.goto('./?demo=1'); await expect(page.locator('#batt')).toHaveText('87'); await page.locator('#disconnect').click(); // la démo n'y touche pas
  await expect(page.locator('#last')).toHaveClass(/low/); await expect(page.locator('#last')).toContainText('12 %'); await expect(page.locator('#last')).toContainText('hier à');
});

test('vitesse max : le curseur part de la vraie valeur, et dit ce qui va changer', async ({ page }) => {
  await page.goto('./'); await connect(page); await page.evaluate(() => { location.hash = 'scooter'; });
  await expect(page.locator('#vmaxIn')).toHaveValue('30'); await expect(page.locator('#vmaxOut')).toHaveText('30 km/h');
  await page.locator('#vmaxIn').fill('22'); await expect(page.locator('#vmaxOut')).toHaveText('30 → 22 km/h');
  await page.waitForTimeout(600); await expect(page.locator('#vmaxIn')).toHaveValue('22'); // les trames suivantes n'y touchent pas
  await page.locator('#vmaxApply').click();
  await expect.poll(() => scooter(page), { timeout: 8000 }).toBe('mode 1, 22 km/h'); await expect(page.locator('#vmaxOut')).toHaveText('22 km/h');
  await expect(page.locator('.toast')).toContainText('Confirmé'); await boost(page); await expect(page.locator('#vmaxOut')).toHaveText('22 km/h'); // 45 n'est que provisoire
  await page.locator('#boostBtn').click(); await expect.poll(() => scooter(page), { timeout: 8000 }).toBe('mode 1, 22 km/h');
  await page.locator('#vmaxIn').fill('40'); await page.evaluate(() => { location.hash = 'dash'; }); await page.locator('#disconnect').click();
  await expect(page.locator('#empty')).toBeVisible(); await page.waitForTimeout(400); await connect(page); await page.evaluate(() => { location.hash = 'scooter'; });
  await expect(page.locator('#vmaxOut')).toHaveText('22 km/h'); // choix jamais appliqué : oublié
});

test('réveil du téléphone : trames livrées d\'un coup, ni Boost lancé tout seul ni faux chrono', async ({ page }) => {
  await page.goto('./'); await connect(page);
  await page.evaluate(() => { window.__muet = true; }); await page.waitForTimeout(1800);
  await page.evaluate(async () => {
    const { onFrame } = await import('/telemetry.js'), { buildFrame } = await import('/protocol.js'), { simFrames } = await import('/sim.js'), base = simFrames(0).map((f) => [...f.subarray(5, 23)]);
    const push = (kmh, amps) => { const a = [...base[0]], b = [...base[1]]; a[4] = (kmh * 10) & 255; a[8] = (kmh * 10) >> 8; a[7] = 30; a[10] = 1; b[4] = (amps * 100) & 255; b[5] = (amps * 100) >> 8; b[0] = (amps * 520) & 255; b[1] = (amps * 520) >> 8; onFrame(buildFrame(0x20, 0x03, a)); onFrame(buildFrame(0x21, 0x03, b)); };
    const burst = () => { for (let k = 0; k < 2; k++) { for (let i = 0; i < 6; i++) push(0, 0); for (let i = 1; i < 12; i++) push(i * 3, 15); } }; // deux départs, en 1 ms
    burst(); await new Promise((r) => setTimeout(r, 1200)); burst(); // deux salves
  });
  await page.waitForTimeout(1500);
  expect(await scooter(page)).toBe('mode 1, 30 km/h');
  expect(await page.evaluate(() => localStorage.getItem('ix4.records') ?? '{"chrono":{}}')).toContain('"chrono":{}');
});

for (const fake of ['démo', 'saisie manuelle']) test(`${fake} pendant une reconnexion : la vraie trottinette revient, trajet et records intacts`, async ({ page }) => {
  await page.goto('./'); await connect(page);
  await page.evaluate(() => { window.__t = 8; }); // elle roule
  const ride = () => page.evaluate(async () => { const { st } = await import('/state.js'); return { start: st.trip.start, dist: st.trip.dist, n: st.samples.length }; });
  await expect.poll(async () => (await ride()).n, { timeout: 8000 }).toBeGreaterThan(1);
  await page.evaluate(async () => { window.__loin = true; window.__t = 0; (await navigator.bluetooth.requestDevice()).gatt.disconnect(); });
  await page.waitForTimeout(500); // sauvegarde faite à la coupure
  const before = await ride(), rec = await page.evaluate(() => localStorage.getItem('ix4.records'));
  await page.evaluate((id) => document.getElementById(id).click(), fake === 'démo' ? 'sim' : 'manualBtn');
  await page.evaluate(() => { location.hash = 'dash'; });
  await expect(page.locator('#linkTxt')).toHaveText(fake === 'démo' ? 'Démo' : 'Manuel');
  if (fake === 'démo') { await expect(page.locator('#batt')).toHaveText('87'); await page.evaluate(async () => { (await import('/state.js')).st.samples.length = 0; }); }
  await page.waitForTimeout(3500); // plusieurs essais de reconnexion ratés
  // un essai de chrono inventé est en cours quand la vraie revient
  if (fake !== 'démo') await page.evaluate(() => { const e = document.getElementById('manSpeed'); for (const v of [0, 5, 28]) { e.value = v; e.dispatchEvent(new Event('input')); } });
  await expect(page.locator('#linkTxt')).toHaveText(fake === 'démo' ? 'Démo' : 'Manuel');
  await page.evaluate(() => { window.__loin = false; });
  await expect(page.locator('#linkTxt')).toHaveText('Connectée', { timeout: 12000 });
  await page.waitForTimeout(700);
  const after = await ride();
  expect(after.start).toBe(before.start); expect(after.n).toBeGreaterThanOrEqual(before.n); expect(Math.abs(after.dist - before.dist)).toBeLessThan(0.02);
  expect(await page.evaluate(() => localStorage.getItem('ix4.records'))).toBe(rec);
  await expect(page.locator('#sim')).toHaveText('Essayer la démo');
});
