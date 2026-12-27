// What the browser tests of the public pages share.

import type { Page } from '@playwright/test';

export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

// For what browsers do differently: scrolling, the keyboard, touch. Everything else runs in Chromium alone.
export const EVERY_BROWSER = { tag: '@every-browser' };

export function openLanding(page: Page) {
    return openPage(page, '/');
}

// Opens a page and waits for its last part. The server sends the signed-in or signed-out links a moment later, and React
// swaps them in: until then a test may find a link twice, or hold one that is on its way out.
export async function openPage(page: Page, path: string) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !document.querySelector('template[id^="B:"], [hidden][id^="S:"]'));
}
