// EmptyFeeds says which filter leaves the list empty. NoResults: a search that finds nothing under a filter names the filter,
// and its button clears both, since the filter may be what hides the feed.

import { withDom } from '../../../../../helpers/dom';
import { UNCATEGORIZED } from '@frontpage/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { EmptyFeeds, NoResults } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-notices';
import { MoveNote } from '../../../../../../src/app/(app)/settings/subscriptions/_components/move-note';
import { parseManagerQuery } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/manager-view';

withDom();

describe('NoResults', () => {
    test('a search alone says nothing matches and offers to clear it', () => {
        render(<NoResults search="bbc " filters={[]} rows="feeds" onClear={() => {}} />);

        expect(screen.getByText('Nothing Matches “bbc”')).toBeDefined();
        expect(screen.getByRole('button', { name: 'Clear Search' })).toBeDefined();
    });

    test('under a filter it names the filter and clears both', () => {
        const onClear = mock(() => {});

        render(<NoResults search="bbc" filters={['Needs attention']} rows="feeds" onClear={onClear} />);
        expect(screen.getByText('Nothing in Needs attention Matches “bbc”')).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Clear Search and Filters' }));
        expect(onClear).toHaveBeenCalledTimes(1);
    });
});

describe('EmptyFeeds', () => {
    test.each([
        ['attention', null, 'Every Feed Is Working'],
        ['pinned', null, 'No Pinned Feeds Yet'],
        ['attention', 'news', 'Every Feed in News Is Working'],
        ['pinned', 'news', 'No Pinned Feeds in News Yet'],
        ['all', UNCATEGORIZED, 'No Feeds in News Yet'],
    ] as const)('filtered to %s, %s: says so and leads back to every feed', (status, category, title) => {
        const onShowAll = mock(() => {});

        render(<EmptyFeeds query={{ ...parseManagerQuery(new URLSearchParams()), status, category }} category={category ? 'News' : undefined} hasFeeds hasUncategorized={false} onShowAll={onShowAll} />);
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title);
        fireEvent.click(screen.getByRole('button', { name: 'Show Every Feed' }));
        expect(onShowAll).toHaveBeenCalledTimes(1);
    });

    test.each([
        [false, '/settings/subscriptions?view=feeds&into=news'],
        [true, '/settings/subscriptions?view=feeds&into=news&category=uncategorized'],
    ])('an empty category leads to moving feeds into it (Uncategorized holds some: %p)', (hasUncategorized, href) => {
        render(<EmptyFeeds query={{ ...parseManagerQuery(new URLSearchParams()), category: 'news' }} category="News" hasFeeds hasUncategorized={hasUncategorized} onShowAll={() => {}} />);

        expect(screen.getByRole('link', { name: 'Move Feeds Here' }).getAttribute('href')).toBe(href);
    });

    test('Move Feeds Here moves focus to the note that takes its place', async () => {
        const { checkVisibility } = Element.prototype;
        const { rerender } = render(<EmptyFeeds query={{ ...parseManagerQuery(new URLSearchParams()), category: 'news' }} category="News" hasFeeds hasUncategorized={false} onShowAll={() => {}} />);

        // Nothing is laid out here; the note counts as shown.
        Element.prototype.checkVisibility = () => true;

        try {
            fireEvent.click(screen.getByRole('link', { name: 'Move Feeds Here' }));
            rerender(<MoveNote name="News" onClear={() => {}} />);
            await waitFor(() => expect(document.activeElement?.hasAttribute('data-move-note')).toBe(true));
        } finally {
            Element.prototype.checkVisibility = checkVisibility;
        }
    });
});
