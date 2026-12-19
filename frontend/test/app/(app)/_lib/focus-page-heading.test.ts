// focusPageHeading: keeps looking for the new page's heading for 5 seconds (a slow phone can take over a second to
// render it), then gives up; asked only if focus was lost, it gives up once something else has it.

import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { focusPageHeading } from '../../../../src/app/(app)/_lib/focus-page-heading';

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
    history.replaceState(null, '', '/feed');
    clock = 0;
});

describe('focusPageHeading', () => {
    test('still finds a heading that arrives after more than a second', async () => {
        history.replaceState(null, '', '/f/slow');
        focusPageHeading({ href: '/f/slow', title: 'Slow feed' });
        clock = 1_500;
        await frame();

        const heading = drawPage('Slow feed');

        await frame();
        expect(document.activeElement).toBe(heading);
    });

    test('gives up after 5 seconds', async () => {
        history.replaceState(null, '', '/f/late');
        focusPageHeading({ href: '/f/late', title: 'Late feed' });
        clock = 5_001;
        await frame();

        const heading = drawPage('Late feed');

        await frame();
        await frame();
        expect(document.activeElement).not.toBe(heading);
    });

    test('only if focus was lost: leaves focus that something else took meanwhile', async () => {
        history.replaceState(null, '', '/f/taken');
        focusPageHeading({ href: '/f/taken', onlyIfLost: true });

        const row = document.createElement('button');

        document.body.append(row);
        row.focus();
        drawPage('Taken');
        await frame();
        await frame();
        expect(document.activeElement === row).toBe(true);
    });

    test('only if focus was lost: takes it when nothing has it', async () => {
        history.replaceState(null, '', '/f/lost');
        focusPageHeading({ href: '/f/lost', onlyIfLost: true });

        const heading = drawPage('Lost');

        await frame();
        expect(document.activeElement === heading).toBe(true);
    });
});

afterAll(() => now.mockRestore());
