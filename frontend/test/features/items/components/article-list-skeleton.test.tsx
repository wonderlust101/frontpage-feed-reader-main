// ArticleListSkeleton: ghost rows with the real row's lines, so the list doesn't jump when it loads.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ArticleListSkeleton, GHOST_CARD, GHOST_TITLE } from '../../../../src/features/items/components/article-list-skeleton';
import { ROW_ACTIONS_CLEARANCE, ROW_BODY_CELL, ROW_GRID, ROW_TEXT_COLUMN, ROW_TIME_CELL, ROW_TIME_MID } from '../../../../src/features/items/components/article-row';
import { CARD_ARTICLE, CARD_FEED_LINE, CARD_FOOT, CARD_ITEM } from '../../../../src/features/items/components/article-card';
import { MEDIA_GRID, MEDIA_TIME_MID, PICTURE_CELL } from '../../../../src/features/items/components/media-row';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { found } from '../../../helpers/reader';

withDom();

// Each ghost row's cells, by the real row's part each one is drawn with.
function ghostCells(layout: 'list' | 'media' | 'cards') {
    const { container } = render(<ArticleListSkeleton layout={layout} />);
    const rows = container.querySelectorAll('[role="status"] > [aria-hidden] > :last-child > *');
    const part = new Map([[ROW_GRID, 'list row'], [MEDIA_GRID, 'media row'], [`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE} ${ROW_TIME_MID}`, 'time'], [`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE} ${MEDIA_TIME_MID}`, 'time'], [PICTURE_CELL, 'picture'], [ROW_BODY_CELL, 'text']]);

    return [...rows].map((row) => [part.get(row.className.replace(/ border-b.*$/, '')), ...[...row.children].map((cell) => part.get(cell.className))]);
}

// Each ghost card's cells, by the real card's part each one is drawn with (the picture's box and the summary by variant).
function ghostCards(scope: ItemScope['kind'], variant?: 'picture' | 'band') {
    const { container } = render(<ArticleListSkeleton scope={scope} layout="cards" variant={variant} />);
    const cards = container.querySelectorAll('[role="status"] > [aria-hidden] > :last-child > *');
    const parts = new Map([
        [CARD_ITEM, 'card'],
        [CARD_ARTICLE, 'card'],
        [CARD_FEED_LINE, 'feed'],
        [CARD_FOOT, 'foot'],
        [GHOST_TITLE, 'title'],
        [GHOST_CARD.picture.box, '3/2 picture'],
        [GHOST_CARD.picture.title, '3-line title'],
        [GHOST_CARD.picture.summary, '2-line summary'],
        [GHOST_CARD.band.box, '9/2 band'],
        [GHOST_CARD.band.summary, '5-line summary'],
    ]);
    const partOf = (cell: Element | null) => (cell?.hasAttribute('data-category') ? 'category' : parts.get(cell?.className ?? ''));

    return [...cards].map((card) => [partOf(card), partOf(card.firstElementChild), ...[...(card.firstElementChild?.children ?? [])].map(partOf)]);
}

// Each ghost row's byline is one line: a bar for the feed link, then one for the category link (after the mid-width
// row's time bar, not counted).
function bylineLines(scope?: ItemScope['kind']) {
    const { container } = render(<ArticleListSkeleton scope={scope} layout="list" />);
    const bylines = container.querySelectorAll('[data-byline]');

    return [...bylines].map((byline) => byline.querySelectorAll(':scope > :not([data-lead])').length);
}

describe('ArticleListSkeleton', () => {
    test('the time bar shows in every density, as the real row\'s time does', () => {
        const { container } = render(<ArticleListSkeleton layout="list" />);
        const cell = found(container.querySelector(`[class="${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE} ${ROW_TIME_MID}"]`) ?? undefined);

        expect(cell.className.includes('density=compact')).toBe(false);
        expect(container.querySelector('[class*="not-in-data-[density=compact]:hidden"]')).toBeNull();
    });

    test('the ghost heading is as tall as the real date heading, so the list does not jump', () => {
        const { container } = render(<ArticleListSkeleton layout="list" />);

        expect(container.querySelector('[class*="h-(--date-heading-h)"]')).not.toBeNull();
    });

    // Its line holds only the time a mid-width row shows there, and is hidden at any other width.
    test('a feed page\'s ghost rows have no feed or category bar', () => {
        expect(bylineLines('feed')).toEqual([0, 0, 0]);
    });

    test('a category page\'s ghost rows have the feed line only', () => {
        expect(bylineLines('category')).toEqual([1, 1, 1]);
    });

    test('All items\' ghost rows, and the default, have the feed line and the category line', () => {
        expect(bylineLines('all')).toEqual([2, 2, 2]);
        expect(bylineLines()).toEqual([2, 2, 2]);
    });

    test('says which layout it draws', () => {
        const { container } = render(<ArticleListSkeleton layout="media" />);

        expect(container.querySelector<HTMLElement>('[role="status"]')?.dataset.layout).toBe('media');
    });

    // A ghost row that differs from the real one would jump when the rows arrive.
    test('Media\'s ghost rows are the real Media row\'s columns: the time, a picture, then the text', () => {
        expect(ghostCells('media')).toEqual(Array(3).fill(['media row', 'time', 'picture', 'text']));
    });

    test('List\'s ghost rows have no picture', () => {
        expect(ghostCells('list')).toEqual(Array(3).fill(['list row', 'time', 'text']));
    });

    // A ghost card's cells are the real picture card's, so nothing jumps when the cards arrive.
    // On All items a card also names its category, on a line of its own under the feed's.
    test('Cards\' ghost cards are the real card\'s cells: a 3:2 picture, a 3-line title, the feed line, the summary, the foot', () => {
        expect(ghostCards('all')).toEqual(Array(3).fill(['card', 'card', '3/2 picture', '3-line title', 'feed', 'category', '2-line summary', 'foot']));
        expect(ghostCards('feed')).toEqual(Array(3).fill(['card', 'card', '3/2 picture', '3-line title', '2-line summary', 'foot']));
    });

    // Where the page already knows its feed has few pictures, the ghosts are its band cards.
    test('a text feed\'s ghost cards are band cards: a 9:2 band, the title, a 5-line summary, the foot', () => {
        expect(ghostCards('feed', 'band')).toEqual(Array(3).fill(['card', 'card', '9/2 band', 'title', '5-line summary', 'foot']));
    });

    // The ghost rows share the real row's text width, so the list doesn't move when it loads.
    test('ghost rows use the real row\'s text column, with the byline between title and summary', () => {
        const { container } = render(<ArticleListSkeleton layout="list" />);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);
        const column = found(byline.parentElement ?? undefined);

        expect(column.className).toBe(ROW_TEXT_COLUMN);
        expect(column.children.length).toBe(3);
        expect(column.children[1]).toBe(byline);
    });
});
