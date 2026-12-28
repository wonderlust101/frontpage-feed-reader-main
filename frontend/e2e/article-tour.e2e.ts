// The article's tour while the reader scrolls: past the title, Aa and ⋯ move from their row into a bar that fades in, and
// neither the offer nor the step may take that for a page without them. Signed in, by the answers of reader-api.ts.

import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, EVERY_BROWSER, openPage } from './landing';

test.use({ viewport: DESKTOP });

test('its offer and its step stay while the reader scrolls down and back', EVERY_BROWSER, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);
    await openPage(page, '/all/x7Kp2mQa');

    const offer = page.getByRole('region', { name: 'Tour' });
    const step = page.getByRole('dialog', { name: 'Make It Comfortable' });

    await expect(offer).toBeVisible();
    await scrollPastTitle(page);
    await expect(offer).toBeVisible();
    await scrollBack(page);
    await expect(offer).toBeVisible();

    await offer.getByRole('button', { name: 'Show Me Around' }).click();
    await expect(step).toBeVisible();
    await scrollPastTitle(page);
    await expect(step).toBeVisible();
    await expectUnderRing(page);
    await scrollBack(page);
    await expect(step).toBeVisible();
    await expect(step).toContainText('1 of 2');
    await expectUnderRing(page);
});

// Not by its role: hidden, it has none.
const bar = (page: Page) => page.locator('.reader-dock');

async function scrollPastTitle(page: Page) {
    await page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' }));
    await expect(bar(page)).toHaveCSS('opacity', '1');
}

async function scrollBack(page: Page) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(bar(page)).toHaveCSS('opacity', '0');
}

// The ring is round the Aa that shows, 9px beside it and 5px above.
async function expectUnderRing(page: Page) {
    await expect.poll(() => page.evaluate(() => {
        const [ring, control] = ['.hint-ring', '[data-tour="reading-settings"]'].map((part) => document.querySelector(part)!.getBoundingClientRect());

        return [control!.left - ring!.left, control!.top - ring!.top].map(Math.round);
    })).toEqual([9, 5]);
}
