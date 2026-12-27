// The landing in real browsers: each feature gets its screen, nothing sticks out, the keyboard always lands on something
// visible, and the pictures are there with no script, or when theirs can't load.

import { expect, test, type Page } from '@playwright/test';

const ROWS = 6;
const LEAST_GAP = 160;

// From the smallest phone we support to an ultrawide.
const WIDTHS = [320, 390, 768, 1024, 1440, 1920, 3440];
const LARGE_TEXT_WIDTHS = [320, 390, 768, 1024, 1440, 1920, 2560];

// Pictures far off screen are skipped on phones only (landing.css), so what wakes them is tested on both.
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };

test('gives each feature a screen of its own on a desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/');
    await pictureHeights(page);

    const heights = await page.locator('.landing-feature').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));

    expect(heights).toEqual(Array.from({ length: ROWS }, () => 1080));
});

test('keeps features apart on a short desktop screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await pictureHeights(page);

    const rows = await page.locator('.landing-feature').evaluateAll((all) =>
        all.map((row) => {
            const boxes = [...row.children].map((part) => part.getBoundingClientRect());

            return { top: Math.min(...boxes.map((box) => box.top)), bottom: Math.max(...boxes.map((box) => box.bottom)) };
        }),
    );
    const gaps = rows.slice(1).map((row, index) => Math.round(row.top - (rows[index]?.bottom ?? 0)));

    expect(gaps).toHaveLength(ROWS - 1);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(LEAST_GAP);
});

test('never scrolls sideways', async ({ page }) => {
    await page.goto('/');

    for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        expect(await sticksOut(page), `at ${width}px`).toEqual([]);
    }
});

// The reader's own setting, and the browser's.
for (const [setting, enlarge] of [
    ['the largest text size', () => (document.documentElement.dataset.textSize = '200')],
    ['a browser font of 32px', () => (document.documentElement.style.fontSize = '32px')],
] as const) {
    test(`never scrolls sideways at ${setting}`, async ({ page }) => {
        await page.goto('/');
        await page.evaluate(enlarge);

        for (const width of LARGE_TEXT_WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            expect(await sticksOut(page), `at ${width}px`).toEqual([]);
        }
    });
}

test('shows where the keyboard is, and never goes into a picture', async ({ page }) => {
    await page.goto('/');

    const last = page.getByRole('main').getByRole('link').last();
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

test('Tab goes on from where someone clicked, not from the top', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const title = page.getByRole('heading', { name: 'Get Comfy and Read' });

    await title.scrollIntoViewIfNeeded();
    await title.click();
    await page.keyboard.press('Tab');

    await expect(page.locator('.landing-door').first()).toBeFocused();
});

test('Skip to Content goes past the header', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to Content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');

    await expect(page.getByRole('main').getByRole('link').first()).toBeFocused();
});

// The ring is drawn 5px outside the link (globals.css).
for (const [device, size] of Object.entries({ phone: PHONE, desktop: DESKTOP })) {
    test(`shows the whole ring around the first and the last link on a ${device}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize(size);
        await page.goto('/', { waitUntil: 'networkidle' });

        const first = page.locator('.landing-bar').getByRole('link', { name: 'Sign In' });
        const last = page.getByRole('contentinfo').getByRole('link').last();

        await first.focus();
        expect((await first.boundingBox())?.y).toBeGreaterThanOrEqual(5);

        await last.focus();

        const box = await last.boundingBox();

        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(size.height - 5);
    });
}

test('fetches the page behind Try It Now ahead, and no other', async ({ page }) => {
    const ahead = new Set<string>();

    page.on('request', (request) => {
        const { pathname, searchParams } = new URL(request.url());

        if (searchParams.has('_rsc'))
            ahead.add(pathname);
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('End');
    await page.waitForTimeout(1000);

    expect([...ahead]).toEqual(['/all']);
});

test('the picture of a feed being added leads a mouse to an account', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const picture = page.locator('.landing-feature').last().locator('.landing-picture');

    await picture.scrollIntoViewIfNeeded();
    await picture.hover({ force: true });
    await expect(page.locator('.landing-picture-link a > span')).toHaveCSS('opacity', '1');
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL('/sign-up');
});

test('a big button rises under the mouse and sinks when pressed, as Try It Now does', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const door = page.locator('.landing-door').first();
    // How far its face stands above its place.
    const height = () => door.evaluate((link) => Math.round(link.getBoundingClientRect().top - link.firstElementChild!.getBoundingClientRect().top));

    await door.scrollIntoViewIfNeeded();
    expect(await height()).toBe(0);
    await door.hover();
    await expect.poll(height).toBeGreaterThan(3);
    await page.mouse.down();
    await expect.poll(height).toBe(0);
    await page.mouse.move(5, 5);
    await page.mouse.up();

    await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));
    await door.hover();
    await page.waitForTimeout(300);
    expect(await height()).toBe(0);
});

test('a phone’s bar has Sign In too, and no phone is shown a key it doesn’t have', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' }));

    const bar = page.locator('.landing-sticky');

    await expect(bar.getByRole('link', { name: 'Sign In' })).toBeVisible();
    await expect(bar.getByRole('link', { name: 'Try It Now' })).toBeVisible();
    await expect(page.locator('.landing-search')).toBeHidden();
});

for (const [device, size] of Object.entries({ phone: PHONE, desktop: DESKTOP })) {
    test(`wakes every picture when it comes near on a ${device}, without moving anything`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto('/', { waitUntil: 'networkidle' });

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
}

// Safari scrolls back when the page gets shorter for even a moment, as it does while one picture replaces another.
for (const [device, size] of Object.entries({ phone: PHONE, desktop: DESKTOP })) {
    test(`keeps the reader’s place on a ${device} when a picture above it wakes`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto('/', { waitUntil: 'networkidle' });

        const last = page.getByRole('main').getByRole('link').last();

        await last.focus();

        const before = await last.boundingBox();

        await expect(page.locator('.landing-picture').last().locator('.landing-far')).toHaveCount(0);

        const after = await last.boundingBox();

        expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(20);
        await expect(last).toBeInViewport();
    });
}

// On a phone, a picture off screen has a guessed height (landing.css). Too far off, and Safari jumps as someone scrolls up.
for (const width of [360, 390, 430]) {
    test(`guesses each picture’s height about right at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/', { waitUntil: 'networkidle' });

        const guessed = await page.locator('.landing-picture').evaluateAll((all) => all.map((picture) => picture.getBoundingClientRect().height));

        await page.addStyleTag({ content: '.landing-far { content-visibility: visible !important; }' });

        const real = await pictureHeights(page);
        const misses = real.map((height, index) => Math.abs(height - (guessed[index] ?? 0)));

        expect(Math.max(...misses), `guessed ${guessed.join(', ')}; real ${real.join(', ')}`).toBeLessThanOrEqual(75);
    });
}

test('keeps the pictures when their script can’t load', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    let blocked = 0;

    await page.route('**/*.js', (route) => {
        blocked += 1;

        return route.abort();
    });
    await pictureHeights(page);
    await expect.poll(() => blocked).toBeGreaterThan(0);

    await expectEveryPicture(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('All the News You Asked For.');
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('shows every feature and its picture', async ({ page }) => {
        await page.goto('/');

        await expectEveryPicture(page);
    });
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
    await expect(pictures.nth(5).getByText('Site or feed address')).toBeVisible();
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
