// The new articles button, on the design system's page: that it fits, and that each tap and key lands where it should.

import { expect, test, type Page } from '@playwright/test';
import { EVERY_BROWSER, openPage, PHONE } from './landing';

const SHOW = /^Show \d+ New Articles$/;

async function openButton(page: Page) {
    await openPage(page, '/design-system');
    // On a slow machine the page's scripts are yet to put it in its place (use-new-articles-place.ts), and it would move
    // after being measured.
    await expect(page.locator('.new-articles')).toHaveAttribute('style', /--day-width/, { timeout: 15_000 });
    await page.locator('.new-articles-frame').scrollIntoViewIfNeeded();
}

for (const size of ['100', '200']) {
    test(`stays inside its box from 320 to 1440px, at ${size}% text`, async ({ page }) => {
        await openButton(page);
        await page.evaluate((textSize) => document.documentElement.setAttribute('data-text-size', textSize), size);

        for (const width of [320, 390, 640, 768, 1440]) {
            await page.setViewportSize({ width, height: 800 });

            const overflow = await page.locator('.new-articles-frame').evaluate((frame) => {
                // How far `inner` sticks out of `outer`, on its worst side.
                function out(inner: Element, outer: Element) {
                    const [i, o] = [inner.getBoundingClientRect(), outer.getBoundingClientRect()];

                    return Math.max(o.left - i.left, i.right - o.right, o.top - i.top, i.bottom - o.bottom);
                }

                return {
                    box: out(frame, frame.closest('.transform-gpu')!),
                    piece: Math.max(...[...frame.querySelectorAll('button, svg, button > span')].map((part) => out(part, frame))),
                };
            });

            expect(overflow.box, `out of its box at ${width}px`).toBeLessThanOrEqual(0);
            expect(overflow.piece, `a part out of the piece at ${width}px`).toBeLessThanOrEqual(0);
        }
    });
}

test('makes way for the day beside it on a narrow list, and keeps to the middle of a wide one', async ({ page }) => {
    await openButton(page);

    // Each window with the list its sidebar leaves, under the longest day that fits there.
    for (const [viewport, list, day] of [[1024, 606, 'Today'], [1180, 754, 'Yesterday'], [1280, 849, 'Yesterday'], [1440, 1000, 'Today'], [1536, 1096, 'Yesterday']] as const) {
        await page.setViewportSize({ width: viewport, height: 900 });

        const { clear, offCentre } = await page.locator('.transform-gpu').evaluate(async (box, { width, name }) => {
            const heading = box.querySelector('h2')!;
            const [label, rest] = heading.querySelectorAll(':scope > span');

            box.setAttribute('style', `width: ${width + 34}px`);
            label!.textContent = name;
            rest!.innerHTML = '<span>Wednesday, Dec 30</span><span style="flex: none; font-weight: 700; white-space: pre"> · 12 unread</span>';

            // It hears of its new room as the next frame is drawn.
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

            const [frame, text, line] = [box.querySelector('.new-articles-frame')!, rest!.lastElementChild!, heading].map((part) => part.getBoundingClientRect());

            return { clear: frame!.left - text!.right, offCentre: Math.abs((frame!.left + frame!.right) / 2 - (line!.left + line!.right) / 2) };
        }, { width: list, name: day });

        expect(clear, `room beside the day at ${viewport}px`).toBeGreaterThan(0);

        if (list === 1000)
            expect(offCentre, 'off the middle of a wide list').toBeLessThan(1);
    }
});

// The first article's ⋯ starts 16px under the line.
for (const size of ['100', '200']) {
    test(`hangs 10px under the day's line at ${size}% text`, async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 900 });
        await openButton(page);
        // Wide enough for both at 200%.
        await page.locator('.transform-gpu').evaluate((box) => box.setAttribute('style', 'width: 1489px'));
        await page.evaluate((textSize) => document.documentElement.setAttribute('data-text-size', textSize), size);

        const [frame, line] = await page.locator('.transform-gpu').evaluate((box) => ['.new-articles-frame', 'h2'].map((part) => box.querySelector(part)!.getBoundingClientRect().bottom));

        expect(frame! - line!).toBeCloseTo(10, 0);
    });
}

// At large text the button and the day don't fit side by side: it goes to the foot of the screen (here, of its box).
for (const [viewport, list, size, place, name = 'Today'] of [
    [1024, 606, '125', 'foot'], [1024, 606, '150', 'foot'], [1440, 1000, '200', 'foot'],
    [1024, 606, '100', 'line'], [1180, 754, '125', 'line'], [1280, 849, '150', 'line'],
    // The longest day needs more room.
    [1100, 675, '125', 'foot', 'Yesterday'], [1280, 849, '150', 'foot', 'Yesterday'], [1920, 1200, '150', 'line', 'Yesterday'],
] as const) {
    test(`stands ${place === 'foot' ? 'at the foot' : 'on the line'} of a ${list}px list at ${size}% text, beside ${name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport, height: 900 });
        await openButton(page);
        await page.evaluate((textSize) => document.documentElement.setAttribute('data-text-size', textSize), size);
        await page.locator('.transform-gpu').evaluate((box, { width, day }) => {
            const [label, rest] = box.querySelectorAll('h2 > span');

            box.setAttribute('style', `width: ${width + 34}px; height: 30rem`);
            label!.textContent = day;
            rest!.innerHTML = '<span>Wednesday, Dec 30</span><span style="flex: none; font-weight: 700; white-space: pre"> · 12 unread</span>';
        }, { width: list, day: name });

        const measure = () => page.locator('.transform-gpu').evaluate((box) => {
            const [frame, day, line] = ['.new-articles-frame', 'h2 > span > :last-child', 'h2'].map((part) => box.querySelector(part)!.getBoundingClientRect());
            const overlaps = frame!.left < day!.right && frame!.top < day!.bottom;

            return {
                overlaps,
                underLine: frame!.bottom - line!.bottom,
                offCentre: Math.abs((frame!.left + frame!.right) / 2 - (line!.left + line!.right) / 2),
                foot: box.getBoundingClientRect().bottom - frame!.bottom,
            };
        });

        // It is placed again a moment after the box and the words change.
        await expect(async () => {
            const { overlaps, underLine, offCentre, foot } = await measure();

            expect(overlaps).toBe(false);

            if (place === 'line') {
                expect(underLine).toBeCloseTo(10, 0);

                return;
            }

            expect(foot).toBeCloseTo(17, 0);
            expect(offCentre).toBeLessThan(1);
        }).toPass({ timeout: 5000 });
    });
}

test('the letters keep clear of the edge on a small phone at 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openButton(page);
    await page.evaluate(() => document.documentElement.setAttribute('data-text-size', '200'));

    const room = await page.locator('.new-articles-frame').evaluate((frame) => frame.querySelector('.new-articles-show > span:last-child')!.getBoundingClientRect().top - frame.getBoundingClientRect().top);

    expect(room).toBeGreaterThanOrEqual(11);
});

test('the × keeps its room at 200% text', async ({ page }) => {
    await openButton(page);
    await page.evaluate(() => document.documentElement.setAttribute('data-text-size', '200'));

    const [button, icon] = await page.locator('.new-articles-dismiss').evaluate((dismiss) => [dismiss, dismiss.querySelector('svg')!].map((part) => part.getBoundingClientRect().width));

    expect((button! - icon!) / 2).toBeGreaterThanOrEqual(10);
});

test.describe('pressed', () => {
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        test(`it drops its shadow, as every button does (${reducedMotion})`, async ({ page }) => {
            await page.emulateMedia({ reducedMotion });
            await openButton(page);
            await page.locator('.new-articles-show').hover();
            await page.mouse.down();

            const frame = page.locator('.new-articles-frame');

            await expect(frame).toHaveCSS('box-shadow', 'none');
            await expect(frame).toHaveCSS('scale', reducedMotion === 'reduce' ? 'none' : '0.97');
        });
    }
});

test('Tab reaches Show, then Dismiss, each with a ring', EVERY_BROWSER, async ({ page, browserName }) => {
    await openButton(page);
    await page.getByRole('button', { name: '2 More Arrive' }).focus();

    // Safari's Tab skips buttons unless its owner says otherwise; Option with it doesn't.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';

    for (const name of [SHOW, 'Dismiss new articles']) {
        const button = page.locator('.new-articles').getByRole('button', { name });

        await page.keyboard.press(tab);
        await expect(button).toBeFocused();
        expect(await button.evaluate((element) => getComputedStyle(element, '::before').outlineStyle)).toBe('solid');
    }
});

test.describe('under a finger', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('each half presses only itself', EVERY_BROWSER, async ({ page }) => {
        await openButton(page);

        for (const half of [SHOW, 'Dismiss new articles']) {
            const button = page.locator('.new-articles').getByRole('button', { name: half });

            await button.tap();
            await expect(page.locator('.new-articles')).toHaveCount(0);
            await page.getByRole('button', { name: '2 More Arrive' }).tap();
            await expect(button).toBeVisible();
        }
    });

    test('pressing × tints its half, so it never looks like Show', async ({ page }) => {
        await openButton(page);

        const tint = () => page.locator('.new-articles-dismiss').evaluate((dismiss) => getComputedStyle(dismiss, '::before').backgroundColor);
        const resting = await tint();
        const box = (await page.locator('.new-articles-dismiss').boundingBox())!;

        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await expect.poll(tint).not.toBe(resting);
    });

    test('a near miss, between the two or around them, presses nothing', EVERY_BROWSER, async ({ page, browserName }) => {
        await openButton(page);

        const frame = (await page.locator('.new-articles-frame').boundingBox())!;
        const dismiss = (await page.locator('.new-articles-dismiss').boundingBox())!;
        const misses = [{ where: 'between', x: dismiss.x - 4, y: frame.y + 20 }];

        // Playwright's Firefox is never a touch screen, so it has no ring around the piece.
        if (browserName !== 'firefox') {
            misses.push(
                { where: 'above', x: frame.x + 40, y: frame.y - 8 },
                { where: 'left', x: frame.x - 8, y: frame.y + 20 },
                { where: 'past ×', x: frame.x + frame.width + 10, y: frame.y + 20 },
                { where: 'under', x: frame.x + 40, y: frame.y + frame.height + 8 },
            );
        }

        for (const { where, x, y } of misses) {
            expect(await page.evaluate((at) => document.elementFromPoint(at.x, at.y)?.className, { x, y }), where).toBe('new-articles-guard');
            await page.touchscreen.tap(x, y);
            await expect(page.locator('.new-articles'), where).toHaveCount(1);
        }
    });
});
