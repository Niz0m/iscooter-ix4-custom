// Parcours principaux en mode démo : démarrage, onglets, réglage relu, limitation 25 km/h, langue, hors ligne.
import { test, expect } from '@playwright/test';

// Onglet : clic sur la barre, ou par l'adresse quand la barre est masquée (paysage en roulant, voulu).
const goTab = async (page, h) => {
  const a = page.locator(`.tabs a[href="#${h}"]`);
  if (await a.evaluate((e) => getComputedStyle(e.closest('.tabs')).pointerEvents !== 'none')) await a.click();
  else await page.evaluate((x) => { location.hash = x; }, h);
  await page.waitForFunction((x) => document.body.dataset.view === x, h); // l'onglet change juste après le clic (hashchange) : sans attente, le test lisait l'ancien
};

// Toute erreur JS de la page fait échouer le test.
test.beforeEach(async ({ page }) => {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  // Normal et géré par l'appli : version.json demandé juste au moment où le réseau tombe (navigator.onLine a un temps de retard).
  const normal = (m) => /vibrate/.test(m.text()) || (/ERR_INTERNET_DISCONNECTED/.test(m.text()) && /\/version\.json$/.test(m.location().url));
  page.on('console', (m) => { if (m.type() === 'error' && !normal(m)) page.errors.push(`${m.text()} ${m.location().url}`); });
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const demo = async (page) => {
  await page.goto('./?demo=1');
  await expect(page.locator('#linkTxt')).toHaveText('Démo');
  await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
};

test('démo : le compteur s\'anime et les tuiles se remplissent', async ({ page }) => {
  await demo(page);
  await expect.poll(async () => +(await page.locator('#speed').textContent()), { timeout: 8000 }).toBeGreaterThan(5);
  await expect(page.locator('#range')).toContainText('km');
  await expect(page.locator('#empty')).toBeHidden();
});

test('premier lancement : la présentation s\'ouvre et se passe', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#tour')).toBeVisible();
  await page.locator('#tourSkip').click();
  await expect(page.locator('#tour')).toBeHidden();
  await page.reload();
  await expect(page.locator('#tour')).toBeHidden(); // pas deux fois
});

test('onglets : chaque vue s\'affiche avec son titre', async ({ page }) => {
  await demo(page);
  for (const [hash, view, title] of [['scooter', '#v-set', 'Trottinette'], ['trips', '#v-trips', 'Trajets'], ['more', '#v-more', 'Plus'], ['dash', '#v-dash', 'Compteur']]) {
    await goTab(page, hash);
    await expect(page.locator(view)).toBeVisible();
    await expect(page.locator('#pageTitle')).toHaveText(title);
    await expect(page.locator(`.tabs a[href="#${hash}"]`)).toHaveAttribute('aria-current', 'page');
  }
});

test('réglage en démo : le mode ÉCO est envoyé puis relu', async ({ page }) => {
  await demo(page);
  await goTab(page, 'scooter');
  await page.locator('#gateOk').click(); // consignes de sécurité acceptées
  await page.locator('#modeBtns button[data-m="1"]').click();
  await expect(page.locator('.toast')).toContainText('Confirmé');
  await expect(page.locator('#mode')).toHaveText('ÉCO');
});

test('limitation 25 km/h : appui long sur le compteur, puis retrait', async ({ page }) => {
  await demo(page);
  await goTab(page, 'scooter');
  await page.locator('#gateOk').click();
  await goTab(page, 'dash');
  const g = page.locator('#gauge'), box = await g.boundingBox();
  const press = async (ms) => { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
  await press(1300);
  await expect(page.locator('body')).toHaveClass(/police/);
  await expect(page.locator('#vmax')).toHaveText('25', { timeout: 5000 });
  page.once('dialog', (d) => d.accept());
  await press(3300);
  await expect(page.locator('body')).not.toHaveClass(/police/);
});

test('langue : passer en anglais traduit l\'interface', async ({ page }) => {
  await demo(page);
  await goTab(page, 'more');
  await page.locator('#langSel').selectOption('en');
  await expect(page.locator('#pageTitle')).toHaveText('More');
  await expect(page.locator('.tabs a[href="#dash"]')).toContainText('Dashboard');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('hors ligne : l\'appli se relance sans réseau', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // la page est maintenant servie par le Service Worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#gauge')).toBeVisible();
  await expect(page.locator('#offline')).toBeVisible();
  await context.setOffline(false);
});

test('appli installée déjà ouverte : le raccourci « Trajets » ou « Démo » la ramène au bon endroit', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: (f) => { window.__launch = f; } } }); localStorage.setItem('ix4.toured', 'true'); });
  await page.goto('./');
  await page.waitForFunction(() => !!window.__launch);
  await page.evaluate(() => window.__launch({ targetURL: new URL('./#trips', location.href).href }));
  await expect(page.locator('#v-trips')).toBeVisible();
  await page.evaluate(() => window.__launch({ targetURL: new URL('./?demo=1', location.href).href }));
  await expect(page.locator('#linkTxt')).toHaveText('Démo');
});

test('sauvegarde : rappel après 10 trajets, fichier téléchargé, rappel fermé, puis restauration', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./');
  const put = () => page.evaluate(async () => {
    const { addTrip, putSamples } = await import('/store.js');
    for (let i = 1; i <= 12; i++) { const start = Date.now() - i * 86400e3; await putSamples(start, [[0, 0, 90, 0, 30, null, null], [2, 100, 90, 200, 30, null, null]]); await addTrip({ start, end: start + 6e5, last: start + 6e5, dist: 3, moveSec: 600, avg: 18, vmax: 25, gmax: 0, tmax: 30, bmin: 80, bstart: 90, wmax: 300, wh: 45 }); }
  });
  await put(); await goTab(page, 'trips');
  await expect(page.locator('#bakDue')).toContainText('12 trajets');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#bakNow').click()]);
  await expect(page.locator('#bakDue')).toBeHidden();
  await goTab(page, 'more');
  await expect(page.locator('#bakState')).toContainText('Dernière sauvegarde');
  await expect(page.locator('#bakState')).not.toContainText('aucune sauvegarde');
  await page.evaluate(async () => { localStorage.removeItem('ix4.bak'); await (await import('/store.js')).clearTrips(); }); // téléphone neuf
  await page.locator('#bakFile').setInputFiles(await file.path());
  await expect(page.locator('.toast')).toContainText('12 trajet');
  await page.waitForEvent('load'); await goTab(page, 'trips');
  await expect(page.locator('#tripList .tripbtn')).toHaveCount(12);
  await expect(page.locator('#bakDue')).toBeHidden(); // ils viennent d'un fichier : rien à rappeler
});

test('point de route à voix haute : exemple au réglage, puis annonce en roulant', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ix4.toured', 'true'); window.__dit = [];
    Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => window.__dit.push(u.text), cancel() {}, getVoices: () => [] } });
  });
  await page.goto('./?demo=1'); await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
  await goTab(page, 'more');
  await page.locator('#saySel').selectOption('1');
  await expect.poll(() => page.evaluate(() => window.__dit[0])).toMatch(/^1 km\. Batterie 87 %\. Autonomie \d+ à \d+ km\.$/);
  await page.evaluate(async () => { (await import('/state.js')).st.trip.dist = 0.99; }); // presque 1 km de démo
  await expect.poll(() => page.evaluate(() => window.__dit.length), { timeout: 15000 }).toBe(2);
});

test('kilomètres par semaine : une barre par semaine, détail au toucher', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { addTrip } = await import('/store.js');
    for (const [i, dist] of [[0, 4], [1, 10], [3, 6]]) { const start = Date.now() - i * 7 * 86400e3; await addTrip({ start, end: start + 6e5, last: start + 6e5, dist, moveSec: 600, avg: 18, vmax: 25, gmax: 0, tmax: 30, bmin: 80, bstart: 90, wmax: 300, wh: 850 }); }
  });
  await goTab(page, 'trips');
  await expect(page.locator('#weeks button')).toHaveCount(12);
  await expect(page.locator('#weekTxt')).toContainText('4,0 km · 1 trajet · 0 h 10 · ≈ 0,20');
  await page.locator('#weeks button').nth(10).click();
  await expect(page.locator('#weekTxt')).toContainText('10,0 km');
  await expect(page.locator('#tripAll')).toContainText('20,0 km · 3 trajets');
  await goTab(page, 'more'); await page.locator('#kwhIn').fill('0,5'); await page.locator('#kwhIn').blur(); // virgule acceptée
  await goTab(page, 'trips'); await expect(page.locator('#weekTxt')).toContainText('10,0 km · 1 trajet · 0 h 10 · ≈ 0,50'); // semaine choisie gardée
  const h = await page.locator('#weeks i').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(h[10]).toBeGreaterThan(60); expect(Math.abs(h[11] / h[10] - 0.4)).toBeLessThan(0.05); // hauteur proportionnelle
});

test('détail d\'un trajet : curseur, doigt sur une courbe, tracé coloré par la vitesse', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { addTrip, putSamples } = await import('/store.js'), start = Date.now() - 3600e3;
    await putSamples(start, Array.from({ length: 101 }, (_, i) => [i * 2, i * 4, 90 - Math.floor(i / 20), 200 + i, 30, 10000 + i * 10, 20000 + i * 5])); // 0 → 40 km/h
    await addTrip({ start, end: start + 200e3, last: start + 200e3, dist: 1, moveSec: 200, avg: 20, vmax: 40, gmax: 0, tmax: 30, bmin: 85, bstart: 90, wmax: 300, wh: 15 });
  });
  await goTab(page, 'trips'); await page.locator('#tripList button').first().click();
  await expect(page.locator('#tdNow')).toContainText('40 km/h · 300 W · 85 %'); // au départ : l'instant le plus rapide
  await expect(page.locator('#tdTrack polyline')).toHaveCount(5);
  await page.locator('#tdAt').focus(); await page.keyboard.press('Home');
  await expect(page.locator('#tdNow')).toContainText('0 km/h · 200 W · 90 %');
  const b = await page.locator('.c-speed svg').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect.poll(async () => Math.abs(+(await page.locator('#tdAt').inputValue()) - 50)).toBeLessThanOrEqual(3); // milieu de la courbe, à un pixel près
  await expect(page.locator('#tdDot')).toHaveAttribute('visibility', 'visible');
});

test('vitesse absurde : une seule est ignorée sans rien dire, trois de suite préviennent, puis l\'alerte part', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./?demo=1'); await expect(page.locator('#batt')).toHaveText('87');
  const bad = (n) => page.evaluate(async (k) => {
    const { onFrame } = await import('/telemetry.js'), { buildFrame } = await import('/protocol.js'), { simFrames } = await import('/sim.js');
    const d = [...simFrames(0)[0].subarray(5, 23)]; d[4] = 0xff; d[8] = 0x0f; // 409,5 km/h
    for (let i = 0; i < k; i++) onFrame(buildFrame(0x20, 0x03, d));
  }, n);
  const al = page.locator('#alerts', { hasText: 'Vitesse illisible' });
  await bad(1); await page.waitForTimeout(400); await expect(al).toHaveCount(0);
  await bad(3); await expect(al).toHaveCount(1); await expect(page.locator('#speed')).not.toContainText('409');
  await expect(al).toHaveCount(0, { timeout: 13000 });
});

test('exports CSV : liste des trajets et détail', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { addTrip, putSamples } = await import('/store.js'), start = new Date(2026, 11, 1, 8).getTime();
    await putSamples(start, [[0, 105, 90, 200, 30, 10000, 20000], [2, 200, 90, 300, 30, 10100, 20050]]);
    await addTrip({ start, end: start + 600e3, last: start + 600e3, dist: 7.6, moveSec: 600, avg: 45.6, vmax: 45, gmax: 0, tmax: 30, bmin: 85, bstart: 90, wmax: 300, wh: 100 });
  });
  await goTab(page, 'trips');
  const read = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download'), page.locator(sel).click()]); return (await import('node:fs')).readFileSync(await d.path(), 'utf8').split('\r\n'); };
  const all = await read('#expCsv'); expect(all[0]).toContain('Départ;Arrivée;Distance (km)'); expect(all[1]).toContain('2026-12-01 08:00:00;2026-12-01 08:10:00;7,6;10;45,6');
  await page.locator('#tripList button').first().click();
  const one = await read('#tdCsv'); expect(one[1]).toBe('2026-12-01 08:00:00;10,5;90;200;30;0,1;0,2');
});

test('longue liste : par mois, 30 trajets à la fois, le reste sur demande', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { addTrip } = await import('/store.js');
    for (let i = 0; i < 40; i++) { const start = new Date(2026, 9, 30 - i, 8).getTime(); await addTrip({ start, end: start + 600e3, dist: 1, moveSec: 600, avg: 6, vmax: 20, gmax: 0, tmax: 30 }); } // 30 en octobre, 10 en septembre
  });
  await goTab(page, 'trips');
  const btn = page.locator('#tripList .tripbtn'), month = page.locator('#tripList .month');
  await expect(btn).toHaveCount(30); await expect(month).toHaveCount(1); await expect(month).toContainText('Octobre 2026'); await expect(month).toContainText('30,0 km · 30 trajets');
  await expect(page.locator('#tripMore')).toHaveText('Afficher 10 de plus'); await page.locator('#tripMore').click();
  await expect(btn).toHaveCount(40); await expect(month).toHaveCount(2); await expect(page.locator('#tripMore')).toBeHidden(); await expect(btn.nth(30)).toBeFocused();
});

test('démo sans trajet : des exemples, jamais enregistrés ni exportés', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./?demo=1'); await expect(page.locator('#batt')).toHaveText('87'); await goTab(page, 'trips');
  await expect(page.locator('#tripEx')).toBeVisible(); await expect(page.locator('#tripList .tripbtn')).toHaveCount(8);
  await expect(page.locator('#clearTrips')).toBeHidden(); await expect(page.locator('#expCsv')).toBeHidden();
  await page.locator('#tripList .tripbtn').first().click();
  await expect(page.locator('#tdCharts .chart')).toHaveCount(3); await expect(page.locator('#tdPathBox')).toBeVisible();
  for (const id of ['tdGpx', 'tdCsv', 'tdShare', 'tdDel']) await expect(page.locator('#' + id)).toBeHidden();
  await page.locator('#tdClose').click(); await goTab(page, 'dash'); await page.locator('#disconnect').click(); await goTab(page, 'trips');
  await expect(page.locator('#tripEx')).toBeHidden(); await expect(page.locator('#tripList')).toContainText('Aucun trajet enregistré');
});

test('pression des pneus : 25 au lieu de 2,5 refusé, trop bas noté et signalé', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ix4.toured', 'true'));
  await page.goto('./'); await goTab(page, 'more');
  const put = async (v) => { await page.locator('#tireIn').fill(v); await page.locator('#tireOk').click(); };
  await put('25'); await expect(page.locator('.toast')).toContainText('Valeur impossible'); await expect(page.locator('#tireLast')).toHaveText('Pas encore vérifiée.'); await expect(page.locator('#tireIn')).toBeFocused();
  await put('2,9 bar'); await expect(page.locator('#tireLast')).toContainText('2,9 bar'); // unité écrite : comprise
  await put('2,1'); await expect(page.locator('.toast')).toContainText('gonfle à 2,8–3,1 bar'); await expect(page.locator('#tireLast')).toContainText('2,1 bar'); await expect(page.locator('#tireIn')).toHaveValue('');
});
