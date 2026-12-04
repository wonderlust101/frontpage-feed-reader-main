// focusWhenShown: focus waits for the first target to be drawn, takes a later one only on the last frame, skips copies
// that aren't shown, and falls back to the page's main region.

import { afterEach, describe, expect, test } from 'bun:test';
import { focusWhenShown } from '../../../../src/app/user/_lib/focus-when-shown';

function draw(id: string, options: { className?: string; hidden?: boolean } = {}) {
    const link = document.createElement('a');

    link.id = id;
    link.href = `/${id}`;
    link.className = options.className ?? '';

    if (options.hidden)
        link.style.display = 'none';

    document.body.append(link);

    return link;
}

async function frames(count: number) {
    for (let frame = 0; frame < count; frame += 1)
        await new Promise((resolve) => requestAnimationFrame(resolve));
}

afterEach(() => document.body.replaceChildren());

describe('focusWhenShown', () => {
    // A pin or unpin: the row's new copy draws a frame later, while a later target (All items) is on screen all along.
    test('waits for the first target, though a later one is already on screen', async () => {
        draw('all-items');
        focusWhenShown(['#pinned-copy', '#all-items'], 3);
        await frames(1);

        const pinned = draw('pinned-copy');

        await frames(3);
        expect(document.activeElement).toBe(pinned);
    });

    test('takes a later target on the last frame when the first never comes', async () => {
        const later = draw('all-items');

        focusWhenShown(['#gone', '#all-items'], 3);
        await frames(2);
        expect(document.activeElement).not.toBe(later);

        await frames(2);
        expect(document.activeElement).toBe(later);
    });

    test("skips a copy that isn't shown, like the closed drawer's", async () => {
        draw('in-drawer', { className: 'row', hidden: true });

        const inPanel = draw('in-panel', { className: 'row' });

        focusWhenShown(['.row'], 3);
        await frames(2);
        expect(document.activeElement).toBe(inPanel);
    });

    test("focuses the page's main region when nothing is shown", async () => {
        const main = document.createElement('main');

        main.id = 'main';
        main.tabIndex = -1;
        document.body.append(main);
        focusWhenShown(['#gone'], 2);
        await frames(3);
        expect(document.activeElement).toBe(main);
    });
});
