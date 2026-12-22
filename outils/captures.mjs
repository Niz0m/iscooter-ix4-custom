// Régénère toutes les images de présentation à partir de l'appli (mode démo, horloge figée) :
//   docs/*.jpg (README), app/screenshots/*.webp (manifeste), app/og.png (partage), docs/profiles.jpg, docs/demo.gif.
// Usage : serveur lancé (python outils/serveur.py 8090), puis  node outils/captures.mjs
// GIF : Python + Pillow (pip install pillow).
import { chromium } from '@playwright/test';
import { writeFile, readFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE || 'http://localhost:8090/';
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const out = (p) => join(ROOT, p);
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });

/* ---------- une capture de l'appli, démo figée à 38 km/h (max trajet 45) ---------- */
async function phone({ lang = 'fr', profile = 'ecran', scheme = 'dark', w = 390, h = 844, tab = 'dash', tour = false, gate = false, scale = 2, frames = null }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: scheme, isMobile: w < h, hasTouch: true,
    locale: lang === 'fr' ? 'fr-FR' : 'en-US', serviceWorkers: 'block' });
  await ctx.addInitScript(([toured, style]) => {
    localStorage.setItem('ix4.toured', String(toured)); localStorage.setItem('ix4.style', JSON.stringify(style));
    localStorage.setItem('ix4.tires', JSON.stringify({ last: Date.now() })); // pas de bannière « pneus » sur les images
  }, [!tour, { profile, accent: null, anim: false, size: 'm', side: 'left', hide: [] }]);
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto(`${BASE}?${tour ? '' : 'demo=1&'}lang=${lang}`);
  await page.waitForFunction(() => document.getElementById('splash')?.classList.contains('gone') || !document.getElementById('splash'), null, { timeout: 15e3 }).catch(() => {});
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 200);
  if (tour) { await page.clock.runFor(1500); await page.locator('#tour').waitFor(); }
  else if (frames) { // animation : départ arrêté → 45 km/h
    const shots = [];
    for (let i = 0; i < 400 && (await page.locator('#speed').textContent()) !== '0'; i++) await page.clock.runFor(100); // attendre un arrêt
    for (let i = 0; i < 400 && (await page.locator('#speed').textContent()) === '0'; i++) await page.clock.runFor(50); // départ
    for (let i = 0; i < frames.n; i++) { shots.push(await page.screenshot({ type: 'png', clip: frames.clip })); await page.clock.runFor(frames.step); }
    await ctx.close(); return shots;
  } else {
    let ok = false;
    for (let i = 0; i < 600 && !ok; i++) {
      await page.clock.runFor(50);
      ok = await page.evaluate(() => document.getElementById('speed').textContent === '38' && document.getElementById('tripMaxV').textContent === '45');
    }
    if (!ok) throw new Error(`vitesse 38 jamais atteinte (${profile}, ${tab})`);
  }
  if (tab !== 'dash') await page.locator(`.tabs a[href="#${tab}"]`).click();
  if (gate) { await page.locator('#gateOk').click(); await page.clock.runFor(6000); } // le message de confirmation s'efface
  if (tab !== 'dash') await page.evaluate(() => scrollTo(0, 0));
  await page.clock.runFor(400); await new Promise((r) => setTimeout(r, 700)); // fin des fondus (les animations CSS suivent la vraie horloge)
  const png = await page.screenshot({ type: 'png' });
  await ctx.close();
  return png;
}

/* ---------- encodage JPEG / WebP par le navigateur (pas de dépendance) ---------- */
const conv = await (await browser.newContext()).newPage();
async function encode(png, type, q = 0.9) {
  const b64 = await conv.evaluate(async ([b, t, qq]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL(t, qq).split(',')[1];
  }, [png.toString('base64'), type, q]);
  return Buffer.from(b64, 'base64');
}
const jpg = (png) => encode(png, 'image/jpeg', 0.88), webp = (png) => encode(png, 'image/webp', 0.86);
const uri = (png) => `data:image/png;base64,${png.toString('base64')}`;

/* ---------- compositions HTML (planche des profils, image de partage) ---------- */
async function compose(html, w, h, scale) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await ctx.newPage(); await page.setContent(html); await page.evaluate(() => document.fonts.ready);
  await Promise.all((await page.$$('img')).map((i) => i.evaluate((el) => el.decode())));
  const png = await page.screenshot({ type: 'png' }); await ctx.close(); return png;
}
const FONT = "font-family: -apple-system, 'Segoe UI', Roboto, system-ui, sans-serif;"; // apostrophes : vit dans un attribut style="…"
const PHONE = '.ph { border-radius: 40px; padding: 10px; background: #161618; box-shadow: inset 0 0 0 2px #2c2c30, 0 30px 60px -20px rgba(0,0,0,.8); }'
  + ' .ph img { display: block; width: 100%; border-radius: 30px; }';

/* ================= production ================= */
const shots = {
  dashFr: await phone({ lang: 'fr' }),
  dashEn: await phone({ lang: 'en' }),
  setFr: await phone({ lang: 'fr', tab: 'scooter', gate: true }),
  moreEn: await phone({ lang: 'en', tab: 'more' }),
  tripsEn: await phone({ lang: 'en', tab: 'trips' }),
  tourFr: await phone({ lang: 'fr', tour: true }),
  landEn: await phone({ lang: 'en', w: 844, h: 390 }),
  sport: await phone({ lang: 'fr', profile: 'sport' }),
  touring: await phone({ lang: 'fr', profile: 'tour' }),
  night: await phone({ lang: 'fr', profile: 'night' }),
  sun: await phone({ lang: 'fr', profile: 'sun', scheme: 'light' }),
};
await writeFile(out('docs/dashboard-fr.jpg'), await jpg(shots.dashFr));
await writeFile(out('docs/dashboard-en.jpg'), await jpg(shots.dashEn));
await writeFile(out('docs/settings-fr.jpg'), await jpg(shots.setFr));
await writeFile(out('docs/more-en.jpg'), await jpg(shots.moreEn));
await writeFile(out('docs/trips-en.jpg'), await jpg(shots.tripsEn));
await writeFile(out('docs/first-launch-fr.jpg'), await jpg(shots.tourFr));
await writeFile(out('docs/landscape-en.jpg'), await jpg(shots.landEn));
await writeFile(out('app/screenshots/compteur.webp'), await webp(shots.dashFr));
await writeFile(out('app/screenshots/reglages.webp'), await webp(shots.setFr));
await writeFile(out('app/screenshots/paysage.webp'), await webp(shots.landEn));

const cards = [['sport', 'Sport riding', 'modes & BOOST under the thumb'], ['touring', 'Touring', 'range & consumption first'],
  ['night', 'Night', 'dim amber, keeps night vision'], ['sun', 'Bright sun', 'black on white, max contrast']];
await writeFile(out('docs/profiles.jpg'), await jpg(await compose(`<body style="margin:0;${FONT}background:radial-gradient(120% 90% at 50% 0%,#1d2230,#050507 70%);color:#fff">
  <style>${PHONE} .g{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;padding:22px 44px 0} b{display:block;margin-top:22px;font-size:20px;font-weight:700;text-align:center}
  small{display:block;margin-top:4px;font-size:15px;color:#a1a1aa;text-align:center}</style>
  <div class="g">${cards.map(([k, t, s]) => `<div><div class="ph"><img src="${uri(shots[k])}"></div><b>${t}</b><small>${s}</small></div>`).join('')}</div></body>`, 1230, 649, 2)));

const icon = (await readFile(out('app/icon.svg'))).toString('base64');
const feat = [['#0a84ff', 'Live speed, battery &amp; motor data (Bluetooth)'], ['#30d158', 'Weather-aware range · 0–45 km/h timer'],
  ['#ff9f0a', 'G-meter · tyre pressure reminders'], ['#bf5af2', 'Works offline · Android &amp; iPhone']];
await writeFile(out('app/og.png'), await compose(`<body style="margin:0;width:1200px;height:630px;overflow:hidden;position:relative;${FONT}color:#fff;
  background:radial-gradient(90% 120% at 80% 10%,#1b2333,#000 60%)"><style>${PHONE} .ph{position:absolute;left:770px;top:52px;width:360px}</style>
  <div style="position:absolute;left:76px;top:78px">
    <div style="display:flex;align-items:center;gap:22px"><img src="data:image/svg+xml;base64,${icon}" style="width:92px;height:92px;border-radius:22px">
      <span style="font-size:64px;font-weight:700;letter-spacing:-1px">iX4 <span style="color:#8e8e93">Custom</span></span></div>
    <div style="margin-top:34px;font-size:28px;font-weight:600">Free open-source dashboard</div>
    <div style="font-size:28px;color:#8e8e93">for the iScooter iX4 electric scooter</div>
    <div style="margin-top:28px;display:grid;gap:18px">${feat.map(([c, t]) => `<div style="display:flex;align-items:center;gap:18px;font-size:23px;font-weight:600">
      <i style="width:32px;height:32px;border-radius:8px;background:${c}"></i>${t}</div>`).join('')}</div>
    <div style="margin-top:38px;font-size:21px;font-weight:600;color:#4da3ff">niz0m.github.io/iscooter-ix4-custom</div>
  </div><div class="ph"><img src="${uri(shots.dashEn)}"></div></body>`, 1200, 630, 1));

/* ---------- animation du compteur (départ arrêté → 45 km/h), README ---------- */
const frames = await phone({ lang: 'en', scale: 1, frames: { n: 44, step: 320, clip: { x: 0, y: 0, width: 390, height: 600 } } });
const dir = await mkdtemp(join(tmpdir(), 'ix4-gif-'));
await Promise.all(frames.map((f, i) => writeFile(join(dir, `f${String(i).padStart(3, '0')}.png`), f)));
execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `
import sys, glob
from PIL import Image
fs = [Image.open(p).convert('RGB') for p in sorted(glob.glob(sys.argv[1] + '/f*.png'))]
pal = fs[len(fs) // 2].quantize(colors=128, method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in fs]
q[0].save(sys.argv[2], save_all=True, append_images=q[1:] + [q[-1]] * 12, duration=110, loop=0, optimize=True)
`, dir, out('docs/demo.gif')]);
await rm(dir, { recursive: true });

await browser.close();
console.log('images régénérées');
