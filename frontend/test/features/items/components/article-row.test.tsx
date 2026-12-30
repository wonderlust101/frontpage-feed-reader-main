// ArticleRow: the title opens the reader in the same tab; the row's menu (`actions`) holds the way to the original; the byline's links are their own click.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { ArticleRow, ROW_ACTIONS_CLEARANCE, ROW_GRID, type ArticleTarget } from '../../../../src/features/items/components/article-row';
import { found } from '../../../helpers/reader';
import { ReadDot } from '../../../../src/features/items/components/read-dot';
import type { RowTime } from '../../../../src/features/items/day-groups';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
const TIME: RowTime = { label: '2h ago', dateTime: SORT_AT, full: 'December 4, 2026 at 8:15 AM' };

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

const COMPACT_HIDDEN = 'in-data-[density=compact]:hidden';
const READER_HREF = '/category/design/a1' as Route;
const READER: ArticleTarget = { kind: 'reader', href: READER_HREF };
const SITE: ArticleTarget = { kind: 'site', href: 'https://www.cockroachlabs.com/blog/v26', site: 'cockroachlabs.com' };

// `hasOriginal`: false for a row with no safe link to the original.
const BYLINE = <span>CSS-Tricks</span>;

function renderRow(overrides: Partial<ItemSummary> = {}, byline: ReactNode = BYLINE, hasOriginal = true, onOpen?: () => void, target = READER) {
    return render(
        <ul>
            <ArticleRow item={item(overrides)} time={TIME} target={target} hasOriginal={hasOriginal} onOpen={onOpen} actions={<button type="button">Actions</button>}>
                {byline}
            </ArticleRow>
        </ul>,
    );
}

function menu() {
    return screen.getByRole('button', { name: 'Actions' });
}

describe('ArticleRow', () => {
    test('an article Show put in says New by its time, in the time cell and in the mid-width line', () => {
        const row = (isNew: boolean) => (
            <ul><ArticleRow item={item()} time={{ ...TIME, isNew }} target={READER} hasOriginal onOpen={undefined}>{BYLINE}</ArticleRow></ul>
        );
        const { container, rerender } = render(row(true));

        expect(container.querySelector('.dot-and-time')?.parentElement?.textContent).toBe('2h ago · New');
        expect(container.querySelector('[data-lead]')?.textContent).toBe('2h ago · New');
        rerender(row(false));
        expect(container.textContent).not.toContain('New');
    });

    test("the tour's first step finds the dot and its time in one box, only while the article is unread", () => {
        const row = (isRead: boolean) => (
            <ul>
                <ArticleRow item={item({ isRead })} time={TIME} target={READER} hasOriginal status={<ReadDot isRead={isRead} />}>
                    {BYLINE}
                </ArticleRow>
            </ul>
        );
        const { container, rerender } = render(row(false));
        const named = () => Array.from(container.querySelectorAll('[data-tour="story-dot"]'));

        // The time cell, and the mid-width line's copy.
        expect(named().map((box) => [box.querySelectorAll('.read-dot').length, box.textContent])).toEqual([[1, '2h ago'], [1, '2h ago']]);

        rerender(row(true));
        expect(named()).toEqual([]);
    });

    test('the title links to the reader in the same tab', () => {
        renderRow();

        const link = screen.getByRole('link', { name: 'Unread, Styling scrollbars' });

        expect(link.getAttribute('href')).toBe(READER_HREF);
        expect(link.hasAttribute('target')).toBe(false);
        expect(link.textContent).not.toContain('(opens in new tab)');
    });

    describe('an item with nothing to read opens its site', () => {
        const LINK_NAME = 'Unread, New versions of CockroachDB (opens cockroachlabs.com in a new tab)';
        const renderLinkOut = (onOpen?: () => void) => renderRow({ title: 'New versions of CockroachDB', isLinkOnly: true }, BYLINE, true, onOpen, SITE);

        test('in a new tab, saying where', () => {
            renderLinkOut();

            const link = screen.getByRole('link', { name: LINK_NAME });

            expect(link.getAttribute('href')).toBe('https://www.cockroachlabs.com/blog/v26');
            expect(link.getAttribute('target')).toBe('_blank');
            expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        });

        // A word joiner, not a nowrap word: a long last word (a bare web address) can still wrap, so nothing scrolls sideways.
        test('the external-link icon is joined to the title, in the title and its height-keeping copy', () => {
            const { container } = renderLinkOut();
            const glued = [...container.querySelectorAll('h3 .whitespace-nowrap')];

            expect(glued.map((span) => span.textContent)).toEqual(['\u2060', '\u2060']);
            expect(glued.every((span) => span.previousSibling?.textContent?.endsWith('New versions of CockroachDB'))).toBe(true);
            expect(glued.every((span) => span.lastElementChild?.matches('svg.lucide-external-link[aria-hidden="true"]'))).toBe(true);
        });

        test('clicking the title calls onOpen', () => {
            const opened: string[] = [];

            renderLinkOut(() => opened.push('open'));
            fireEvent.click(screen.getByRole('link', { name: LINK_NAME }));

            expect(opened).toEqual(['open']);
        });

        test('a title ending in a space puts the icon right after its last word', () => {
            const { container } = renderRow({ title: 'New versions of CockroachDB ', isLinkOnly: true }, BYLINE, true, undefined, SITE);

            expect(container.querySelector('h3 .whitespace-nowrap')?.previousSibling?.textContent).toBe('New versions of CockroachDB');
        });

        test('a middle click calls onOpen too', () => {
            const opened: string[] = [];

            renderLinkOut(() => opened.push('open'));
            fireEvent(screen.getByRole('link', { name: LINK_NAME }), new MouseEvent('auxclick', { bubbles: true, button: 1 }));

            expect(opened).toEqual(['open']);
        });

        test('a one-word title keeps its icon too', () => {
            const { container } = renderRow({ title: 'Changelog', isLinkOnly: true }, BYLINE, true, undefined, SITE);

            expect(container.querySelector('h3 .whitespace-nowrap')?.previousSibling?.textContent).toBe('Changelog');
        });
    });

    test('a row that opens the reader has no external-link icon', () => {
        const { container } = renderRow();

        expect(container.querySelector('h3 svg')).toBeNull();
    });

    test('a row without a link to the original still opens the reader', () => {
        const { container } = renderRow({ url: null }, <span>CSS-Tricks</span>, false);
        const li = found(container.querySelector('li') ?? undefined);

        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }).getAttribute('href')).toBe(READER_HREF);
        expect(li.classList.contains('hover:bg-ground-2')).toBe(true);
        expect(li.classList.contains('has-[h3_a:focus-visible]:outline-2')).toBe(true);
        // The note says why the menu has no Open original, so it sits right under the title.
        expect(screen.getByRole('heading').nextElementSibling?.textContent).toBe('No link to the original');
    });

    test('the menu sits above the row\'s full-size click area', () => {
        renderRow();

        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }).classList.contains('after:inset-0')).toBe(true);
        expect(found(menu().parentElement ?? undefined).classList.contains('z-10')).toBe(true);
    });

    // Open original lives in the menu: the row has no stamp of its own.
    test('a row has no Postmark', () => {
        renderRow();

        expect(screen.queryByRole('link', { name: /Open Original/ })).toBeNull();
    });

    // No container width hides the menu (large text in a narrow folder), and its slot in the time row grows with the trigger.
    test('the menu is never hidden by width, and its slot in the time row is sized as the trigger is', () => {
        const { container } = renderRow();
        const slot = found(menu().parentElement ?? undefined);

        expect([...slot.classList].filter((name) => /^@(max|min)-\[[^\]]+\]:(hidden|invisible)$/.test(name))).toEqual([]);
        expect(ROW_ACTIONS_CLEARANCE).toBe('@max-[34em]:pr-[calc(2.75rem+2rem)]');
        expect(found(container.querySelector('.dot-and-time')?.parentElement ?? undefined).classList.contains('@max-[34em]:pr-[calc(2.75rem+2rem)]')).toBe(true);
    });

    test('the Open sticker is gone', () => {
        const { container } = renderRow();

        expect(screen.queryByText('Open')).toBeNull();
        expect(container.querySelector('li > span[aria-hidden="true"]')).toBeNull();
    });

    test('clicking the title calls onOpen', () => {
        const opened: string[] = [];

        renderRow({}, <span>CSS-Tricks</span>, true, () => opened.push('open'));
        fireEvent.click(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }));

        expect(opened).toEqual(['open']);
    });

    // Compact drops the excerpt; and the excerpt keeps the reader's line length.
    test('the excerpt hides in compact', () => {
        renderRow();

        const excerpt = screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.');

        expect(excerpt.classList.contains(COMPACT_HIDDEN)).toBe(true);
    });

    test('every row clamps its excerpt to two lines, one with no link to the original too', () => {
        const { unmount } = renderRow();

        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').classList.contains('line-clamp-2')).toBe(true);
        unmount();

        renderRow({ url: null }, <span>CSS-Tricks</span>, false);
        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').classList.contains('line-clamp-2')).toBe(true);
    });

    test('the title and the excerpt say their language; our own words around them stay English', () => {
        const { container } = renderRow({ title: 'Une semaine calme', summary: 'Le port attend.', feed: { ...item().feed, language: 'fr' } }, BYLINE, true, undefined, SITE);
        const spoken = Array.from(container.querySelectorAll('[lang]:not([aria-hidden])'));

        expect(spoken.map((element) => [element.getAttribute('lang'), element.textContent?.replace('\u2060', '')])).toEqual([['fr', 'Une semaine calme'], ['fr', 'Le port attend.']]);
        expect(screen.getByRole('link', { name: /^Unread, Une semaine calme.*opens cockroachlabs.com in a new tab/ })).toBeDefined();
    });

    test('a feed that gives no language leaves the page\'s', () => {
        expect(renderRow().container.querySelector('[lang]')).toBeNull();
    });

    // These languages put no spaces between words, so a whole paragraph would count as one.
    test.each([
        ['Japanese', '新しい駅が春に開業し、街の中心まで十分で行けるようになります。'],
        ['Chinese', '新车站将于春季启用，十分钟即可到达市中心。'],
        ['Thai', 'สถานีใหม่จะเปิดในฤดูใบไม้ผลิ และใช้เวลาสิบนาทีถึงใจกลางเมือง'],
    ])('a summary in %s shows', (_, summary) => {
        renderRow({ summary });

        expect(screen.getByText(summary)).toBeTruthy();
    });

    test.each(['Comments', 'Continue reading', '続きを読む'])('a link’s label (%s) is no summary', (summary) => {
        renderRow({ summary });

        expect(screen.queryByText(summary)).toBeNull();
    });

    test('an excerpt equal to the title is hidden', () => {
        const { container } = renderRow({ summary: '  styling SCROLLBARS ' });

        expect(container.querySelectorAll('p[dir="auto"]').length).toBe(0);
        expect(container.textContent).not.toContain('styling SCROLLBARS');
    });

    test("a link's label sent as the summary (Hacker News' \"Comments\") is no excerpt", () => {
        const { container } = renderRow({ summary: 'Comments' });

        expect(container.querySelectorAll('p[dir="auto"]').length).toBe(0);
        expect(container.textContent).not.toContain('Comments');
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

    // A byline link (the Dot tag) sits above the stretched title link; hovering it must not look like opening the article.
    test('the underline follows a hover on the title link, not on the whole row', () => {
        renderRow();

        const link = screen.getByRole('link', { name: /Styling scrollbars/ });

        expect([...link.classList].filter((name) => name.startsWith('group-hover:'))).toEqual([]);
        // Tailwind's own hover is only for a pointer that can hover: on touch, :hover sticks after a tap.
        expect([...link.classList]).toContain('hover:underline');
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

    // A feed's own page has no byline: the box holds nothing, so empty:hidden drops it and its margin.
    // It holds only the time a mid-width row shows at its head, so outside that width the line hides.
    test('with no byline, the byline box holds only the mid-width time', () => {
        const { container } = renderRow({}, null);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);

        expect([...byline.children].map((child) => child.hasAttribute('data-lead'))).toEqual([true]);
        expect(byline.className).toContain('[&:not(:has(>:not([data-lead])))]:@min-[48em]:hidden');
    });

    // Mid-width, the time cell is read but not shown and the byline's copy is shown but not read: one time either way.
    test('the byline\'s copy of the time is unspoken, and the time cell is only visually hidden mid-width', () => {
        const { container } = renderRow();

        expect(container.querySelector('[data-lead]')?.getAttribute('aria-hidden')).toBe('true');
        expect(container.querySelectorAll('time')).toHaveLength(1);
        expect(container.querySelector('.dot-and-time')?.parentElement?.className).toContain('@min-[34em]:@max-[48em]:sr-only');
    });

    // E3: title, byline and summary share one width (measured in the browser, as are AC-6's hit areas).
    test('title, byline and summary sit in one text column', () => {
        const { container } = renderRow();
        const column = found(screen.getByRole('heading').parentElement ?? undefined);

        expect(found(container.querySelector('[data-byline]') ?? undefined).parentElement).toBe(column);
        expect(screen.getByText('A practical look at scrollbar-color and scrollbar-gutter.').parentElement).toBe(column);
    });

    test('the DOM order is unchanged: title, note, byline, excerpt', () => {
        renderRow({ url: null }, <span>CSS-Tricks</span>, false);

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
