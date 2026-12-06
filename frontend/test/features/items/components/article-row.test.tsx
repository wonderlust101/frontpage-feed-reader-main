// ArticleRow: the title is the one link out (new tab, http and https only), with the byline's links as their own click.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { ArticleRow, ROW_BODY_GRID, ROW_BYLINE_COLUMN, ROW_BYLINE_PLACE, ROW_GRID } from '../../../../src/features/items/components/article-row';
import { found } from '../../../helpers/reader';
import type { RowTime } from '../../../../src/features/items/day-groups';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
const TIME: RowTime = { label: '2h ago', dateTime: SORT_AT, full: 'December 4, 2026 at 8:15 AM' };

function item(overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        feed: { id: 'f1', title: 'CSS-Tricks', iconUrl: null, categoryId: null, health: 'active' },
        title: 'Styling scrollbars',
        url: 'https://css-tricks.com/styling-scrollbars',
        author: null,
        summary: 'A practical look at scrollbar-color and scrollbar-gutter.',
        imageUrl: null,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        hasFullContent: false,
        isRead: false,
        ...overrides,
    };
}

const COMPACT_HIDDEN = 'in-data-[density=compact]:hidden';

function renderRow(overrides: Partial<ItemSummary> = {}, byline: ReactNode = <span>CSS-Tricks</span>) {
    return render(
        <ul>
            <ArticleRow item={item(overrides)} time={TIME}>
                {byline}
            </ArticleRow>
        </ul>,
    );
}

describe('ArticleRow', () => {
    test('the title is the link, named for a new tab', () => {
        renderRow();

        const link = screen.getByRole('link', { name: 'Styling scrollbars (opens in new tab)' });

        expect(link.getAttribute('href')).toBe('https://css-tricks.com/styling-scrollbars');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    test('a javascript: url gives no link', () => {
        const { container } = renderRow({ url: 'javascript:alert(1)' }, <span>CSS-Tricks</span>);

        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.getByText('No link to the original')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Styling scrollbars' })).toBeTruthy();
        // The note says why the title isn't a link, so it sits right under the title.
        expect(screen.getByRole('heading').nextElementSibling?.textContent).toBe('No link to the original');
        expect(container.querySelector('a, button, [tabindex="0"]')).toBeNull();
    });

    test('a row with no url shows the whole excerpt', () => {
        const { container } = renderRow({ url: null });

        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.')).toBeTruthy();
        expect(container.querySelector('.line-clamp-2')).toBeNull();
    });

    // Compact drops the excerpt; and the excerpt keeps the reader's line length.
    test('the excerpt keeps the reader\'s measure and hides in compact', () => {
        renderRow();

        const excerpt = screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.');

        expect(excerpt.classList.contains('max-w-measure')).toBe(true);
        expect(excerpt.classList.contains(COMPACT_HIDDEN)).toBe(true);
    });

    test('a linked row clamps its excerpt to two lines', () => {
        renderRow();

        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').classList.contains('line-clamp-2')).toBe(true);
    });

    test('an excerpt equal to the title is hidden', () => {
        const { container } = renderRow({ summary: '  styling SCROLLBARS ' });

        expect(container.querySelectorAll('p[dir="auto"]').length).toBe(0);
        expect(container.textContent).not.toContain('styling SCROLLBARS');
    });

    test('title and excerpt set their own direction', () => {
        renderRow();

        expect(screen.getByRole('heading').getAttribute('dir')).toBe('auto');
        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').getAttribute('dir')).toBe('auto');
    });

    test('the time carries the full date', () => {
        const { container } = renderRow();
        const time = container.querySelector('time');

        expect(time?.getAttribute('dateTime')).toBe(SORT_AT);
        expect(time?.getAttribute('title')).toBe(TIME.full);
        expect(time?.textContent).toBe('2h ago');
    });

    test('a byline link comes after the title and can be focused on its own', () => {
        renderRow({}, <a href="#frontend">Frontend</a>);

        const title = screen.getByRole('link', { name: /Styling scrollbars/ });
        const byline = screen.getByRole('link', { name: 'Frontend' });

        expect(title.compareDocumentPosition(byline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(title.contains(byline)).toBe(false);

        title.focus();
        expect(document.activeElement).toBe(title);

        byline.focus();
        expect(document.activeElement).toBe(byline);
    });

    test('the byline lets taps through to the title link', () => {
        const { container } = renderRow();

        expect(found(container.querySelector('[data-byline]') ?? undefined).classList.contains('pointer-events-none')).toBe(true);
    });

    // A byline link (the Dot tag) sits above the stretched title link; hovering it must not look like opening the article.
    test('the underline and the Open pill follow a hover on the title link, not on the whole row', () => {
        const { container } = renderRow();
        const link = screen.getByRole('link', { name: /Styling scrollbars/ });
        const pill = found(container.querySelector('li > span[aria-hidden="true"]') ?? undefined);

        for (const element of [link, pill]) {
            expect([...element.classList].filter((name) => name.startsWith('group-hover:'))).toEqual([]);
            // Gated on hover-capable devices: on touch, :hover sticks after a tap and would leave "Open" showing.
            expect([...element.classList].filter((name) => name.startsWith('group-has-[h3_a:hover]:'))).toEqual([]);
            expect([...element.classList].some((name) => name.startsWith('[@media(hover:hover)]:group-has-[h3_a:hover]:'))).toBe(true);
        }

        expect(pill.classList.contains('group-has-[h3_a:focus-visible]:visible')).toBe(true);
    });

    // Every density puts the time on its own line above the title (wide rows: in its column), so there is one time.
    test('one time, shown in every density', () => {
        const { container } = renderRow();
        const times = container.querySelectorAll('time');

        expect(times.length).toBe(1);
        expect(container.querySelector('[data-compact-only]')).toBeNull();
        expect(found(times[0]).parentElement?.classList.contains(COMPACT_HIDDEN)).toBe(false);
        expect(container.textContent).not.toContain('·');
    });

    // Wide rows keep the time column in every density, compact included.
    test('the grid gives wide rows a time column in every density', () => {
        expect(ROW_GRID.includes('density')).toBe(false);
    });

    test('the title keeps clear of the sticker the same way in every density', () => {
        renderRow();

        expect([...screen.getByRole('heading').classList].filter((name) => name.includes('density=compact'))).toEqual([]);
    });

    // A column sized to its content: the feed line, then the category line, and the rest of the row still opens the article.
    test('the byline stacks its lines in a box sized to them, hidden when empty', () => {
        const { container } = renderRow();
        const byline = found(container.querySelector('[data-byline]') ?? undefined);

        for (const name of ['flex', 'flex-col', 'items-start', 'w-fit', 'max-w-full', 'empty:hidden'])
            expect(byline.classList.contains(name)).toBe(true);

        expect(byline.classList.contains('hidden')).toBe(false);
        expect(byline.classList.contains('flex-wrap')).toBe(false);
    });

    test('in wide compact a linked row pads its byline clear of the sticker; a linkless row has no sticker to clear', () => {
        const pad = '@min-[34em]:in-data-[density=compact]:pr-[calc(3rem+3em)]';
        const linked = renderRow();

        expect(found(linked.container.querySelector('[data-byline]') ?? undefined).classList.contains(pad)).toBe(true);
        linked.unmount();

        const { container } = renderRow({ url: null });

        expect(found(container.querySelector('[data-byline]') ?? undefined).classList.contains(pad)).toBe(false);
    });

    // A feed's own page has no byline: the box holds nothing, so empty:hidden drops it and its margin.
    test('with no byline, the byline box is empty', () => {
        const { container } = renderRow({}, null);

        expect(found(container.querySelector('[data-byline]') ?? undefined).childNodes.length).toBe(0);
        // So the wide column's has-[[data-byline]:not(:empty)] can't match, and the row keeps the stack.
        expect(container.querySelector('[data-byline]:not(:empty)')).toBeNull();
    });

    // From 60em a row with a byline gives it its own column; a feed's own page (empty byline) keeps the stack.
    test('a wide row with a byline sets the column width on the li, where the sticker can read it', () => {
        const { container } = renderRow();
        const li = found(container.querySelector('li') ?? undefined);

        expect(ROW_BYLINE_COLUMN).toBe('@min-[60em]:has-[[data-byline]:not(:empty)]:[--byline-col:15rem]');
        expect(li.classList.contains(ROW_BYLINE_COLUMN)).toBe(true);
    });

    test('the body cell becomes a two-column grid under the same condition', () => {
        const { container } = renderRow();
        const body = found(screen.getByRole('heading').parentElement ?? undefined);

        for (const name of ['grid', '[grid-template-columns:minmax(0,1fr)_var(--byline-col)]', '[grid-template-rows:auto_auto_1fr]', 'gap-x-6']) {
            expect(ROW_BODY_GRID.split(' ')).toContain(`@min-[60em]:has-[[data-byline]:not(:empty)]:${name}`);
            expect(body.classList.contains(`@min-[60em]:has-[[data-byline]:not(:empty)]:${name}`)).toBe(true);
        }

        expect(found(container.querySelector('[data-byline]') ?? undefined).parentElement).toBe(body);
    });

    test('title, note and excerpt stay in column 1; the byline takes column 2 from the top', () => {
        const { container } = renderRow();
        const byline = found(container.querySelector('[data-byline]') ?? undefined);

        expect(screen.getByRole('heading').classList.contains('col-start-1')).toBe(true);
        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').classList.contains('col-start-1')).toBe(true);
        expect(ROW_BYLINE_PLACE).toBe('@min-[60em]:col-start-2 @min-[60em]:row-start-1 @min-[60em]:row-span-3 @min-[60em]:self-start @min-[60em]:mt-0');

        for (const name of ROW_BYLINE_PLACE.split(' '))
            expect(byline.classList.contains(name)).toBe(true);
    });

    test('the linkless note stays in column 1', () => {
        renderRow({ url: null });

        expect(screen.getByText('No link to the original').classList.contains('col-start-1')).toBe(true);
    });

    // The column has no sticker over it, so the compact padding that cleared it goes.
    test('a wide column resets the byline\'s compact padding', () => {
        const { container } = renderRow();

        expect(found(container.querySelector('[data-byline]') ?? undefined).classList.contains('@min-[60em]:in-data-[density=compact]:pr-0')).toBe(true);
    });

    test('the sticker moves left of the byline column', () => {
        const { container } = renderRow();
        const sticker = found(container.querySelector('li > span[aria-hidden="true"]') ?? undefined);

        expect(sticker.classList.contains('@min-[60em]:group-has-[[data-byline]:not(:empty)]:right-[calc(var(--byline-col)+2.5rem)]')).toBe(true);
    });

    test('the DOM order is unchanged: title, note, byline, excerpt', () => {
        renderRow({ url: null });

        const body = found(screen.getByRole('heading').parentElement ?? undefined);

        expect([...body.children].map((child) => child.tagName + (child.hasAttribute('data-byline') ? '[byline]' : ''))).toEqual(['H3', 'P', 'DIV[byline]', 'P']);
    });

    // Touch has no hover, so the row says it opens elsewhere at rest: a ↗ after the time.
    test('on touch, the time ends in an open-elsewhere icon', () => {
        const { container } = renderRow();
        const time = found(container.querySelector('time') ?? undefined);
        const icon = found(time.querySelector('svg') ?? undefined);

        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(icon.classList.contains('hidden')).toBe(true);
        expect(icon.classList.contains('pointer-coarse:inline')).toBe(true);
        expect(time.textContent).toBe('2h ago');
    });

    test('a row with no link has no open-elsewhere icon and no Open sticker', () => {
        const { container } = renderRow({ url: null });

        expect(container.querySelector('svg')).toBeNull();
        expect(container.querySelector('li > span[aria-hidden="true"]')).toBeNull();
    });

    // "Wed 11:07 p.m." stays on one line in 12-hour locales.
    test('the time never wraps', () => {
        const { container } = renderRow();

        expect(container.querySelector('time')?.classList.contains('whitespace-nowrap')).toBe(true);
    });
});
