// ArticleRow: the title opens the reader in the same tab; the Postmark opens the original; the byline's links are their own click.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { ArticleRow, ROW_BODY_GRID, ROW_POSTMARK_CLEARANCE, ROW_BYLINE_COLUMN, ROW_BYLINE_PLACE, ROW_GRID } from '../../../../src/features/items/components/article-row';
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
const READER_HREF = '/user/c/design/a/a1' as Route;
const ORIGINAL = 'https://css-tricks.com/styling-scrollbars';

// `originalHref`: null for a row with no safe link to the original.
const BYLINE = <span>CSS-Tricks</span>;

function renderRow(overrides: Partial<ItemSummary> = {}, byline: ReactNode = BYLINE, originalHref: string | null = ORIGINAL, onOpen?: () => void) {
    return render(
        <ul>
            <ArticleRow item={item(overrides)} time={TIME} readerHref={READER_HREF} originalHref={originalHref} onOpen={onOpen}>
                {byline}
            </ArticleRow>
        </ul>,
    );
}

function postmark() {
    return screen.queryByRole('link', { name: /Open original/ });
}

describe('ArticleRow', () => {
    test('the title links to the reader in the same tab', () => {
        renderRow();

        const link = screen.getByRole('link', { name: 'Unread, Styling scrollbars' });

        expect(link.getAttribute('href')).toBe(READER_HREF);
        expect(link.hasAttribute('target')).toBe(false);
        expect(link.textContent).not.toContain('(opens in new tab)');
    });

    test('a row without a link to the original still opens the reader', () => {
        const { container } = renderRow({ url: null }, <span>CSS-Tricks</span>, null);
        const li = found(container.querySelector('li') ?? undefined);

        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }).getAttribute('href')).toBe(READER_HREF);
        expect(li.classList.contains('hover:bg-ground-2')).toBe(true);
        expect(li.classList.contains('has-[h3_a:focus-visible]:outline-2')).toBe(true);
        // The note says why there is no Postmark, so it sits right under the title.
        expect(screen.getByRole('heading').nextElementSibling?.textContent).toBe('No link to the original');
        expect(postmark()).toBeNull();
    });

    test('the Postmark sits above the row\'s full-size click area', () => {
        renderRow();

        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }).classList.contains('after:inset-0')).toBe(true);
        expect(found(postmark()?.parentElement ?? undefined).classList.contains('z-10')).toBe(true);
    });

    test('a row with a link has a Postmark to the original; a row without one has none', () => {
        const { container, unmount } = renderRow();

        expect(postmark()?.getAttribute('href')).toBe(ORIGINAL);
        // It shows on the row's hover and focus (reveal="row" reads the group/row).
        expect(found(container.querySelector('li') ?? undefined).classList.contains('group/row')).toBe(true);
        expect(postmark()?.classList.contains('opacity-0')).toBe(true);
        unmount();

        renderRow({}, <span>CSS-Tricks</span>, null);
        expect(postmark()).toBeNull();
    });

    // The Postmark is the row's only way to the original, so no container width hides it (large text in a narrow folder).
    test('the Postmark is never hidden by width, and its slot in the time row is sized in px', () => {
        const { container } = renderRow();
        const slot = found(postmark()?.parentElement ?? undefined);

        expect([...slot.classList, ...found(postmark() ?? undefined).classList].filter((name) => /^@(max|min)-\[[^\]]+\]:(hidden|invisible)$/.test(name))).toEqual([]);
        expect(ROW_POSTMARK_CLEARANCE).toBe('@max-[34em]:pr-[calc(44px+2rem)]');
        expect(found(container.querySelector('time')?.parentElement ?? undefined).classList.contains('@max-[34em]:pr-[calc(44px+2rem)]')).toBe(true);
    });

    test('the Open sticker is gone', () => {
        const { container } = renderRow();

        expect(screen.queryByText('Open')).toBeNull();
        expect(container.querySelector('li > span[aria-hidden="true"]')).toBeNull();
    });

    test('clicking the title calls onOpen', () => {
        const opened: string[] = [];

        renderRow({}, <span>CSS-Tricks</span>, ORIGINAL, () => opened.push('open'));
        fireEvent.click(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }));

        expect(opened).toEqual(['open']);
    });

    // Compact drops the excerpt; and the excerpt keeps the reader's line length.
    test('the excerpt keeps the reader\'s measure and hides in compact', () => {
        renderRow();

        const excerpt = screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.');

        expect(excerpt.classList.contains('max-w-measure')).toBe(true);
        expect(excerpt.classList.contains(COMPACT_HIDDEN)).toBe(true);
    });

    test('every row clamps its excerpt to two lines, one with no link to the original too', () => {
        const { unmount } = renderRow();

        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').classList.contains('line-clamp-2')).toBe(true);
        unmount();

        renderRow({ url: null }, <span>CSS-Tricks</span>, null);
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
    test('the underline follows a hover on the title link, not on the whole row', () => {
        renderRow();

        const link = screen.getByRole('link', { name: /Styling scrollbars/ });

        expect([...link.classList].filter((name) => name.startsWith('group-hover:'))).toEqual([]);
        // Gated on hover-capable devices: on touch, :hover sticks after a tap.
        expect([...link.classList].filter((name) => name.startsWith('group-has-[h3_a:hover]:'))).toEqual([]);
        expect([...link.classList].some((name) => name.startsWith('[@media(hover:hover)]:group-has-[h3_a:hover]:'))).toBe(true);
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

    // Every row keeps the Postmark's space, so rows with and without one line up.
    test('in wide compact every row pads its byline clear of the Postmark', () => {
        const pad = '@min-[34em]:in-data-[density=compact]:pr-[calc(3rem+3em)]';
        const linked = renderRow();

        expect(found(linked.container.querySelector('[data-byline]') ?? undefined).classList.contains(pad)).toBe(true);
        linked.unmount();

        const { container } = renderRow({ url: null }, <span>CSS-Tricks</span>, null);

        expect(found(container.querySelector('[data-byline]') ?? undefined).classList.contains(pad)).toBe(true);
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
        renderRow({ url: null }, <span>CSS-Tricks</span>, null);

        expect(screen.getByText('No link to the original').classList.contains('col-start-1')).toBe(true);
    });

    // From 60em the Postmark sits at the byline column's end, so the byline keeps clear of it in every density.
    test('a wide column keeps the byline clear of the Postmark at its end', () => {
        const byline = found(renderRow().container.querySelector('[data-byline]') ?? undefined);

        expect(byline.classList.contains('@min-[60em]:pr-[calc(42px+0.75rem)]')).toBe(true);
        expect(byline.classList.contains('@min-[60em]:in-data-[density=compact]:pr-[calc(42px+0.75rem)]')).toBe(true);
    });

    test('the DOM order is unchanged: title, note, byline, excerpt', () => {
        renderRow({ url: null }, <span>CSS-Tricks</span>, null);

        const body = found(screen.getByRole('heading').parentElement ?? undefined);

        expect([...body.children].map((child) => child.tagName + (child.hasAttribute('data-byline') ? '[byline]' : ''))).toEqual(['H3', 'P', 'DIV[byline]', 'P']);
    });

    // The title no longer leaves the app, so the time carries no open-elsewhere icon.
    test('the time has no open-elsewhere icon', () => {
        const { container } = renderRow();

        expect(found(container.querySelector('time') ?? undefined).querySelector('svg')).toBeNull();
    });

    // "Wed 11:07 p.m." stays on one line in 12-hour locales.
    test('the time never wraps', () => {
        const { container } = renderRow();

        expect(container.querySelector('time')?.classList.contains('whitespace-nowrap')).toBe(true);
    });
});
