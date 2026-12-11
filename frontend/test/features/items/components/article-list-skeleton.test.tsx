// ArticleListSkeleton: ghost rows with the real row's lines, so the list doesn't jump when it loads.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ArticleListSkeleton } from '../../../../src/features/items/components/article-list-skeleton';
import { ROW_BODY_GRID, ROW_BYLINE_COLUMN, ROW_BYLINE_PLACE, ROW_ACTIONS_CLEARANCE, ROW_TIME_CELL } from '../../../../src/features/items/components/article-row';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { found } from '../../../helpers/reader';

withDom();

// Each ghost row's byline is a column of one-line boxes: the feed line, then the category line.
function bylineLines(scope?: ItemScope['kind']) {
    const { container } = render(<ArticleListSkeleton scope={scope} />);
    const bylines = container.querySelectorAll('[data-byline]');

    return [...bylines].map((byline) => byline.children.length);
}

describe('ArticleListSkeleton', () => {
    test('the time bar shows in every density, as the real row\'s time does', () => {
        const { container } = render(<ArticleListSkeleton />);
        const cell = found(container.querySelector(`[class="${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE}"]`) ?? undefined);

        expect(cell.className.includes('density=compact')).toBe(false);
        expect(container.querySelector('[class*="not-in-data-[density=compact]:hidden"]')).toBeNull();
    });

    test('the ghost heading is as tall as the real date heading, so the list does not jump', () => {
        const { container } = render(<ArticleListSkeleton />);

        expect(container.querySelector('[class*="h-(--date-heading-h)"]')).not.toBeNull();
    });

    test('a feed page\'s ghost rows have no byline', () => {
        expect(bylineLines('feed')).toEqual([]);
    });

    test('a category page\'s ghost rows have the feed line only', () => {
        expect(bylineLines('category')).toEqual([1, 1, 1]);
    });

    test('All items\' ghost rows, and the default, have the feed line and the category line', () => {
        expect(bylineLines('all')).toEqual([2, 2, 2]);
        expect(bylineLines()).toEqual([2, 2, 2]);
    });

    // The ghost rows share the real row's wide column, so the list doesn't move when it loads.
    test('ghost rows use the real row\'s byline column', () => {
        const { container } = render(<ArticleListSkeleton />);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);
        const body = found(byline.parentElement ?? undefined);

        expect(found(body.parentElement ?? undefined).className.split(' ')).toContain(ROW_BYLINE_COLUMN);

        for (const name of [...ROW_BODY_GRID.split(' ')])
            expect(body.classList.contains(name)).toBe(true);

        for (const name of ROW_BYLINE_PLACE.split(' '))
            expect(byline.classList.contains(name)).toBe(true);

        expect(found(body.firstElementChild ?? undefined).classList.contains('col-start-1')).toBe(true);
        expect(found(body.lastElementChild ?? undefined).classList.contains('col-start-1')).toBe(true);
    });
});
