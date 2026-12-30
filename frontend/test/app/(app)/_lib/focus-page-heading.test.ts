// focusPageHeading: keeps looking for the new page's heading for 5 seconds (a slow phone can take over a second to
// render it), then gives up; asked only if focus was lost, it gives up once something else has it.

import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { focusHeadingIfLost, focusPageHeading } from '../../../../src/app/(app)/_lib/focus-page-heading';

let clock = 0;
const now = spyOn(performance, 'now').mockImplementation(() => clock);

function drawPage(title: string) {
    const page = document.createElement('main');

    page.innerHTML = `<h1 tabindex="-1">${title}</h1>`;
    document.body.append(page);

    return page.querySelector('h1');
}

async function frame() {
    await new Promise((resolve) => requestAnimationFrame(resolve));
}

afterEach(() => {
    document.body.replaceChildren();
    // Back to the page the test DOM opens on (register-dom), which other files' tests expect.
    history.replaceState(null, '', '/all');
    clock = 0;
});

describe('focusPageHeading', () => {
    test('still finds a heading that arrives after more than a second', async () => {
        history.replaceState(null, '', '/feed/slow');
        focusPageHeading({ href: '/feed/slow', title: 'Slow feed' });
        clock = 1_500;
        await frame();

        const heading = drawPage('Slow feed');

        await frame();
        expect(document.activeElement).toBe(heading);
    });

    test('gives up after 5 seconds', async () => {
        history.replaceState(null, '', '/feed/late');
        focusPageHeading({ href: '/feed/late', title: 'Late feed' });
        clock = 5_001;
        await frame();

        const heading = drawPage('Late feed');

        await frame();
        await frame();
        expect(document.activeElement).not.toBe(heading);
    });

    test.each([
        ['the tour’s question, which came with the page, keeps it', '<span class="hint-pages"></span>', false],
        ['a step of the page before doesn’t', '', true],
    ])('unless asked: %s', async (_what, pages, isTaken) => {
        history.replaceState(null, '', '/feed/asked');
        focusPageHeading({ href: '/feed/asked', unlessAsked: true });

        const heading = drawPage('Asked feed');

        document.body.insertAdjacentHTML('beforeend', `<div class="hint-bubble" tabindex="-1">${pages}</div>`);
        document.querySelector<HTMLElement>('.hint-bubble')?.focus();
        await frame();
        expect(document.activeElement === heading).toBe(isTaken);
    });

    test('only if focus was lost: leaves focus that something else took meanwhile', async () => {
        history.replaceState(null, '', '/feed/taken');
        focusPageHeading({ href: '/feed/taken', onlyIfLost: true });

        const row = document.createElement('button');

        document.body.append(row);
        row.focus();
        drawPage('Taken');
        await frame();
        await frame();
        expect(document.activeElement === row).toBe(true);
    });

    test('only if focus was lost: takes it when nothing has it', async () => {
        history.replaceState(null, '', '/feed/lost');
        focusPageHeading({ href: '/feed/lost', onlyIfLost: true });

        const heading = drawPage('Lost');

        await frame();
        expect(document.activeElement === heading).toBe(true);
    });
});

describe('focusHeadingIfLost', () => {
    async function pressed(goesAfter: number) {
        history.replaceState(null, '', '/feed/again');

        const heading = drawPage('Again');
        const button = document.createElement('button');

        document.body.append(button);
        button.focus();
        focusHeadingIfLost();

        for (let drawn = 0; drawn < goesAfter; drawn += 1)
            await frame();

        button.remove();
        await frame();
        await frame();

        return document.activeElement === heading;
    }

    // On a slow device the button is still there a few frames after its answer.
    test.each([0, 1, 4])('the pressed button gone %p frames later, the title has the focus', async (frames) => {
        expect(await pressed(frames)).toBe(true);
    });

    test('a button that stays keeps it, also when it goes much later', async () => {
        expect(await pressed(30)).toBe(false);
    });
});

afterAll(() => now.mockRestore());
