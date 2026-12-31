// Dragging in the phone drawer, whose logo and account row are drawn over the list: only a browser can tell what is on top.
// Signed in, with the full sidebar of reader-api.ts.

import { expect, test, type Page } from '@playwright/test';
import { openPage } from './landing';

const row = (page: Page, name: string) => page.locator('[data-category-list] a[data-row-link]').filter({ hasText: name }).locator('visible=true').first();

const toggle = (page: Page, name: string) => page.getByRole('button', { name: `feeds in ${name}`, exact: false }).locator('visible=true').first();

// Until React has taken the page over, a press does nothing.
async function openReady(page: Page) {
    await openPage(page, '/all');
    await expect.poll(() => page.getByRole('button', { name: 'Open Menu', includeHidden: true }).evaluate((button) => Object.keys(button).some((key) => key.startsWith('__reactProps')))).toBe(true);
}

test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'better-auth.session_token', value: 'many-feeds', url: baseURL }]);
});

// Moves in small steps, as a hand does: the drag starts after 6px, and hears of the rows it passes.
async function carry(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y + 10, { steps: 3 });
    // The pickup folds the lists and is measured over a few frames.
    await page.waitForTimeout(200);
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.waitForTimeout(100);
}

async function middleOf(page: Page, name: string) {
    const box = (await row(page, name).boundingBox())!;

    return { x: box.x + 60, y: box.y + box.height / 2 };
}

test('in the phone drawer, a feed let go over the account row stays where it was', async ({ page }) => {
    const filed: string[] = [];

    page.on('request', (request) => request.url().endsWith('/api/subscriptions/category') && filed.push(request.postData() ?? ''));
    await page.setViewportSize({ width: 390, height: 664 });
    await openReady(page);
    await page.getByRole('button', { name: 'Open Menu' }).click();
    await toggle(page, 'Category 1').click();

    const account = (await page.locator('dialog [data-account="row"]').boundingBox())!;

    await carry(page, await middleOf(page, 'Feed 3'), { x: 120, y: account.y + 30 });
    await expect(page.locator('.drag-chip')).not.toContainText('Category');
    await page.mouse.up();
    await page.waitForTimeout(300);

    expect(filed).toEqual([]);
});

// The mouse goes down, slips and comes up before the page has drawn a thing: all three are sent without waiting. In
// Chromium only: Playwright's own mouse waits after each.
test('a press that slips on a row leaves the page working', async ({ page }) => {
    await openPage(page, '/all');
    await expect.poll(() => row(page, 'Category 2').evaluate((link) => Object.keys(link).some((key) => key.startsWith('__reactProps')))).toBe(true);

    const mouse = await page.context().newCDPSession(page);
    const { x, y } = await middleOf(page, 'Category 1');
    const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', by = 0) => mouse.send('Input.dispatchMouseEvent', { type, x, y: y + by, button: 'left', buttons: 1, clickCount: 1 });

    for (let slip = 0; slip < 5; slip++) {
        await Promise.all([send('mousePressed'), send('mouseMoved', 9), send('mouseReleased', 9)]);
        await page.waitForTimeout(300);
        await expect(page.locator('[data-dragging]')).toHaveCount(0);
    }

    await row(page, 'Category 2').click();
    await expect(page).toHaveURL('/category/category-2');
});
