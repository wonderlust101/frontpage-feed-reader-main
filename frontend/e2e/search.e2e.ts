// The search in a low window (a phone on its side, a laptop at 150%): its results end inside the box, or the last of them
// could never be scrolled to. Signed in, by the answers of reader-api.ts.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER, openPage } from './landing';

for (const [width, height] of [[844, 340], [910, 425], [1280, 900]] as const)
    test(`the results stay inside the search at ${width} × ${height}`, async ({ page, context, baseURL }) => {
        await page.setViewportSize({ width, height });
        await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);
        await openPage(page, '/all/x7Kp2mQa');
        await page.keyboard.press('Control+k');
        await page.getByRole('combobox', { name: 'Search and Jump' }).fill('orbit');

        const past = await page.getByRole('listbox', { name: 'Results' }).evaluate((list) => (
            list.parentElement!.getBoundingClientRect().bottom - list.closest('dialog')!.getBoundingClientRect().bottom
        ));

        // Its own edge apart.
        expect(past).toBeLessThanOrEqual(1);
    });

test('the wheel over the open search leaves the page behind it still', EVERY_BROWSER, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);
    await openPage(page, '/all/x7Kp2mQa');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox', { name: 'Search and Jump' })).toBeVisible();

    const width = await page.evaluate(() => document.body.clientWidth);

    // Over the search, and over the page around it.
    for (const [x, y] of [[640, 160], [60, 600]] as const) {
        await page.mouse.move(x, y);
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(300);
    }

    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox', { name: 'Search and Jump' })).toBeHidden();
    expect(await page.evaluate(() => document.body.clientWidth)).toBe(width);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
