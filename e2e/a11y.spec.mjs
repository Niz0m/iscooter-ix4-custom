// Accessibilité (WCAG 2.1 AA) de chaque onglet, en démo, avec axe-core.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Onglet : clic sur la barre, ou par l'adresse quand la barre est masquée (paysage en roulant, voulu).
const goTab = async (page, h) => {
  const a = page.locator(`.tabs a[href="#${h}"]`);
  if (await a.evaluate((e) => getComputedStyle(e.closest('.tabs')).pointerEvents !== 'none')) await a.click();
  else await page.evaluate((x) => { location.hash = x; }, h);
  await page.waitForFunction((x) => document.body.dataset.view === x, h); // l'onglet change juste après le clic (hashchange) : sans attente, le test lisait l'ancien
};

for (const scheme of ['light', 'dark']) for (const [tab, view] of [['dash', 'v-dash'], ['scooter', 'v-set'], ['trips', 'v-trips'], ['more', 'v-more']]) {
  test(`accessibilité : onglet ${tab}, thème ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./?demo=1');
    await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
    await goTab(page, tab);
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).include(`#${view}`).include('.tabs').include('header').analyze();
    const bad = r.violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(bad).toEqual([]);
  });
}
