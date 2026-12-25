// ManagerTabs: the three views as index-divider tabs, links that keep each view's URL, with every tab drawn with the same
// edge so switching moves nothing.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import { ManagerTabs } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-tabs';
import type { ManagerView } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/manager-view';

withDom();

function viewHref(view: ManagerView): Route {
    return view === 'all' ? '/settings/subscriptions' : `/settings/subscriptions?view=${view}`;
}

function renderTabs(view: ManagerView, counts = { categories: 2, feeds: 5 }) {
    render(<ManagerTabs view={view} viewHref={viewHref} counts={counts} />);
}

describe('ManagerTabs', () => {
    test('three links named with their counts, each to its view', () => {
        renderTabs('all');

        const links = screen.getAllByRole('link');

        expect(links.map((link) => link.textContent)).toEqual(['All', 'Categories 2', 'Feeds 5']);
        expect(links.map((link) => link.getAttribute('href'))).toEqual(['/settings/subscriptions', '/settings/subscriptions?view=categories', '/settings/subscriptions?view=feeds']);
        expect(screen.getByRole('navigation', { name: 'Views' }).contains(links[0] ?? null)).toBe(true);
    });

    // Zeros would read as an empty library.
    test('without counts (the lists didn’t load) the tabs give their names alone', () => {
        render(<ManagerTabs view="feeds" viewHref={viewHref} />);

        expect(screen.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual(['All', 'Categories', 'Feeds']);
    });

    test('the current view is marked, and only it', () => {
        renderTabs('categories');

        expect(screen.getAllByRole('link').map((link) => link.getAttribute('aria-current'))).toEqual([null, 'page', null]);
    });

    test('every tab has the same edge width in every state, so switching views moves nothing', () => {
        renderTabs('feeds');

        const widths = screen.getAllByRole('link').map((link) => [...link.classList].filter((name) => /^border(-[xytblr])?-\[?\d/.test(name)).join(' '));

        expect(new Set(widths).size).toBe(1);
        expect(widths[0]).not.toBe('');
    });
});
