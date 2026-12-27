// The landing in motion, in real browsers: the bar, the stickers' flight and the hold around it, the rows' scenes, and
// each row's catch. What matters most: nobody is trapped, and nothing on the screen moves on its own.

import { expect, test, type Page } from '@playwright/test';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
// The stickers' flight takes up to 3.4 seconds; with someone pushing on it is shorter.
const LANDED_WITHIN = 6000;

test.use({ viewport: DESKTOP });

// They time real wheels and frames. On a busy machine frames drop, and Playwright's WebKit can add a 40px line of its own.
test.describe.configure({ retries: 2 });

test('the bar comes in once the hero’s own buttons have gone, and goes when they are back', async ({ page }) => {
    await open(page);

    const bar = page.locator('.landing-sticky');

    await expect(bar).toBeHidden();
    await page.mouse.wheel(0, 400);
    await scrollSettled(page);
    await expect(page.locator('.landing-buttons').getByRole('link', { name: 'Try It Now' })).toBeInViewport();
    await expect(bar).toBeHidden();
    await page.mouse.wheel(0, 500);
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('link', { name: 'Try It Now' })).toBeVisible();
    await expect.poll(() => bar.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);

    await page.mouse.wheel(0, -2000);
    await expect(bar).toBeHidden();
});

test('the bar never covers what the keyboard is on', async ({ page }) => {
    await open(page);

    const last = page.getByRole('contentinfo').getByRole('link').last();
    const covered: string[] = [];

    for (let stops = 0; stops < 40; stops += 1) {
        await page.keyboard.press('Tab');
        covered.push(
            ...(await page.evaluate(() => {
                const bar = document.querySelector<HTMLElement>('.landing-sticky[data-shown]');
                const focused = document.activeElement;

                if (!bar || !focused || bar.contains(focused))
                    return [];

                return focused.getBoundingClientRect().top < bar.offsetHeight ? [focused.textContent] : [];
            })),
        );

        if (await last.evaluate((link) => link === document.activeElement))
            break;
    }

    await expect(last).toBeFocused();
    expect(covered).toEqual([]);
});

for (const [device, size] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
    test(`holds the page until the stickers have become the sample, on a ${device}`, async ({ page }) => {
        await page.setViewportSize(size);
        await open(page);
        expect(await stickersInSight(page)).toBeGreaterThan(3);

        // A wheel that spins freely.
        await spin(page, 1500);
        expect(await sampleTop(page)).toBeCloseTo(0, 0);

        await expect.poll(() => isWritten(page), { timeout: LANDED_WITHIN }).toBe(true);
        await expect.poll(() => stickersInSight(page)).toBe(0);

        // Landed: scrolling moves on, and the extra length is gone.
        await spin(page, 300);
        await expect.poll(() => sampleTop(page)).toBeLessThan(-100);
        await expect.poll(() => extraRoom(page)).toBe(0);

        // The second time there is nothing to wait for.
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
        await page.locator('.landing-stage').evaluate((stage) => scrollTo({ top: stage.getBoundingClientRect().top + scrollY + 300, behavior: 'instant' }));
        await page.waitForTimeout(200);
        expect(await sampleTop(page)).toBeCloseTo(-300, 0);
    });
}

test('someone who stops with some of the sample in sight gets its stories, where they are', async ({ page }) => {
    await open(page);
    await page.mouse.wheel(0, 450);
    await scrollSettled(page);

    const before = await sampleTop(page);

    await expect.poll(() => isWritten(page), { timeout: LANDED_WITHIN }).toBe(true);
    await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
    expect(await sampleTop(page)).toBeCloseTo(before, 0);

    // It is over, so the sample has no room to be held in any more.
    expect(await page.locator('.landing-pin').evaluate((pin: HTMLElement) => pin.style.height)).toBe('');
});

test('opens hardly longer than it is, and room to hold a row comes in its turn', async ({ page }) => {
    await open(page);

    // In screens: the sample's hold alone.
    const given = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll<HTMLElement>('.landing-pin, .landing-feature-cell')].filter((box) => box.style.height);

        return boxes.map((box) => (box.offsetHeight - (box.firstElementChild as HTMLElement).offsetHeight) / innerHeight);
    });

    expect(given).toHaveLength(1);
    expect(given[0]).toBeLessThan(2.1);
});

test('turning back halfway shows the hero at once, with its stickers', async ({ page }) => {
    await open(page);
    await spin(page, 900);
    expect(await isWritten(page)).toBe(false);

    // By the step, not the clock: the first only lets go, and a busy Safari may manage no second one in time.
    for (let step = 0; step < 5; step += 1) {
        await page.mouse.wheel(0, -100);
        await page.waitForTimeout(30);
    }

    await expect.poll(() => sampleTop(page)).toBeGreaterThan(10);
    await page.mouse.wheel(0, -3000);
    await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
});

test('a tab pressed during the flight shows its page straight away', async ({ page }) => {
    await open(page);
    await spin(page, 900);
    await page.getByRole('button', { name: 'Football', exact: true }).click();

    await expect.poll(() => isWritten(page), { timeout: 1000 }).toBe(true);
    await expect(page.locator('.landing-deck')).toHaveAttribute('data-view', 'football');
    await expect.poll(() => stickersInSight(page), { timeout: 1000 }).toBe(0);
});

test('less motion, asked for during the flight, leaves the whole page and no extra length', async ({ page }) => {
    await open(page);
    await spin(page, 900);
    await scrollSettled(page);

    const before = await sampleTop(page);

    await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));
    await expect.poll(() => isWritten(page)).toBe(true);
    expect(await extraRoom(page)).toBe(0);
    expect(Math.abs((await sampleTop(page)) - before)).toBeLessThan(2);
});

test('a reload further down keeps the reader’s place', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));

    const title = page.getByRole('heading', { name: 'Get Comfy and Read' });

    await title.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);

    const before = await title.boundingBox();

    await page.reload({ waitUntil: 'networkidle' });
    await expect.poll(async () => Math.abs(((await title.boundingBox())?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(3);
    await expect.poll(() => isWritten(page)).toBe(true);
});

test('leaving during the flight and coming back starts it afresh', async ({ page }) => {
    const errors: string[] = [];

    page.on('pageerror', (error) => errors.push(error.message));
    await open(page);
    await spin(page, 700);
    await page.locator('.landing-sticky').getByRole('link', { name: 'Sign In' }).click();
    await expect(page).toHaveURL('/sign-in');
    await page.getByRole('link', { name: /Frontpage/ }).first().click();
    await expect(page).toHaveURL('/');
    await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
    expect(errors).toEqual([]);
});

test('each row acts out its feature, never changes its height, and ends as the still picture', async ({ page }) => {
    // Too short a screen for the catch, so the rows only play.
    await page.setViewportSize({ width: 1440, height: 760 });
    await open(page);
    await goPast(page);

    const rows = page.locator('.landing-feature');

    // The first is on the screen by now, and never plays in front of someone.
    for (let index = 1; index < 6; index += 1) {
        const row = rows.nth(index);
        const picture = row.locator('.landing-picture');

        // Before it reaches the screen it gets ready.
        await row.evaluate((element) => scrollBy({ top: Math.max(0, element.getBoundingClientRect().top - innerHeight * 1.05), behavior: 'instant' }));
        await expect(picture.locator('[data-scene]')).toHaveCount(1);

        const height = (await picture.boundingBox())?.height ?? 0;

        await row.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(900);
        expect(Math.abs(((await picture.boundingBox())?.height ?? 0) - height), `row ${index + 1}`).toBeLessThan(1);
        await expect(picture.locator('[data-scene]'), `row ${index + 1}`).toHaveCount(0, { timeout: 4000 });
        expect(Math.abs(((await picture.boundingBox())?.height ?? 0) - height), `row ${index + 1}`).toBeLessThan(1);
    }
});

test('someone who jumps to the end finds no row half drawn on the way back up', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 760 });
    await open(page);
    await goPast(page);
    await page.keyboard.press('End');
    await page.waitForTimeout(500);

    for (let index = 5; index >= 0; index -= 1) {
        await page.locator('.landing-feature').nth(index).evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await expect(page.locator('.landing-picture').nth(index).locator('[data-scene]')).toHaveCount(0, { timeout: 5000 });
    }
});

test('a row catches for a moment, then the next scroll moves on', async ({ page }) => {
    await open(page);
    await goPast(page);

    const row = page.locator('.landing-feature').nth(1);

    await row.evaluate((element) => scrollBy({ top: element.getBoundingClientRect().top - 60, behavior: 'instant' }));

    // A steady wheel: how long the row's top stays where it stops.
    const held = await row.evaluate(async (element) => {
        const top = () => element.getBoundingClientRect().top;
        let heldFrom = 0;

        for (;;) {
            const before = top();

            scrollBy({ top: 20, behavior: 'instant' });
            await new Promise((resolve) => requestAnimationFrame(resolve));

            if (!heldFrom && Math.abs(top() - before) < 1)
                heldFrom = performance.now();
            else if (heldFrom && before - top() > 5)
                return performance.now() - heldFrom;
        }
    });

    expect(held).toBeGreaterThan(1000);
    expect(held).toBeLessThan(1900);
});

test('the last two rows have finished by the time they let go', async ({ page }) => {
    await open(page);
    await goPast(page);

    for (const index of [4, 5]) {
        const row = page.locator('.landing-feature').nth(index);

        await row.evaluate((element) => scrollBy({ top: element.getBoundingClientRect().top - innerHeight * 1.5, behavior: 'instant' }));

        // Down at 1200px a second, however slow the frames, until the row has been held and moves on.
        const waiting = await row.evaluate(async (element) => {
            const top = () => element.getBoundingClientRect().top;
            const end = performance.now() + 6000;
            let last = performance.now();
            let isHeld = false;

            while (last < end) {
                const before = top();

                await new Promise((resolve) => requestAnimationFrame(resolve));
                scrollBy({ top: Math.max(5, Math.round((performance.now() - last) * 1.2)), behavior: 'instant' });
                last = performance.now();
                await new Promise((resolve) => requestAnimationFrame(resolve));

                if (Math.abs(top() - before) < 1)
                    isHeld = true;
                else if (isHeld)
                    return element.querySelectorAll("[data-arrival='waiting'], [data-unsaid]").length;
            }

            return -1;
        });

        expect(waiting, `row ${index + 1}`).toBe(0);
    }
});

test('nothing on the screen ever moves against the scroll', async ({ page }) => {
    await open(page);
    await watchForJumps(page);
    await spin(page, 9000, 450);
    // At rest, and after a row still being held, the last of the extra length goes.
    await expect.poll(() => extraRoom(page)).toBe(0);
    expect(await jumps(page)).toEqual([]);
});

for (const [how, size, goToEnd] of [
    ['the End key', DESKTOP, (page: Page) => page.keyboard.press('End')],
    // As far as a phone's page flies under a hard flick, in one go.
    ['a fling on a phone', PHONE, (page: Page) => page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))],
] as const) {
    test(`${how} goes to the end from the very top, and a step back up is only a step`, async ({ page }) => {
        await page.setViewportSize(size);
        await open(page);
        await goToEnd(page);
        // On a phone a picture that wakes at the end may be a little taller than guessed (landing.css).
        await expect.poll(() => leftToScroll(page)).toBeLessThan(80);

        const before = await closingTop(page);

        await page.mouse.wheel(0, -60);
        await page.waitForTimeout(700);
        expect(Math.abs((await closingTop(page)) - before)).toBeLessThan(150);
    });
}

test('Tab past the flight and an arrow up keep the reader where they are', async ({ page }) => {
    await open(page);

    const door = page.locator('.landing-door').first();

    await door.focus();

    const before = await closingTop(page);

    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(700);
    expect(Math.abs((await closingTop(page)) - before)).toBeLessThan(150);
});

for (const [way, leaveAndReturn] of [
    ['Back', async (page: Page) => {
        await page.locator('.landing-sticky').getByRole('link', { name: 'Sign In' }).click();
        await expect(page).toHaveURL('/sign-in');
        await page.goBack();
        await expect(page).toHaveURL('/');
    }],
    ['a reload', async (page: Page) => void (await page.reload({ waitUntil: 'networkidle' }))],
] as const) {
    test(`${way} brings a reader back to the sample they left while it was held`, async ({ page, browserName }) => {
        test.skip(browserName === 'webkit' && way === 'a reload', 'Playwright’s WebKit forgets a wheel’s scroll on a reload, on any page');

        await open(page);
        await spin(page, 900);
        await scrollSettled(page);
        await leaveAndReturn(page);
        await page.waitForTimeout(600);

        expect(Math.abs(await sampleTop(page))).toBeLessThan(5);
    });
}

test('stickers that come late never take away a story someone can see', async ({ page }) => {
    // Their script waits for the fonts.
    await page.addInitScript(() => Object.defineProperty(document.fonts, 'ready', { value: new Promise((resolve) => setTimeout(resolve, 1500)) }));
    await page.goto('/');
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
    await page.waitForTimeout(2500);

    expect(await isWritten(page)).toBe(true);
    expect(await extraRoom(page)).toBe(0);
});

test('the bar’s logo goes back to the top', async ({ page }) => {
    await open(page);
    await page.evaluate(() => scrollTo({ top: 7000, behavior: 'instant' }));
    await page.locator('.landing-sticky').getByRole('link', { name: 'Frontpage' }).click();

    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('less motion, asked for just after the landing, leaves no extra length either', async ({ page }) => {
    await open(page);
    await spin(page, 900);

    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const sheet = document.querySelector('.landing-sheet')!.firstElementChild!;

                (function look() {
                    scrollBy({ top: 5, behavior: 'instant' });

                    if (getComputedStyle(sheet).opacity !== '1')
                        return void requestAnimationFrame(look);

                    document.documentElement.dataset.motion = 'reduce';
                    resolve();
                })();
            }),
    );
    await page.waitForTimeout(500);

    expect(await page.locator('.landing-pin').evaluate((pin: HTMLElement) => pin.style.height)).toBe('');
});

test('fitting the sample again doesn’t move a reader at the end of the page', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('End');
    await expect.poll(() => leftToScroll(page)).toBeLessThan(3);

    const before = await closingTop(page);

    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForTimeout(200);
    expect(await closingTop(page)).toBeCloseTo(before, 0);
});

test('the app keeps the browser’s own scroll anchoring after a visit here', async ({ page }) => {
    await open(page);
    await page.mouse.wheel(0, 900);
    await page.locator('.landing-sticky').getByRole('link', { name: 'Sign In' }).click();
    await expect(page).toHaveURL('/sign-in');

    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('overflow-anchor'))).not.toBe('none');
});

async function open(page: Page) {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.mouse.move(200, 400);
    // The stickers are in place, so the story has begun.
    await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
}

// A hard, steady push on the wheel.
async function spin(page: Page, ms: number, step = 200) {
    const until = Date.now() + ms;

    while (Date.now() < until) {
        await page.mouse.wheel(0, step);
        await page.waitForTimeout(30);
    }
}

// The browser hands on the last of the wheel a while after it stops.
async function scrollSettled(page: Page) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                let last = scrollY;
                let still = 0;

                (function look() {
                    still = scrollY === last ? still + 1 : 0;
                    last = scrollY;

                    if (still > 15)
                        resolve();
                    else
                        requestAnimationFrame(look);
                })();
            }),
    );
}

// Past the sample, its story over and its extra length gone.
async function goPast(page: Page) {
    await page.locator('.landing-section-title').evaluate((title) => title.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await expect.poll(() => isWritten(page), { timeout: LANDED_WITHIN }).toBe(true);
    await expect.poll(() => page.locator('.landing-pin').evaluate((pin: HTMLElement) => pin.offsetHeight - (pin.firstElementChild as HTMLElement).offsetHeight)).toBe(0);
}

function stickersInSight(page: Page) {
    return page.locator('.landing-piece').evaluateAll((all) => all.filter((piece) => Number((piece as HTMLElement).style.opacity) > 0.05).length);
}

function sampleTop(page: Page) {
    return page.locator('.landing-stage').evaluate((stage) => stage.getBoundingClientRect().top);
}

function closingTop(page: Page) {
    return page.locator('.landing-closing').evaluate((closing) => closing.getBoundingClientRect().top);
}

function leftToScroll(page: Page) {
    return page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY);
}

// The front sheet's stories are there to read.
function isWritten(page: Page) {
    return page.locator('.landing-sheet').first().evaluate((sheet) => getComputedStyle(sheet.firstElementChild!).opacity === '1');
}

// Length given to what someone has reached or gone past. A row still to come has its room ready.
function extraRoom(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.landing-pin, .landing-feature-cell')]
            .filter((box) => box.getBoundingClientRect().top < 0)
            .reduce((sum, box) => sum + Math.max(0, parseFloat(box.style.height || '0') - (box.firstElementChild as HTMLElement).offsetHeight), 0),
    );
}

// Notes every frame in which something in sight goes down while someone scrolls down. What the bar covers is out of sight:
// the end of the row before comes up behind it when a held row's room goes.
function watchForJumps(page: Page) {
    return page.evaluate(() => {
        const parts = [...document.querySelectorAll('.landing-stage, .landing-section-title, .landing-feature, .landing-closing')];
        const bar = document.querySelector('.landing-sticky')!;
        const found: string[] = [];
        let before = parts.map((part) => part.getBoundingClientRect());
        let lastTop = scrollY;

        Object.assign(window, { jumps: found });

        (function look() {
            const now = parts.map((part) => part.getBoundingClientRect());

            for (const [index, box] of now.entries()) {
                const down = box.top - (before[index]?.top ?? 0);

                if (down > 1.5 && box.top < innerHeight && box.bottom > bar.getBoundingClientRect().bottom)
                    found.push(`${parts[index]?.className} ${index} by ${Math.round(down)}px, to ${Math.round(box.top)}, the page at ${Math.round(scrollY)} of ${document.documentElement.scrollHeight}, before ${Math.round(lastTop)}`);
            }

            before = now;
            lastTop = scrollY;
            requestAnimationFrame(look);
        })();
    });
}

function jumps(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as unknown as { jumps: string[] }).jumps);
}
