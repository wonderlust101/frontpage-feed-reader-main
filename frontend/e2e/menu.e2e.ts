// The menu over a long page, under a finger: a swipe in it never moves the page behind. Signed in, by the answers of
// reader-api.ts. In Chromium only: the others can't be sent a real swipe.

import { expect, test, type Page } from '@playwright/test';
import { openPage, PHONE } from './landing';

test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

test('swiping in the open menu leaves the page behind it still, and the page scrolls again after', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);
    await openPage(page, '/all/x7Kp2mQa');
    await page.getByRole('button', { name: 'Open Menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();

    for (let i = 0; i < 3; i++)
        await swipeUp(page);

    expect(await scrollTop(page)).toBe(0);

    await page.getByRole('button', { name: 'Close Menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
    await swipeUp(page);
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
});

const scrollTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

async function swipeUp(page: Page) {
    const touch = await page.context().newCDPSession(page);
    const x = PHONE.width / 2;

    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 650 }] });

    for (let y = 600; y >= 200; y -= 50)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });

    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // What a finger leaves behind keeps rolling for a moment.
    await page.waitForTimeout(500);
}
