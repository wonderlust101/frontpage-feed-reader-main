// A tour's step and a tip on the design system's page: beside their control, gone and back with it, ended by Escape, and
// still to be pressed with large text on a small screen. The rest needs no browser: test/features/hints/.

import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, EVERY_BROWSER, openPage } from './landing';

const SMALL_PHONE = { width: 320, height: 640 };

const bubble = (page: Page) => page.locator('.hint-bubble');

// Safari's Tab skips buttons unless its owner says otherwise; Option with it doesn't.
const tabIn = (browserName: string) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

async function start(page: Page, name: 'Show a Step' | 'Show a Tip') {
    await openPage(page, '/design-system');

    const button = page.getByRole('button', { name });

    await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await button.click();
    await expect(bubble(page)).toBeVisible();
    // Glided in.
    await expect.poll(() => bubble(page).evaluate((element) => element.getAnimations().length)).toBe(0);
}

// Whole on the screen, over neither its control nor the story's headline.
async function expectBesideControl(page: Page, control: string) {
    const { covered, out } = await bubble(page).evaluate((element, name) => {
        const about = document.querySelector(`[data-tour="${name}"]`)!;
        const own = element.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;

        return {
            covered: [about, about.closest('article')?.querySelector('h4')].filter((part) => {
                const box = part?.getBoundingClientRect();

                return box && own.left < box.right && own.right > box.left && own.top < box.bottom && own.bottom > box.top;
            }).length,
            out: Math.max(-own.left, -own.top, own.right - clientWidth, own.bottom - clientHeight),
        };
    }, control);

    expect(covered).toBe(0);
    expect(out).toBeLessThanOrEqual(0);
}

for (const viewport of [SMALL_PHONE, DESKTOP]) {
    test.describe(`at ${viewport.width}px`, EVERY_BROWSER, () => {
        test.use({ viewport });

        test('a step takes the focus and lets it go on, leaves and returns with its control, and ends with Escape', async ({ page, browserName }) => {
            await start(page, 'Show a Step');
            await expect(page.getByRole('dialog', { name: 'This Dot Means New' })).toBeFocused();
            await expectBesideControl(page, 'demo-story-dot');

            const tab = tabIn(browserName);

            for (const name of ['End Tour', 'Next']) {
                await page.keyboard.press(tab);
                await expect(bubble(page).getByRole('button', { name })).toBeFocused();
            }

            await page.keyboard.press(tab);
            await expect(page.locator('[data-tour="demo-follow"]')).toBeFocused();
            await expect(bubble(page)).toBeVisible();

            const y = await page.evaluate(() => window.scrollY);

            await page.evaluate(() => window.scrollBy({ top: window.innerHeight, behavior: 'instant' }));
            await expect(bubble(page)).toBeHidden();
            await expect(page.locator('.hint-ring')).toBeHidden();
            await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
            await expect(bubble(page)).toBeVisible();
            await expectBesideControl(page, 'demo-story-dot');

            await page.keyboard.press('Escape');
            await expect(bubble(page)).toHaveCount(0);
            await expect(page.getByRole('button', { name: 'Show a Step' })).toBeFocused();
        });

        test('a tip leaves the page where it is, Tab goes from what it is about to Got It, and that puts the focus back there', async ({ page, browserName }) => {
            await start(page, 'Show a Tip');
            await expect(bubble(page)).not.toBeFocused();
            await expectBesideControl(page, 'demo-follow');

            const follow = page.locator('[data-tour="demo-follow"]');
            const gotIt = page.getByRole('button', { name: 'Got It' });

            // The page has the bubble elsewhere: the browser goes by what it was opened from.
            await follow.focus();
            await page.keyboard.press(tabIn(browserName));
            await expect(gotIt).toBeFocused();
            await page.keyboard.press(`Shift+${tabIn(browserName)}`);
            await expect(follow).toBeFocused();

            await gotIt.click();
            await expect(bubble(page)).toHaveCount(0);
            await expect(follow).toBeFocused();
        });
    });
}

test.describe('with 200% text at 320px', EVERY_BROWSER, () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test('the bubble fits the screen and Next can be pressed', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('frontpage-text-size', '200'));
        await start(page, 'Show a Step');

        const box = (await bubble(page).boundingBox())!;

        expect(box.y + box.height).toBeLessThanOrEqual(568);
        await page.getByRole('button', { name: 'Next' }).click();
        await expect(bubble(page)).toHaveCount(0);
    });
});
