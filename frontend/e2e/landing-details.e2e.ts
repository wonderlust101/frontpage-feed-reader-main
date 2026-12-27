// The landing's finer points, in real browsers: the switch that works, what is pressed answers, and what is shown fits the
// screen it is on.

import { expect, test, type Page } from '@playwright/test';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

test.use({ viewport: DESKTOP });

test.describe('the layout switch', () => {
    test('changes the page under it, its Lemon sliding over as in the app', async ({ page }) => {
        await open(page);

        const row = page.locator('.landing-feature').nth(1);

        await row.scrollIntoViewIfNeeded();

        const layouts = row.getByRole('radiogroup', { name: 'Try a layout' });

        // Its scene ends on Cards.
        await expect(layouts.getByRole('radio', { name: 'Cards' })).toBeChecked({ timeout: 6000 });
        await expect(row.locator('[data-scene]')).toHaveCount(0, { timeout: 6000 });

        for (const name of ['List', 'Media', 'Cards']) {
            const block = layouts.locator('.slide-block');
            const from = (await block.boundingBox())!.x;

            await layouts.getByRole('radio', { name }).click();
            await expect(layouts.getByRole('radio', { name })).toBeChecked();
            await expect.poll(() => shownLayout(page)).toBe(name.toLowerCase());
            await expect.poll(async () => Math.abs((await block.boundingBox())!.x - from)).toBeGreaterThan(20);
        }
    });

    test('works from the keyboard, and is the only thing in a picture that does', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page);

        const cards = page.getByRole('radio', { name: 'Cards' });

        for (let stops = 0; stops < 30 && !(await cards.evaluateAll((all) => all.some((radio) => radio === document.activeElement))); stops += 1)
            await page.keyboard.press('Tab');

        await expect(cards).toBeFocused();
        await expect(cards).toBeInViewport();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('radio', { name: 'List' })).toBeFocused();
        await expect.poll(() => shownLayout(page)).toBe('list');
        await expect(page.locator('.landing-picture [aria-live]')).toHaveText('Shown as a quick list.');

        await page.keyboard.press('Tab');
        await expect(page.locator('.landing-door').first()).toBeFocused();
    });
});

test('tabs and the sheet rise under the mouse and sink when pressed', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));
    await page.locator('.landing-band').evaluate((band) => band.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.evaluate(() => delete document.documentElement.dataset.motion);
    await page.waitForTimeout(700);

    for (const part of ['.landing-deck-tab:nth-child(3)', '.landing-deck [data-place="0"] > .landing-card']) {
        const box = (await page.locator(part).boundingBox())!;
        const top = async () => Math.round(((await page.locator(part).boundingBox())!.y - box.y) * 10) / 10;
        const gap = () => page.locator('.landing-deck').evaluate((deck) => {
            const foot = deck.querySelector('.landing-deck-tab:nth-child(3)')!.getBoundingClientRect().bottom;

            return Math.round(deck.querySelector('[data-place="0"] > .landing-card')!.getBoundingClientRect().top - foot);
        });
        const joined = await gap();

        await page.mouse.move(box.x + 60, box.y + box.height / 2);
        await expect.poll(top, `${part} under the mouse`).toBeLessThan(-1);
        await expect.poll(gap, `${part} under the mouse, tab to sheet`).toBe(joined);
        await page.mouse.down();
        await expect.poll(top, `${part} pressed`).toBeGreaterThan(0);
        await expect.poll(gap, `${part} pressed, tab to sheet`).toBe(joined);
        // Let go elsewhere, so nothing opens.
        await page.mouse.move(5, 500);
        await page.mouse.up();
        await expect.poll(top).toBe(0);
    }
});

test('no feature’s title outgrows the headline, and the last word is no smaller than they are', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    for (const width of [390, 768, 820, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });

        const [headline, feature, closing] = await page.evaluate(() =>
            ['.landing-headline', '.landing-feature-title', '.landing-closing-title'].map((title) =>
                parseFloat(getComputedStyle(document.querySelector(title)!).fontSize),
            ),
        );

        expect(feature!, `at ${width}px`).toBeLessThanOrEqual(width > 960 ? headline! + 1 : Infinity);
        expect(closing!, `at ${width}px`).toBeGreaterThanOrEqual(feature!);
    }
});

test('the pictures fit the screen they are held on', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    for (const [index, size] of [
        [0, PHONE],
        [0, DESKTOP],
        [5, DESKTOP],
    ] as const) {
        await page.setViewportSize(size);

        const cell = page.locator('.landing-feature-cell').nth(index);

        for (let times = 0; times < 2; times += 1) {
            await cell.evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
            await page.waitForTimeout(400);
        }

        const { top, bottom } = await cell.locator('.landing-picture').evaluate((picture) => picture.getBoundingClientRect().toJSON() as DOMRect);

        if (size === PHONE)
            expect(bottom - top, 'the first on a phone').toBeLessThan(size.height - 62);
        else
            expect([top > 62, bottom < size.height], `picture ${index + 1}, from ${Math.round(top)} to ${Math.round(bottom)}`).toEqual([true, true]);
    }
});

test('the last picture’s label comes up on the form’s edge, in sight and over nothing', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    for (const size of [DESKTOP, { width: 1366, height: 650 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size);

        const cell = page.locator('.landing-feature-cell').last();

        for (let times = 0; times < 2; times += 1) {
            await cell.evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
            await page.waitForTimeout(300);
        }

        const [label, form, title, sticker] = await cell.evaluate((element) =>
            ['.landing-picture-link a > span', '.landing-step', '.landing-step h2', '.landing-tag'].map(
                (part) => element.querySelector(part)!.getBoundingClientRect().toJSON() as DOMRect,
            ),
        );

        expect(label!.top, `at ${size.width}px`).toBeGreaterThan(62);
        expect(label!.bottom, `at ${size.width}px`).toBeGreaterThan(form!.top);
        expect(label!.bottom, `at ${size.width}px`).toBeLessThan(title!.top);
        expect(label!.right, `at ${size.width}px`).toBeLessThanOrEqual(form!.right);
        expect(label!.left, `at ${size.width}px`).toBeGreaterThan(sticker!.right);
    }
});

test('says what a feed is in the first feature, and how many real ones there are', async ({ page }) => {
    await open(page);

    await expect(page.locator('.landing-feature-text').first()).toContainText('A feed is just a site’s list of new stories.');
    await expect(page.locator('.landing-door').first()).toContainText('We’ve already added 97 real feeds, so there’s plenty to read.');
    await expect(page.locator('.landing-band-note')).toContainText('The ones in Try It Now are real, all 97 of them.');
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Try It Now' })).toHaveCount(0);
});

async function open(page: Page) {
    await page.goto('/', { waitUntil: 'networkidle' });
}

function shownLayout(page: Page) {
    return page.locator('.landing-layouts .article-list').evaluateAll((all) =>
        all
            .filter((list) => getComputedStyle(list.parentElement!).opacity === '1')
            .map((list) => (list as HTMLElement).dataset.layout)
            .join(),
    );
}
