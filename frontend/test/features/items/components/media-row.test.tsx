// MediaRow: the List row's article (title link in h3, read dot, menu, byline) with the article's picture between its time and text.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import { ItemPicture } from '../../../../src/components/ui/item-picture';
import { MediaRow } from '../../../../src/features/items/components/media-row';
import type { ArticleTarget } from '../../../../src/features/items/components/article-row';
import { ReadDot } from '../../../../src/features/items/components/read-dot';
import type { RowTime } from '../../../../src/features/items/day-groups';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
const TIME: RowTime = { label: '2h ago', dateTime: SORT_AT, full: 'December 4, 2026 at 8:15 AM' };
const READER_HREF = '/category/design/a1' as Route;
const STICKER = { feedId: 'f1', title: 'CSS-Tricks', iconUrl: null };

function item(overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: 'f1', title: 'CSS-Tricks', slug: 'f1', iconUrl: null, categoryId: null, health: 'active', language: null },
        title: 'Styling scrollbars',
        url: 'https://css-tricks.com/styling-scrollbars',
        author: null,
        summary: 'A practical look at scrollbar-color and scrollbar-gutter.',
        imageUrl: null,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        firstSeenAt: SORT_AT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        ...overrides,
    };
}

function renderRow(overrides: Partial<ItemSummary> = {}, onOpen?: () => void, target: ArticleTarget = { kind: 'reader', href: READER_HREF }) {
    const article = item(overrides);

    return render(
        <ul>
            <MediaRow
                item={article}
                time={TIME}
                target={target}
                hasOriginal
                onOpen={onOpen}
                status={<ReadDot isRead={article.isRead} />}
                actions={<button type="button">Actions</button>}
                picture={<ItemPicture src={article.imageUrl} seed={article.id} color={null} sticker={STICKER} ratio="3/2" />}
            >
                <span>CSS-Tricks</span>
            </MediaRow>
        </ul>,
    );
}

function partName(node: Element): string {
    if (node.matches('.read-dot'))
        return 'dot';

    if (node.matches('[data-state]'))
        return 'picture';

    if (node.matches('[data-byline]'))
        return 'byline';

    return { TIME: 'time', H3: 'title', BUTTON: 'menu' }[node.tagName] ?? node.tagName;
}

describe('MediaRow', () => {
    test('an item with nothing to read opens its site in a new tab, with the external-link icon', () => {
        const { container } = renderRow({ title: 'New versions of CockroachDB', isLinkOnly: true }, undefined, { kind: 'site', href: 'https://www.cockroachlabs.com/blog/v26', site: 'cockroachlabs.com' });
        const link = screen.getByRole('link', { name: 'Unread, New versions of CockroachDB (opens cockroachlabs.com in a new tab)' });

        expect(link.getAttribute('target')).toBe('_blank');
        expect(container.querySelector('h3 .whitespace-nowrap svg.lucide-external-link')).not.toBeNull();
    });

    // Load more's focus and the reader's return focus both find a row by `article h3 a`.
    test('its title is the article\'s h3 link to the reader', () => {
        const { container } = renderRow();
        const link = container.querySelector('article h3 a');

        expect(link?.getAttribute('href')).toBe(READER_HREF);
        expect(link?.textContent).toContain('Styling scrollbars');
        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' })).toBeDefined();
    });

    test('clicking the title calls onOpen', () => {
        const opened: string[] = [];

        renderRow({}, () => opened.push('open'));
        fireEvent.click(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }));

        expect(opened).toEqual(['open']);
    });

    // happy-dom has no container queries: a narrow row drops a `none` box (and its cell) by CSS, measured in the browser.
    test('with no picture address its box is the pattern\'s, the kind a narrow row leaves out', () => {
        const { container } = renderRow();
        const boxes = container.querySelectorAll('article [data-state]');

        expect(boxes).toHaveLength(1);
        expect(boxes[0]?.getAttribute('data-state')).toBe('none');
    });

    // The picture sits between the time and the text, so the reading and Tab order stays time, title, byline, menu.
    test('keeps the read dot, the byline and the menu, in reading order', () => {
        const { container } = renderRow();
        // The byline's unspoken copy of the dot and time (BylineTime) is left out.
        const order = [...container.querySelectorAll('.read-dot, time, [data-state], h3, [data-byline], button')].filter((part) => !part.closest('[data-lead]')).map(partName);

        expect(order).toEqual(['dot', 'time', 'picture', 'title', 'byline', 'menu']);
        expect(screen.getByRole('button', { name: 'Actions' })).toBeDefined();
        expect(container.querySelector('[data-byline] > :not([data-lead])')?.textContent).toBe('CSS-Tricks');
    });

    test('a read article drops its dot, and its title says nothing more', () => {
        const { container } = renderRow({ isRead: true });

        expect(container.querySelector('.read-dot')?.hasAttribute('data-read')).toBe(true);
        expect(screen.getByRole('link', { name: 'Styling scrollbars' })).toBeDefined();
    });
});
