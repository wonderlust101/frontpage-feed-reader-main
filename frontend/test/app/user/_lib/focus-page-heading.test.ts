// focusPageHeading: keeps looking for the new page's heading for 5 seconds (a slow phone can take over a second to
// render it), then gives up.

import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { focusPageHeading } from '../../../../src/app/user/_lib/focus-page-heading';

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
    history.replaceState(null, '', '/user');
    clock = 0;
});

describe('focusPageHeading', () => {
    test('still finds a heading that arrives after more than a second', async () => {
        history.replaceState(null, '', '/user/f/slow');
        focusPageHeading({ href: '/user/f/slow', title: 'Slow feed' });
        clock = 1_500;
        await frame();

        const heading = drawPage('Slow feed');

        await frame();
        expect(document.activeElement).toBe(heading);
    });

    test('gives up after 5 seconds', async () => {
        history.replaceState(null, '', '/user/f/late');
        focusPageHeading({ href: '/user/f/late', title: 'Late feed' });
        clock = 5_001;
        await frame();

        const heading = drawPage('Late feed');

        await frame();
        await frame();
        expect(document.activeElement).not.toBe(heading);
    });
});

afterAll(() => now.mockRestore());
