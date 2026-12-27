// The tilted label, on the design system's page: it keeps inside its box on the smallest phone at the largest text.

import { expect, test } from '@playwright/test';
import { openPage } from './landing';

test('wraps rather than stick out of a small phone at 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openPage(page, '/design-system');

    const label = page.locator('span.-rotate-4', { hasText: 'Keep Reading' });
    const measure = () => label.evaluate((sticker: HTMLElement) => ({
        past: sticker.offsetWidth - sticker.parentElement!.clientWidth,
        height: sticker.offsetHeight,
    }));
    const usual = await measure();

    expect(usual.past).toBeLessThanOrEqual(0);

    await page.evaluate(() => document.documentElement.setAttribute('data-text-size', '200'));

    const large = await measure();

    expect(large.past).toBeLessThanOrEqual(0);
    // On two lines: twice the size alone would be about twice as tall.
    expect(large.height).toBeGreaterThan(usual.height * 2.5);
});
