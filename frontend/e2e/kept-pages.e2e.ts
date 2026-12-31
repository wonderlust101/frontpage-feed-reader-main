// Pages Next keeps, hidden, while the reader is on another: what they left on one is still there, and nothing it had open
// stands in the way of the next. Signed in, by the answers of reader-api.ts.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER, openPage, PHONE } from './landing';

test.use({ viewport: PHONE });

test('Settings keeps a search for the reader’s return, and no sheet stays open behind them', EVERY_BROWSER, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);

    const toSubscriptions = page.getByRole('main').getByRole('link', { name: /^Subscriptions/ });
    const search = page.getByRole('searchbox', { name: 'Search feeds and categories' });
    const isSameLoad = () => page.evaluate(() => 'isSameLoad' in window);

    // A press loads the page in full when React hasn't taken the link over yet, or when Next's request for the page's data
    // fails. Nothing is kept across that, so such a visit is made again. What was kept is judged below, once: an empty search
    // there is a real loss.
    let kept = '';

    await expect(async () => {
        await openPage(page, '/settings');
        await page.evaluate(() => Object.assign(window, { isSameLoad: true }));
        await toSubscriptions.click();
        await expect(search).toBeVisible();
        expect(await isSameLoad()).toBe(true);

        await search.fill('orbit');
        await page.getByRole('button', { name: 'change the view and sort' }).click();
        await expect(page.locator('dialog[open]')).toHaveCount(1);

        await page.goBack();
        await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
        await expect(page.locator('dialog[open]')).toHaveCount(0);

        // A sheet left open would block this press.
        await toSubscriptions.click();
        kept = await search.inputValue();
        // After the read: a full load can still come once the page shows.
        expect(await isSameLoad()).toBe(true);
    }).toPass();

    expect(kept).toBe('orbit');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
});
