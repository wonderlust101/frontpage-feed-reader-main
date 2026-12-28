// focusFeedRows: a feed's own row, and on Discover, where there is no sidebar, its Follow button.

import { withDom } from '../../../helpers/dom';
import { afterEach, describe, expect, test } from 'bun:test';
import { focusFeedRows } from '../../../../src/app/(app)/_lib/focus-category-row';
import { subscription } from '../../../helpers/reader';

withDom();

afterEach(() => document.body.replaceChildren());

async function frames(count: number) {
    for (let frame = 0; frame < count; frame += 1)
        await new Promise((resolve) => requestAnimationFrame(resolve));
}

describe('focusFeedRows', () => {
    const nasa = { ...subscription('s1', 'f1', 'NASA', 'science'), slug: 'nasa' };
    const CARD = '<main id="main" tabindex="-1"><li data-feed="nasa"><div class="discover-follow"><button>Following</button></div></li></main>';

    test('without a sidebar the feed\'s Follow button takes the focus', async () => {
        document.body.innerHTML = CARD;
        focusFeedRows([nasa], new Set());
        await frames(12);

        expect(document.activeElement?.tagName).toBe('BUTTON');
    });

    test('the sidebar\'s row goes first', async () => {
        document.body.innerHTML = `<div data-category-list><a href="/all">Front Page</a></div>${CARD}`;
        focusFeedRows([nasa], new Set());
        await frames(12);

        expect(document.activeElement?.textContent).toBe('Front Page');
    });
});
