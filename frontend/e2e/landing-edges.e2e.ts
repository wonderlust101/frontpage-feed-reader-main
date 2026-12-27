// The landing at its edges, in real browsers: in-between widths, a press right on a button's edge, brisk keys, a slow server,
// touch where there is no mouse, large zoom and the dark.

import { expect, test, type Locator, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

test.use({ viewport: DESKTOP });

test.describe('under a finger', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('the last picture opens nothing', async ({ browser, browserName }) => {
        test.skip(browserName === 'firefox', 'Firefox has no phone to emulate');

        const phone = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
        const page = await phone.newPage();

        await page.goto('/', { waitUntil: 'networkidle' });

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

for (const key of ['Space', 'PageDown']) {
    test(`every press of ${key} moves the page, however brisk`, async ({ page }) => {
        await page.goto('/', { waitUntil: 'networkidle' });
        await expect.poll(() => page.locator('.landing-piece').first().evaluate((piece) => (piece as HTMLElement).style.opacity)).not.toBe('');

        const places = () => page.locator('.landing-hero, .landing-stage, .landing-feature, .landing-closing').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().toJSON() as DOMRect));
        const dead: number[] = [];

        for (let press = 1; press < 40; press += 1) {
            const before = await places();

            await page.keyboard.press(key);
            await page.waitForTimeout(450);

            let after = await places();
            // Those in sight: one still to come moves as it is given room.
            const hasMoved = () => before.some((box, index) => box.bottom > 0 && box.top < DESKTOP.height && Math.abs(box.top - after[index]!.top) >= 3);

            // A busy machine is slow to start.
            for (let waits = 0; waits < 3 && !hasMoved(); waits += 1) {
                await page.waitForTimeout(150);
                after = await places();
            }

            if (!hasMoved())
                dead.push(press);

            if (after.at(-1)!.top < 300)
                break;
        }

        expect(dead).toEqual([]);
    });
}

test('every row catches, also when the wheel goes in big steps', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    // The sample's story over, and the first row still below the screen.
    await page.locator('.landing-band').evaluate((band) => scrollTo({ top: band.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
    await page.waitForTimeout(4500);

    // Frames in which a row at the top of the screen stayed where it was, though the page was scrolled.
    const held = await page.evaluate(async () => {
        const rows = [...document.querySelectorAll('.landing-feature')];
        const still = rows.map(() => 0);
        const end = performance.now() + 20_000;

        while (performance.now() < end && document.querySelector('.landing-closing')!.getBoundingClientRect().top > 400) {
            const before = rows.map((row) => row.getBoundingClientRect().top);

            scrollBy({ top: 120, behavior: 'instant' });
            await new Promise((resolve) => requestAnimationFrame(resolve));
            await new Promise((resolve) => requestAnimationFrame(resolve));

            for (const [index, row] of rows.entries()) {
                const isStill = Math.abs(row.getBoundingClientRect().top - before[index]!) < 1;

                still[index]! += Number(isStill && Math.abs(before[index]!) < 200);
            }
        }

        return still;
    });

    expect(held.filter((frames) => frames < 3)).toEqual([]);
});

test('a click on a story opens a page that has it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.locator('.landing-band').evaluate((band) => band.scrollIntoView({ block: 'center', behavior: 'instant' }));

    const deck = page.locator('.landing-deck');

    for (const [story, view] of [
        ['The quiet midfielder', 'football'],
        ['The quiet midfielder', 'all'],
        ['Why your stock tastes flat', 'cooking'],
    ] as const) {
        const { x, y } = (await deck.locator('[data-place="0"]').getByText(story).first().boundingBox())!;

        await page.mouse.click(x + 40, y + 8);
        await expect(deck).toHaveAttribute('data-view', view);
        // The sheet lands before it takes the next click's measure.
        await page.waitForTimeout(500);
    }
});

test('a click on the sheet during the flight ends the flight, and stays on its page', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.mouse.move(700, 500);

    for (let turn = 0; turn < 12; turn += 1) {
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(40);
    }

    const story = page.locator('.landing-sheet').first().locator('> *').first();

    expect(Number(await story.evaluate((part) => getComputedStyle(part).opacity))).toBeLessThan(1);
    await page.mouse.click(700, 600);
    await expect.poll(() => story.evaluate((part) => getComputedStyle(part).opacity), { timeout: 1000 }).toBe('1');
    await expect(page.locator('.landing-deck')).toHaveAttribute('data-view', 'all');
});

// By address: their names change to "Opening…" too, as they should.
for (const way of ['.landing-buttons a[href="/sign-up"]', '.landing-bar a[href="/sign-in"]', 'a.landing-door[href="/sign-up"]']) {
    test(`says it is opening while the server thinks: ${way}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        // An answer that never comes.
        await page.route(/\/sign-(in|up)/, () => {});
        await page.goto('/', { waitUntil: 'networkidle' });

        const link = page.locator(way);
        const before = (await link.boundingBox())!;

        await link.click({ noWaitAfter: true });
        await expect(link.getByText('Opening…')).toBeVisible({ timeout: 1500 });

        const during = (await link.boundingBox())!;

        expect([during.width, during.height].map(Math.round)).toEqual([before.width, before.height].map(Math.round));
    });
}

test('the logo’s way to the top takes the keyboard along', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    for (const place of ['.landing-footer', '.landing-sticky']) {
        await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));

        const logo = page.locator(place).getByRole('link', { name: 'back to the top' });

        await expect(logo).toBeVisible();
        await logo.focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
        await page.keyboard.press('Tab');
        await expect(page.locator('.landing-name a')).toBeFocused();
        expect(await page.evaluate(() => scrollY)).toBe(0);
    }
});

test('a click right on a main button’s edge counts', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    await page.evaluate(() => {
        Object.assign(window, { clicks: 0 });
        document.addEventListener(
            'click',
            (event) => {
                if ((event.target as Element).closest('.landing-buttons a, .landing-sticky a'))
                    (window as unknown as { clicks: number }).clicks += 1;

                event.preventDefault();
                event.stopImmediatePropagation();
            },
            true,
        );
    });

    const lost = [...(await edgeClicksLost(page, page.locator('.landing-buttons').getByRole('link', { name: 'Try It Now' }))), ...(await edgeClicksLost(page, page.locator('.landing-buttons').getByRole('link', { name: 'Create an Account' })))];

    await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));
    await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' }));
    await page.evaluate(() => delete document.documentElement.dataset.motion);
    await page.waitForTimeout(600);
    lost.push(...(await edgeClicksLost(page, page.locator('.landing-sticky').getByRole('link', { name: 'Try It Now' }))));

    expect(lost).toEqual([]);
});

test('the pictures fit the widths in between', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });
    await settle(page);

    const heights: number[] = [];

    for (const width of [375, 377]) {
        await page.setViewportSize({ width, height: 812 });
        heights.push((await page.locator('.landing-picture').nth(1).boundingBox())!.height);
    }

    expect(Math.abs(heights[0]! - heights[1]!), 'the cards on a 375px phone').toBeLessThan(80);

    for (const width of [961, 1024, 1180]) {
        await page.setViewportSize({ width, height: 800 });
        expect((await page.locator('.landing-article .article-body').first().boundingBox())!.width, `the article at ${width}px`).toBeGreaterThan(200);
    }

    for (const [width, height] of [[1200, 800], [1366, 650], [1536, 730]] as const) {
        await page.setViewportSize({ width, height });

        const [form, ...buttons] = await page.locator('.landing-step form').evaluate((element) =>
            [element.querySelector('input')!, ...element.querySelectorAll('button')].map((part) => part.getBoundingClientRect().toJSON() as DOMRect),
        );

        expect(Math.max(...buttons.map((button) => button.height)), `the form's buttons at ${width}x${height}`).toBeLessThan(50);
        expect(Math.min(...buttons.map((button) => button.left)), `the form's edge at ${width}x${height}`).toBeGreaterThanOrEqual(form!.left - 1);
    }
});

test('Sign In stays clear of the name and of every sticker', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    // 320x256 is a desktop at 400% zoom.
    for (const [width, height, font] of [[320, 256, 16], [360, 300, 16], [390, 844, 16], [390, 844, 32], [320, 640, 32]] as const) {
        await page.setViewportSize({ width, height });
        await page.goto('/', { waitUntil: 'networkidle' });
        await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}px`), font);
        await page.waitForTimeout(400);

        const covered = await page.evaluate(() => {
            const text = document.createRange();

            text.selectNodeContents(document.querySelector('.landing-bar [class]:not([inert]) a')!);

            const link = text.getBoundingClientRect();
            const others = [...document.querySelectorAll<HTMLElement>('.landing-name svg, .landing-name span, .landing-piece')].filter((other) => other.style.opacity !== '0');

            return others
                .map((other) => ({ what: other.className || other.tagName, box: other.getBoundingClientRect() }))
                .filter(({ box }) => box.left < link.right && box.right > link.left && box.top + 4 < link.bottom && box.bottom > link.top)
                .map(({ what }) => String(what));
        });

        expect(covered, `at ${width}x${height}, ${font}px`).toEqual([]);
    }
});

test('a phone’s footer and bar are easy to hit', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(PHONE);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));

    const links = await page.getByRole('contentinfo').getByRole('link').evaluateAll((all) => all.map((link) => link.getBoundingClientRect().toJSON() as DOMRect));
    const overlaps = links.filter((link) =>
        links.some((other) => other.top > link.top + 20 && other.top < link.bottom && other.left < link.right && other.right > link.left),
    );

    expect(overlaps, 'links that overlap the row below').toEqual([]);
    // The first of each row starts where the page's text does.
    expect(Math.min(...links.slice(1, 3).map((link) => link.left))).toBeLessThan(24);
    expect(Math.round((await page.locator('.landing-sticky').getByRole('link', { name: 'back to the top' }).boundingBox())!.width)).toBeGreaterThanOrEqual(44);
});

test('large text keeps the names in the first picture whole', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
    await settle(page);

    const cut = await page.locator('.landing-sidebar [data-row-link] span').evaluateAll((names) =>
        names.filter((name) => name.scrollWidth > name.clientWidth + 1 && getComputedStyle(name).textOverflow === 'ellipsis').map((name) => name.textContent),
    );

    expect(cut).toEqual([]);
});

test('the sample’s lines show in the dark', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const [line, paper] = await page.locator('.landing-sheet').first().evaluate((sheet) => {
        const light = (color: string) => {
            const canvas = document.createElement('canvas').getContext('2d')!;

            canvas.fillStyle = color;
            canvas.fillRect(0, 0, 1, 1);

            const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((part) => (part / 255) ** 2.2);

            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };

        return [light(getComputedStyle(sheet.querySelectorAll('.article-row')[1]!).borderTopColor), light(getComputedStyle(sheet).backgroundColor)];
    });

    expect((line! + 0.05) / (paper! + 0.05)).toBeGreaterThan(2);
});

async function edgeClicksLost(page: Page, button: Locator): Promise<string[]> {
    const lost: string[] = [];

    await page.mouse.move(5, 300);
    await page.waitForTimeout(250);

    const { x, y, width, height } = (await button.boundingBox())!;

    for (const inside of [0.5, 2]) {
        for (const [side, left, top] of [
            ['top', x + width / 2, y + inside],
            ['left', x + inside, y + height / 2],
            ['bottom', x + width / 2, y + height - inside],
            ['right', x + width - inside, y + height / 2],
        ] as const) {
            await page.mouse.move(5, 300);
            await page.waitForTimeout(200);
            await page.evaluate(() => Object.assign(window, { clicks: 0 }));
            await page.mouse.move(left, top);
            await page.waitForTimeout(200);
            await page.mouse.down();
            await page.waitForTimeout(170);
            await page.mouse.up();

            if (!(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)))
                lost.push(`${await button.textContent()}: ${side}, ${inside}px in`);
        }
    }

    return lost;
}

// Every picture awake, at its real size.
async function settle(page: Page) {
    await page.addStyleTag({ content: '.landing-far { content-visibility: visible !important; }' });

    for (const picture of await page.locator('.landing-picture').all())
        await picture.scrollIntoViewIfNeeded();

    await expect(page.locator('.landing-far')).toHaveCount(0);
}
