// The welcome with the keyboard only, on the smallest phone: picking, changing and following, with whatever has the focus in
// sight and never under the bar with the buttons. On the design system's page, which needs no API.

import { expect, test, type Page } from '@playwright/test';
import { EVERY_BROWSER, openPage } from './landing';

test('two moods picked, a feed turned off and Follow pressed, all by keyboard', EVERY_BROWSER, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openPage(page, '/design-system/welcome');

    await tabTo(page, 'Feed Me');
    await page.keyboard.press('Space');
    await tabTo(page, 'Teach Me Something');
    await page.keyboard.press('Space');
    await tabTo(page, 'See My Feeds');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'Meet Your Feeds' })).toBeFocused();
    // The buttons ignore presses for 300 ms after a page turns, and a test is that fast.
    await page.waitForTimeout(300);

    // One Tab stop for the strip: the arrow opens the second mood.
    await tabTo(page, 'Feed Me');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Teach Me Something' })).toHaveAttribute('aria-selected', 'true');

    await tabTo(page, 'Orbit Daily');
    await page.keyboard.press('Space');
    await expect(page.getByRole('checkbox', { name: 'Orbit Daily' })).not.toBeChecked();

    // Three feeds of each of the four categories, less one.
    await tabTo(page, 'Follow 11 Feeds');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t Follow Those Feeds' })).toBeVisible();
});

// Tabs on until the control with this name has the focus, and checks every stop on the way.
async function tabTo(page: Page, name: string) {
    for (let stops = 0; stops < 40; stops++) {
        await page.keyboard.press('Tab');

        // Firefox scrolls to it a moment later.
        await expect.poll(() => page.evaluate(whatIsHidden)).toBeNull();

        if ((await page.evaluate(focusedName)).includes(name))
            return;
    }

    throw new Error(`Tab never reached ${name}`);
}

// Where the focused control is when it isn't whole on the screen, or lies under the bar.
function whatIsHidden(): string | null {
    const focused = document.activeElement as HTMLElement;
    const bar = document.querySelector('.welcome-bar')!;
    const { top, bottom } = focused.getBoundingClientRect();
    const end = bar.contains(focused) ? window.innerHeight : bar.getBoundingClientRect().top + 1;

    return top >= 0 && bottom <= end ? null : `${focused.tagName} ${top} to ${bottom}, the bar at ${end}`;
}

function focusedName(): string {
    const focused = document.activeElement as HTMLInputElement;

    return `${focused.getAttribute('aria-label') ?? ''} ${(focused.labels?.[0] ?? focused).textContent}`;
}
