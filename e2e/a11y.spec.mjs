// Accessibilité (WCAG 2.1 AA) de chaque onglet, en démo, avec axe-core.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const scheme of ['light', 'dark']) for (const [tab, view] of [['dash', 'v-dash'], ['scooter', 'v-set'], ['trips', 'v-trips'], ['more', 'v-more']]) {
  test(`accessibilité : onglet ${tab}, thème ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./?demo=1');
    await expect(page.locator('#batt')).toHaveText('87', { timeout: 5000 });
    await page.locator(`.tabs a[href="#${tab}"]`).click();
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).include(`#${view}`).include('.tabs').include('header').analyze();
    const bad = r.violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(bad).toEqual([]);
  });
}
