// ViewSortSheet: on phones, the views, the view's sorts as a checked list and (on Feeds) its filters, in one bottom sheet
// that a Lemon Done closes.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import { ViewSortSheet } from '../../../../../../src/app/user/settings/subscriptions/_components/view-sort-sheet';
import { parseManagerQuery, type ManagerQuery, type ManagerView } from '../../../../../../src/app/user/settings/subscriptions/_lib/manager-view';

withDom();

function viewHref(view: ManagerView): Route {
    return view === 'all' ? '/user/settings/subscriptions' : `/user/settings/subscriptions?view=${view}`;
}

function renderSheet(view: ManagerView) {
    const picked: ManagerQuery[] = [];
    let closed = 0;

    render(
        <ViewSortSheet
            open
            onClose={() => closed++}
            query={parseManagerQuery(new URLSearchParams({ view }))}
            viewHref={viewHref}
            onView={() => {}}
            onQuery={(query) => picked.push(query)}
            filters={<p>Feed filters</p>}
        />,
    );

    return { picked, closed: () => closed };
}

describe('ViewSortSheet', () => {
    test('Show lists the three views as links, the current one marked', () => {
        renderSheet('categories');

        const show = screen.getByRole('group', { name: 'Show' });

        expect(within(show).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('aria-current')])).toEqual([
            ['All', null],
            ['Categories', 'page'],
            ['Feeds', null],
        ]);
    });

    test('Sort lists the view\'s sorts with the current one checked; picking one sorts by it', () => {
        const { picked } = renderSheet('feeds');
        const sorts = within(screen.getByRole('radiogroup', { name: 'Sort' })).getAllByRole<HTMLInputElement>('radio');

        expect(sorts.map((radio) => [radio.labels?.[0]?.textContent, radio.checked])).toEqual([
            ['Name A–Z', true],
            ['Category', false],
            ['Newest first', false],
            ['Status', false],
        ]);
        fireEvent.click(sorts[3]!);
        expect(picked.map((query) => query.sort)).toEqual(['status']);
    });

    test('Feeds also holds its filters; the other views don\'t', () => {
        renderSheet('feeds');
        expect(screen.getByText('Feed filters') !== null).toBe(true);
    });

    test('All has no filters', () => {
        renderSheet('all');
        expect(screen.queryByText('Feed filters') === null).toBe(true);
    });

    test('Done closes the sheet', () => {
        const { closed } = renderSheet('all');

        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(closed()).toBe(1);
    });
});
