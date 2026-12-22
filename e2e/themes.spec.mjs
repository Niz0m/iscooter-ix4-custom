// Lisibilité de chaque combinaison : thème clair / sombre × profil de conducteur × couleur principale choisie.
// Pour chacune : les 4 onglets, le détail d'un trajet et une fenêtre d'aide passent le contrôle de contraste axe-core
// (WCAG AA), et les chiffres de vitesse (couleurs de l'anneau) restent lisibles sur le fond.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe.configure({ mode: 'parallel' });
test.setTimeout(120e3); // 6 contrôles axe par combinaison

const PROFILES = ['ecran', 'daily', 'tour', 'sport', 'tech', 'night', 'sun'];
const ACCENTS = ['#ffffff', '#000000', '#ffd60a', '#30d158', '#7f7f7f'];
const COMBOS = [...PROFILES.map((p) => ({ profile: p, accent: null })), ...ACCENTS.map((a) => ({ profile: 'ecran', accent: a })),
  ...['sport', 'tech'].map((p) => ({ profile: p, accent: '#30d158', night: true }))]; // couleurs de nuit posées par l'heure sur une autre disposition

// Rapport de contraste WCAG entre deux couleurs CSS calculées (rgb/rgba sur fond opaque).
const CONTRAST = `(a, b) => {
  const rgb = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}`;

for (const scheme of ['light', 'dark']) for (const c of COMBOS) {
  const name = `${scheme} · ${c.profile}${c.accent ? ' · ' + c.accent : ''}${c.night ? ' · nuit' : ''}`;
  test(`lisible : ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'une seule taille d\'écran suffit pour les couleurs');
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    if (c.night) await page.clock.setFixedTime(new Date('2026-12-21T12:00:00Z')); // midi à Greenwich : nuit noire à la position donnée plus bas
    await page.addInitScript((st) => { localStorage.setItem('ix4.toured', 'true'); localStorage.setItem('ix4.style', JSON.stringify(st)); localStorage.setItem('ix4.home', '{"lat":-17.7,"lon":178}'); }, { profile: c.profile, accent: c.accent, nightAuto: !!c.night, anim: false, size: 'm', side: 'left', hide: [] });
    await page.goto('./?demo=1');
    await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
    await page.evaluate(async () => { // un trajet pour avoir de quoi afficher
      const { addTrip, putSamples } = await import('/store.js'), start = Date.now() - 3600e3;
      await putSamples(start, Array.from({ length: 50 }, (_, i) => [i * 2, 100 + (i % 10) * 20, 90 - i / 5, 200 + i * 5, 30, 4576000 + i * 10, 483000 + i * 7]));
      await addTrip({ start, end: start + 100e3, last: start + 100e3, dist: 0.5, moveSec: 100, avg: 18, vmax: 25, gmax: 0.3, tmax: 35, bmin: 80, bstart: 90, wmax: 500, wmax2: 0, wh: 10 });
      (await import('/trip.js')).renderTrips();
    });
    if (c.night) await expect(page.locator('body')).toHaveAttribute('data-pal', 'night');
    const bad = [];
    const check = async (where) => {
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      for (const v of r.violations) for (const n of v.nodes) bad.push(`${where} ${n.target.join(' ')} ${n.any[0]?.data?.fgColor}/${n.any[0]?.data?.bgColor} ${n.any[0]?.data?.contrastRatio}`);
    };
    for (const tab of ['dash', 'scooter', 'trips', 'more']) {
      await page.locator(`.tabs a[href="#${tab}"]`).click(); await page.waitForTimeout(250); await check(tab);
    }
    await page.locator('.tabs a[href="#trips"]').click(); await page.locator('#tripList button').first().click(); await page.waitForTimeout(300); await check('trajet');
    await page.locator('#tdClose').click();
    await page.locator('.tabs a[href="#dash"]').click(); await page.waitForTimeout(250);
    const help = page.locator('[data-help]:visible'); // le profil Sport n'affiche pas les tuiles avec « ? »
    if (await help.count()) { await help.first().click(); await page.waitForTimeout(200); await check('aide'); }
    // Chiffre de vitesse : ses couleurs (milieu et haut de l'anneau) doivent rester lisibles sur le fond (gros texte : ≥ 3:1).
    const speed = await page.evaluate(`(() => { const f = ${CONTRAST}, el = document.getElementById('speed'), bg = getComputedStyle(document.body).backgroundColor, out = {};
      for (const lv of ['mid', 'hi']) { const sp = el.closest('[data-lv]') || el; const old = sp.dataset.lv; sp.dataset.lv = lv; out[lv] = f(getComputedStyle(el).color, bg); sp.dataset.lv = old ?? ''; }
      return out; })()`);
    for (const [lv, ratio] of Object.entries(speed)) if (ratio < 3) bad.push(`vitesse ${lv} ${ratio.toFixed(2)}:1`);
    expect(bad, name).toEqual([]);
  });
}

test('couleurs de nuit : posées au coucher, retirées au lever, la disposition reste', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-21T15:50:00Z') }); // Paris : coucher à 16 h 56, heure locale
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => { localStorage.setItem('ix4.toured', 'true'); localStorage.setItem('ix4.home', '{"lat":48.8566,"lon":2.3522}'); });
  await page.goto('./#more');
  const body = page.locator('body'), bar = () => page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content));
  await page.locator('label[for="nightChk"]').click();
  await expect(page.locator('#nightChk')).toBeChecked(); await expect(body).toHaveAttribute('data-pal', 'neon'); expect(await bar()).toEqual(['#f2f2f7', '#f2f2f7']);
  await page.clock.runFor(10 * 60e3);
  await expect(body).toHaveAttribute('data-pal', 'night'); await expect(body).toHaveAttribute('data-profile', 'ecran'); expect(await bar()).toEqual(['#000000', '#000000']);
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)'); await expect(page.locator('#sizeSel')).toHaveCSS('color-scheme', 'dark'); await expect(page.locator('#accentIn')).toBeHidden();
  await page.clock.fastForward(16 * 3600e3); await expect(body).toHaveAttribute('data-pal', 'neon'); // 9 h : le jour est levé
});
