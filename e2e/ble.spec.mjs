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
      const { SIM, simFrames } = await sim(); const me = { ...SIM, mode: 1, vmax: 30, ...JSON.parse(localStorage.getItem(KEY)) };
      const save = () => localStorage.setItem(KEY, JSON.stringify(me)); save();
      ch.me = me; ch.save = save;
      timer = setInterval(() => { const demo = { ...SIM }; Object.assign(SIM, me); const f = simFrames(0); Object.assign(SIM, demo); f.forEach((v) => { ch.value = new DataView(v.buffer); ch.dispatchEvent(new Event('characteristicvaluechanged')); }); }, 100);
    };
    ch.writeValueWithoutResponse = async (u8) => {
      const f = (await proto()).parseFrame(u8), d = f.data;
      ({ 0x36: () => { ch.me.vmax = d[0]; }, 0x35: () => { ch.me.mode = d[0]; }, 0x39: () => { ch.me.kick = d[0] === 1; } })[f.cmd]?.(); ch.save();
    };
    const dev = { name: 'iX4-faux', gatt: { connected: false,
      async connect() { dev.gatt.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async () => ch }) }; },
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
