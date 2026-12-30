// The search in a low window (a phone on its side, a laptop at 150%): its results end inside the box, or the last of them
// could never be scrolled to. Signed in, by the answers of reader-api.ts.

import { expect, test } from '@playwright/test';
import { openPage } from './landing';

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
