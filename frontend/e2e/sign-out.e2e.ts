// Signing out on a shared computer that has lost its connection, against the real API (as journey.e2e.ts): the articles go at
// once, and what stays in the browser opens nothing, for somebody who knows where to look either.

import { expect, test } from '@playwright/test';
import { EVERY_BROWSER } from './landing';

const API = 'http://localhost:3220';

test('signing out offline closes every tab, and the cookie left behind opens nothing', EVERY_BROWSER, async ({ page, context, baseURL, browser, browserName }) => {
    page.setDefaultTimeout(10_000);

    const cookieNames = async () => (await context.cookies()).map(({ name }) => name);
    const signedOut = { level: 1, name: 'You’re Signed Out' } as const;

    await context.addCookies([{ name: 'real-api', value: '1', url: baseURL }]);

    const signUp = await context.request.post(`${API}/api/auth/sign-up/email`, {
        headers: { Origin: baseURL! },
        data: { name: 'Sam Rivera', email: `out-${browserName}-${Date.now()}@example.com`, password: 'a password of my own' },
    });

    expect(signUp.status()).toBe(200);

    const otherTab = await context.newPage();

    await otherTab.goto('/settings', { waitUntil: 'networkidle' });
    await page.goto('/settings/reading', { waitUntil: 'networkidle' });
    await page.getByRole('navigation', { name: 'Settings pages' }).getByRole('link', { name: 'Settings', exact: true }).click();

    for (const tab of [otherTab, page])
        await expect(tab.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

    await context.setOffline(true);
    await page.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();

    for (const tab of [page, otherTab]) {
        await expect(tab.getByRole('heading', signedOut)).toBeVisible();
        await expect(tab.getByText('Sam Rivera')).toHaveCount(0);
    }

    await expect(page.getByRole('heading', signedOut)).toBeFocused();

    // Back leads to a page Next still has, which stays closed, its name out of the tab's title.
    await page.goBack();
    await expect(page).toHaveURL(/\/settings\/reading$/);
    await expect(page.getByRole('heading', signedOut)).toBeVisible();
    await expect(page).toHaveTitle('You’re Signed Out · Frontpage');
    expect(await cookieNames()).toContain('better-auth.session_token');
    expect(await cookieNames()).not.toContain('frontpage-page-key');

    // Everything this browser still holds, in one that has a connection.
    const elsewhere = await browser.newContext();

    await elsewhere.addCookies(await context.cookies());
    expect((await elsewhere.request.get(`${API}/api/categories`)).status()).toBe(401);
    expect(await (await elsewhere.request.get(`${API}/api/auth/get-session`)).json()).toBeNull();

    // The landing page doesn't take them for a signed-in reader either.
    const landing = await elsewhere.newPage();

    await landing.goto(baseURL!);
    await expect(landing.getByRole('link', { name: 'Sign In' }).first()).toBeVisible();

    // Always in the page, seen or not, and twice until the server's answer has taken its place.
    const signedInLine = landing.getByText('You’re already signed in');

    await expect(signedInLine).toHaveCount(1);
    await expect(signedInLine).toBeHidden();
    await elsewhere.close();

    // Back online the server ends the session, and every tab goes on to the landing page.
    await context.setOffline(false);

    for (const tab of [page, otherTab]) {
        await expect(tab).toHaveURL(`${baseURL}/`);
        await expect(tab.getByRole('link', { name: 'Sign In' }).first()).toBeVisible();
    }

    expect(await cookieNames()).not.toContain('better-auth.session_token');
});
