// The privacy page in real browsers: people can get to it, read it at any size, and always see where the keyboard is.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER, openLanding, openPage } from './landing';

const WIDTHS = [320, 390, 768, 1024, 1440, 2560];

test('is one press away from the end of the landing', async ({ page }) => {
    await openLanding(page);
    await page.locator('.landing-footer').getByRole('link', { name: 'Privacy' }).click();

    await expect(page).toHaveURL('/privacy');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('nothing sticks out past the edge, at the largest text size either', async ({ page }) => {
    await openPage(page, '/privacy');

    for (const textSize of ['', '200']) {
        await page.evaluate((size) => (document.documentElement.dataset.textSize = size), textSize);

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            expect(await page.evaluate(sticksOut), `at ${width}px, text size ${textSize || 'as it comes'}`).toEqual([]);
        }
    }
});

test('the keyboard never stays behind the bar, going down or back up', EVERY_BROWSER, async ({ page }) => {
    // At the phone sizes the bar would hide the link to the page's history on the way back up, were it not for landing.css's
    // scroll padding: all of its first line, a part of it (which Firefox leaves there), and at the lowest height with a bar.
    for (const size of [{ width: 1024, height: 640 }, { width: 390, height: 430 }, { width: 390, height: 437 }, { width: 390, height: 416 }]) {
        await page.setViewportSize(size);
        await openPage(page, '/privacy');

        const stops = await page.locator('a:visible').count();

        for (const key of ['Tab', 'Shift+Tab']) {
            for (let stop = 1; stop <= stops; stop += 1) {
                await page.keyboard.press(key);
                // Safari moves the focus first and the page a moment later.
                await expect.poll(() => page.evaluate(coveredLink), `${key} ${stop} at ${size.width}px`).toBe('');
            }
        }
    }
});

// Run in the page, which cuts off what is too wide instead of scrolling. Stickers may run off it.
function sticksOut() {
    const { clientWidth, scrollWidth } = document.documentElement;
    const parts = [...document.querySelectorAll('header a, main :is(h1, h2, p, li, dt, dd, a), footer a')].filter((part) => {
        const { left, right, width } = part.getBoundingClientRect();

        return width > 1 && !part.closest('[inert]') && (left < -1 || right > clientWidth + 1);
    });

    return [...(scrollWidth > clientWidth ? ['the page'] : []), ...parts.map((part) => part.textContent.slice(0, 40))];
}

// Run in the page: the words of the link in focus, when the bar lies over it. "Skip to Content" lies over the bar.
function coveredLink() {
    const link = document.activeElement as HTMLElement;
    const bar = document.querySelector('header')!;

    if (link === document.body || bar.contains(link) || link.textContent.includes('Skip'))
        return '';

    return link.getBoundingClientRect().top < bar.getBoundingClientRect().bottom ? link.textContent : '';
}
