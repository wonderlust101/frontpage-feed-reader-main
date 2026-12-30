// Pages Next keeps, hidden, while the reader is on another: what they left on one is still there, and nothing it had open
// stands in the way of the next. Signed in, by the answers of reader-api.ts.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER, openPage, PHONE } from './landing';

test.use({ viewport: PHONE });

test('Settings keeps a search for the reader’s return, and no sheet stays open behind them', EVERY_BROWSER, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'any', url: baseURL }]);
    await openPage(page, '/settings');

    const toSubscriptions = page.getByRole('main').getByRole('link', { name: /^Subscriptions/ });

    // Until React has taken the link over, a press loads the page in full, and nothing is kept across that.
    await expect.poll(() => toSubscriptions.evaluate((link) => Object.keys(link).some((key) => key.startsWith('__reactProps')))).toBe(true);
    await toSubscriptions.click();

    const search = page.getByRole('searchbox', { name: 'Search feeds and categories' });

    await search.fill('orbit');
    await page.getByRole('button', { name: 'change the view and sort' }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(1);

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(0);

    // A sheet left open would block this press.
    await toSubscriptions.click();
    await expect(search).toHaveValue('orbit');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
});
