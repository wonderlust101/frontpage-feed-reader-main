// The new articles button, on the design system's page: that it fits, and that each tap and key lands where it should.

import { expect, test, type Page } from '@playwright/test';
import { EVERY_BROWSER, openPage, PHONE } from './landing';

const SHOW = /^Show \d+ New Articles$/;

async function openButton(page: Page) {
    await openPage(page, '/design-system');
    await page.locator('.new-articles-frame').scrollIntoViewIfNeeded();
}

for (const size of ['100', '200']) {
    test(`stays inside its box from 320 to 1440px, at ${size}% text`, async ({ page }) => {
        await openButton(page);
        await page.evaluate((textSize) => document.documentElement.setAttribute('data-text-size', textSize), size);

        for (const width of [320, 390, 640, 768, 1440]) {
            await page.setViewportSize({ width, height: 800 });

            const overflow = await page.locator('.new-articles-frame').evaluate((frame) => {
                // How far `inner` sticks out of `outer`, on its worst side.
                function out(inner: Element, outer: Element) {
                    const [i, o] = [inner.getBoundingClientRect(), outer.getBoundingClientRect()];

                    return Math.max(o.left - i.left, i.right - o.right, o.top - i.top, i.bottom - o.bottom);
                }

                return {
                    box: out(frame, frame.closest('.contain-layout')!),
                    piece: Math.max(...[...frame.querySelectorAll('button, svg, button > span')].map((part) => out(part, frame))),
                };
            });

            expect(overflow.box, `out of its box at ${width}px`).toBeLessThanOrEqual(0);
            expect(overflow.piece, `a part out of the piece at ${width}px`).toBeLessThanOrEqual(0);
        }
    });
}

test('Tab reaches Show, then Dismiss, each with a ring', EVERY_BROWSER, async ({ page, browserName }) => {
    await openButton(page);
    await page.getByRole('button', { name: '2 More Arrive' }).focus();

    // Safari's Tab skips buttons unless its owner says otherwise; Option with it doesn't.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';

    for (const name of [SHOW, 'Dismiss']) {
        const button = page.locator('.new-articles').getByRole('button', { name });

        await page.keyboard.press(tab);
        await expect(button).toBeFocused();
        expect(await button.evaluate((element) => getComputedStyle(element, '::before').outlineStyle)).toBe('solid');
    }
});

test.describe('under a finger', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('each half presses only itself', EVERY_BROWSER, async ({ page }) => {
        await openButton(page);

        for (const half of [SHOW, 'Dismiss']) {
            const button = page.locator('.new-articles').getByRole('button', { name: half });

            await button.tap();
            await expect(page.locator('.new-articles')).toHaveCount(0);
            await page.getByRole('button', { name: '2 More Arrive' }).tap();
            await expect(button).toBeVisible();
        }
    });

    test('a near miss, between the two or around them, presses nothing', EVERY_BROWSER, async ({ page, browserName }) => {
        await openButton(page);

        const frame = (await page.locator('.new-articles-frame').boundingBox())!;
        const dismiss = (await page.locator('.new-articles-dismiss').boundingBox())!;
        const misses = [{ where: 'between', x: dismiss.x - 4, y: frame.y + 20 }];

        // Playwright's Firefox is never a touch screen, so it has no ring around the piece.
        if (browserName !== 'firefox') {
            misses.push(
                { where: 'above', x: frame.x + 40, y: frame.y - 8 },
                { where: 'left', x: frame.x - 8, y: frame.y + 20 },
                { where: 'past ×', x: frame.x + frame.width + 10, y: frame.y + 20 },
                { where: 'under', x: frame.x + 40, y: frame.y + frame.height + 8 },
            );
        }

        for (const { where, x, y } of misses) {
            expect(await page.evaluate((at) => document.elementFromPoint(at.x, at.y)?.className, { x, y }), where).toBe('new-articles-guard');
            await page.touchscreen.tap(x, y);
            await expect(page.locator('.new-articles'), where).toHaveCount(1);
        }
    });
});
