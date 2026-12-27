// The privacy page in real browsers: people can get to it, read it at any size, and always see where the keyboard is.

import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [320, 390, 768, 1024, 1440, 2560];

test('is one press away from the end of the landing', async ({ page }) => {
    await page.goto('/');
    await page.locator('.landing-footer').getByRole('link', { name: 'Privacy' }).click();

    await expect(page).toHaveURL('/privacy');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
    await expect(page).toHaveTitle('Privacy · Frontpage');
});

for (const [setting, enlarge] of [
    ['the usual text size', () => ''],
    ['the largest text size', () => (document.documentElement.dataset.textSize = '200')],
    ['a browser font of 32px', () => (document.documentElement.style.fontSize = '32px')],
] as const) {
    test(`never scrolls sideways at ${setting}`, async ({ page }) => {
        await page.goto('/privacy');
        await page.evaluate(enlarge);

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `at ${width}px`).toBeLessThanOrEqual(0);
        }
    });
}

test('the keyboard never lands behind the bar, going down or back up', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 500 });
    await page.goto('/privacy');

    const stops = await page.locator('a:visible').count();

    for (const key of ['Tab', 'Shift+Tab']) {
        for (let stop = 0; stop < stops; stop += 1) {
            await page.keyboard.press(key);
            expect(await isCovered(page), `${key} ${stop + 1}`).toBe('');
        }
    }
});

test('Skip to Content goes past the bar', async ({ page }) => {
    await page.goto('/privacy');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');

    await expect(page.locator('main a').first()).toBeFocused();
});

// The words of the link in focus, when the bar lies over it.
function isCovered(page: Page) {
    return page.evaluate(() => {
        const link = document.activeElement as HTMLElement;
        const bar = document.querySelector('header')!;

        if (link === document.body || bar.contains(link) || getComputedStyle(bar).position === 'static')
            return '';

        return link.getBoundingClientRect().top < bar.getBoundingClientRect().bottom && !link.textContent.includes('Skip') ? link.textContent : '';
    });
}
