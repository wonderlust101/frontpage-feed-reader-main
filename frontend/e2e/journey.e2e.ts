// A new reader's first minutes, against the real API with a database in memory (backend/test/helpers/serve-app.ts): sign up,
// confirm, follow a feed, read an article, mark the rest as read. Everything else here answers from a script.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER } from './landing';

// The real API's own address, for what only this test may ask it.
const REAL_API = 'http://127.0.0.1:3221';

test('sign up, confirm, follow, read, mark as read', EVERY_BROWSER, async ({ page, context, baseURL, request, browserName }) => {
    // A hang shows here, not after the 30 seconds a test has.
    page.setDefaultTimeout(10_000);

    const email = `sam-${browserName}-${Date.now()}@example.com`;
    const unread = page.getByRole('main').getByText(/^\d+ unread$/).first();

    await context.addCookies([{ name: 'real-api', value: '1', url: baseURL }]);

    await page.goto('/sign-up', { waitUntil: 'networkidle' });
    await page.getByLabel('Name').fill('Sam Rivera');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('a password of my own');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page.getByRole('heading', { name: 'Confirm Your Email' })).toBeVisible();

    const { code, feedUrl } = (await (await request.get(`${REAL_API}/emailed-code`, { params: { email } })).json()) as { code: string; feedUrl: string };

    // Typed: a code put in whole counts as pasted, and sends itself.
    await page.getByLabel('Code').pressSequentially(code);
    await page.getByRole('button', { name: 'Confirm Email' }).click();

    await expect(page.getByRole('heading', { name: 'Welcome, Sam!' })).toBeVisible();
    await page.getByRole('button', { name: 'Skip for Now' }).click();

    await page.getByRole('button', { name: 'Add Feed' }).first().click();
    await page.getByRole('dialog').getByRole('textbox').first().fill(feedUrl);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Journey Weekly' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(unread).toHaveText('3 unread');

    await page.getByRole('link', { name: 'Unread, Story 1' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Story 1' })).toBeVisible();
    await expect(page.getByText('What story 1 has to say.').first()).toBeVisible();

    await page.goBack();
    await expect(unread).toHaveText('2 unread');

    await page.getByRole('button', { name: 'Mark 2 as Read' }).click();
    // The question before it, whose button says the same.
    await page.getByRole('dialog').getByRole('button', { name: /Mark/ }).click();
    await expect(page.getByRole('main').getByText('All caught up').first()).toBeVisible();

    // Read again from the server: it was saved, not only shown.
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('main').getByText('All caught up').first()).toBeVisible();
});
