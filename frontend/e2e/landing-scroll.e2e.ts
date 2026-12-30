// Scrolling the landing, where it takes the wheel for a moment: nobody is trapped, and nothing on the screen moves on its own.

import { expect, test, type Page } from '@playwright/test';
import { DESKTOP, EVERY_BROWSER, openLanding, PHONE } from './landing';

// The stickers' flight takes up to 3.4 seconds; with someone pushing on it is shorter.
const LANDED_WITHIN = 6000;

test.use({ viewport: DESKTOP });

test('holds the page until the stickers have become the sample', EVERY_BROWSER, async ({ page }) => {
    await openMoving(page);
    expect(await stickersInSight(page)).toBeGreaterThan(3);

    // A wheel that spins freely, and goes on once the page holds.
    await spinToTheSample(page);
    await spin(page, 600);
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

test('a row catches for a moment, then the next scroll moves on', EVERY_BROWSER, async ({ page }) => {
    await openMoving(page);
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
    // Held for 1.3 seconds (row-catch.ts); a slow machine takes longer to notice.
    expect(held).toBeLessThan(4000);
});

test('nothing on the screen ever moves against the scroll', EVERY_BROWSER, async ({ page }) => {
    await openMoving(page);
    await watchForJumps(page);

    while ((await leftToScroll(page)) > 2) {
        await page.mouse.wheel(0, 450);
        await page.waitForTimeout(30);
    }

    // And on at the end, as a trackpad does: Firefox once went back to the top there.
    await spin(page, 2500, 450);
    // At rest, and after a row still being held, the last of the extra length goes.
    await expect.poll(() => extraRoom(page)).toBe(0);
    expect(await jumps(page)).toEqual([]);
});

for (const [how, size, goToEnd] of [
    ['the End key', DESKTOP, (page: Page) => page.keyboard.press('End')],
    // As far as a phone's page flies under a hard flick, in one go.
    ['a fling on a phone', PHONE, (page: Page) => page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))],
] as const) {
    test(`${how} goes to the end from the very top, and a step back up is only a step`, EVERY_BROWSER, async ({ page }) => {
        await page.setViewportSize(size);
        await openMoving(page);
        await goToEnd(page);
        // On a phone a picture that wakes at the end may be a little taller than guessed (landing.css).
        await expect.poll(() => leftToScroll(page)).toBeLessThan(80);

        const before = await closingTop(page);

        await page.mouse.wheel(0, -60);
        await page.waitForTimeout(700);
        expect(Math.abs((await closingTop(page)) - before)).toBeLessThan(150);
    });
}

test('Back brings a reader back to the sample they left while it was held', EVERY_BROWSER, async ({ page }) => {
    await openMoving(page);
    await spinToTheSample(page);
    await spin(page, 300);
    await scrollSettled(page);
    await page.locator('.landing-sticky').getByRole('link', { name: 'Sign In' }).click();
    await expect(page).toHaveURL('/sign-in');
    await page.goBack();
    await expect(page).toHaveURL('/');
    await page.waitForTimeout(600);

    expect(Math.abs(await sampleTop(page))).toBeLessThan(5);
});

test('every press of Space moves the page, however brisk', EVERY_BROWSER, async ({ page }) => {
    await openLanding(page);
    await expect.poll(() => page.locator('.landing-piece').first().evaluate((piece) => (piece as HTMLElement).style.opacity)).not.toBe('');

    const places = () => page.locator('.landing-hero, .landing-stage, .landing-feature, .landing-closing').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().toJSON() as DOMRect));
    const dead: number[] = [];

    for (let press = 1; press < 40; press += 1) {
        const before = await places();

        await page.keyboard.press('Space');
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

test('less motion, asked for just after the landing, leaves no extra length either', async ({ page }) => {
    await openMoving(page);
    await spinToTheSample(page);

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

async function openMoving(page: Page) {
    await openLanding(page);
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

// To where the page holds, however many turns it takes: a busy browser manages few of them in a second.
async function spinToTheSample(page: Page) {
    while ((await sampleTop(page)) > 1) {
        await page.mouse.wheel(0, 200);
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
// One each is a lot of memory on a phone.
test('the stickers give up their graphics layers while they are out of sight', async ({ page }) => {
    const layer = () => page.locator('.landing-piece').first().evaluate((piece) => getComputedStyle(piece).willChange);

    await openMoving(page);
    expect(await layer()).toBe('transform');

    await goPast(page);
    await expect.poll(layer).toBe('auto');

    // They come back with the hero.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => stickersInSight(page)).toBeGreaterThan(3);
    expect(await layer()).toBe('transform');
});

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
        const parts = [...document.querySelectorAll('.landing-hero, .landing-stage, .landing-section-title, .landing-feature, .landing-closing')];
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
