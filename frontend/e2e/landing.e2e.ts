// The landing in real browsers: the keyboard and a finger land where they should, the pictures come in without moving the
// page, nothing sticks out, and it works without a script.

import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, EVERY_BROWSER, openLanding, PHONE } from './landing';

const ROWS = 6;

// From the smallest phone we support to an ultrawide.
const WIDTHS = [320, 390, 768, 1024, 1440, 1920, 3440];

test.use({ viewport: DESKTOP });

test('the keyboard always lands on something in sight, and never in a picture', EVERY_BROWSER, async ({ page }) => {
    await openLanding(page);

    const last = page.getByRole('contentinfo').getByRole('link').last();
    const stops: string[] = [];

    while (!(await last.evaluate((link) => link === document.activeElement))) {
        await page.keyboard.press('Tab');

        const focused = page.locator(':focus');

        await expect(focused).toBeInViewport();
        // But for the one that works.
        stops.push(await focused.evaluate((element) => (element.closest('.landing-picture') && !element.matches('[role=radio]') ? 'a picture' : element.tagName)));
        expect(stops.length, stops.join(', ')).toBeLessThan(40);
    }

    expect(stops).not.toContain('a picture');
});

// Firefox scrolls to nothing that shows even in part, and the last buttons are tall: their name was left under the bar.
for (const [width, height] of [[1024, 500], [390, 560]] as const)
    test(`going back up by keyboard, the last buttons' names stay clear of the bar at ${width} × ${height}`, EVERY_BROWSER, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openLanding(page);
        await page.getByRole('contentinfo').getByRole('link').last().focus();

        const door = page.locator('.landing-door').filter({ hasText: 'Try It Now' });

        for (let presses = 0; presses < 30 && !(await door.evaluate((link) => link === document.activeElement)); presses++)
            await page.keyboard.press('Shift+Tab');

        await expect(door).toBeFocused();
        await expect.poll(async () => {
            const [bar, name] = await Promise.all([page.locator('.landing-sticky').boundingBox(), door.locator('strong').boundingBox()]);

            return name!.y - (bar!.y + bar!.height);
        }).toBeGreaterThanOrEqual(0);
    });

test('wakes every picture when it comes near, without moving anything', EVERY_BROWSER, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openLanding(page);

    // The pictures' script waits here until the server's pictures are measured.
    let letThrough = () => {};
    const isMeasured = new Promise<void>((resolve) => {
        letThrough = resolve;
    });

    await page.route('**/*.js', async (route) => {
        await isMeasured;
        await route.continue();
    });

    // Their real heights, not the guess they have while off screen (landing.css).
    await page.addStyleTag({ content: '.landing-far { content-visibility: visible !important; }' });

    const fromServer = await page.locator('.landing-far').elementHandles();
    const before = await pictureHeights(page);

    letThrough();

    for (const [index, picture] of fromServer.entries())
        await expect.poll(() => picture.evaluate((box) => box.isConnected), `picture ${index + 1}`).toBe(false);

    expect(fromServer).toHaveLength(ROWS);
    expect(await pictureHeights(page)).toEqual(before);
});

// Safari scrolls back when the page gets shorter for even a moment, as it does while one picture replaces another.
test('keeps the reader’s place when a picture above it wakes', EVERY_BROWSER, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openLanding(page);

    const last = page.getByRole('main').getByRole('link').last();

    await last.focus();
    // Safari can still place it where it was before the focus scrolled the page: measured then, a page that stays would seem to jump.
    await expect(last).toBeInViewport();

    const before = await last.boundingBox();

    await expect(page.locator('.landing-picture').last().locator('.landing-far')).toHaveCount(0);

    const after = await last.boundingBox();

    expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(20);
    await expect(last).toBeInViewport();
});

test.describe('under a finger', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('the last picture opens nothing', EVERY_BROWSER, async ({ browser, browserName }) => {
        test.skip(browserName === 'firefox', 'Firefox has no phone to emulate');

        const phone = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
        const page = await phone.newPage();

        await openLanding(page);

        const done = page.locator('.landing-step').last().getByText('Done', { exact: true });

        await done.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);

        const { x, y, width, height } = (await done.boundingBox())!;

        for (const across of [0.5, 2, 3])
            await page.touchscreen.tap(x + width * across, y + height / 2);

        await page.waitForTimeout(700);
        await expect(page).toHaveURL('/');
        await phone.close();
    });
});

test('never scrolls sideways, at the largest text size either', async ({ page }) => {
    await openLanding(page);

    for (const textSize of ['', '200']) {
        await page.evaluate((size) => (document.documentElement.dataset.textSize = size), textSize);

        for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            expect(await sticksOut(page), `at ${width}px, text size ${textSize || 'as it comes'}`).toEqual([]);
        }
    }
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('shows every feature and its picture', async ({ page }) => {
        await page.goto('/');

        await expectEveryPicture(page);
    });
});

test('fetches the page behind Try It Now ahead, and no other', async ({ page }) => {
    const ahead = new Set<string>();

    page.on('request', (request) => {
        const { pathname, searchParams } = new URL(request.url());

        if (searchParams.has('_rsc'))
            ahead.add(pathname);
    });
    await openLanding(page);
    await page.keyboard.press('End');
    await page.waitForTimeout(1000);

    expect([...ahead]).toEqual(['/all']);
});

test('Sign In says it is opening while the server thinks', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // An answer that never comes.
    await page.route(/\/sign-in/, () => {});
    await openLanding(page);

    // By address: its name changes to “Opening…” too, as it should.
    const link = page.locator('.landing-bar a[href="/sign-in"]');
    const before = (await link.boundingBox())!;

    await link.click({ noWaitAfter: true });
    await expect(link.getByText('Opening…')).toBeVisible({ timeout: 1500 });

    const during = (await link.boundingBox())!;

    expect([during.width, during.height].map(Math.round)).toEqual([before.width, before.height].map(Math.round));
});

test('the layout switch changes the page under it, its Lemon sliding over as in the app', async ({ page }) => {
    await openLanding(page);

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

async function pictureHeights(page: Page) {
    const heights: number[] = [];

    for (const picture of await page.locator('.landing-picture').all()) {
        await picture.scrollIntoViewIfNeeded();
        heights.push(Math.round((await picture.boundingBox())?.height ?? 0));
    }

    return heights;
}

async function expectEveryPicture(page: Page) {
    const pictures = page.locator('.landing-picture');
    const heights = await pictureHeights(page);

    expect(heights).toHaveLength(ROWS);
    expect(Math.min(...heights)).toBeGreaterThan(300);
    await expect(pictures.nth(2).getByText('Text Settings')).toBeVisible();
    await expect(pictures.nth(5).getByText('Address or topic')).toBeVisible();
}

// A sleeping picture clips what's past its edge, so the page's own width can't tell on its own whether a card is cut off.
function sticksOut(page: Page) {
    return page.evaluate(() => {
        const { clientWidth, scrollWidth } = document.documentElement;
        const parts = [...document.querySelectorAll('.landing-feature-text > *, .landing-part, .landing-tag')].filter((part) => {
            const { left, right, width } = part.getBoundingClientRect();

            return width > 0 && (left < 0 || right > clientWidth);
        });

        return [...(scrollWidth > clientWidth ? [`the page, by ${scrollWidth - clientWidth}px`] : []), ...parts.map((part) => part.textContent.slice(0, 40))];
    });
}

function shownLayout(page: Page) {
    return page.locator('.landing-layouts .article-list').evaluateAll((all) =>
        all
            .filter((list) => getComputedStyle(list.parentElement!).opacity === '1')
            .map((list) => (list as HTMLElement).dataset.layout)
            .join(),
    );
}
