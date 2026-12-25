// EmptyFeeds says which filter leaves the list empty. NoResults: a search that finds nothing under a filter names the filter,
// and its button clears both, since the filter may be what hides the feed.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { EmptyFeeds, NoResults } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-notices';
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
        ['all', 'news', 'No Feeds in News Yet'],
    ] as const)('filtered to %s, %s: says so and leads back to every feed', (status, category, title) => {
        const onShowAll = mock(() => {});

        render(<EmptyFeeds query={{ ...parseManagerQuery(new URLSearchParams()), status, category }} category={category ? 'News' : undefined} hasFeeds onShowAll={onShowAll} />);
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(title);
        fireEvent.click(screen.getByRole('button', { name: 'Show Every Feed' }));
        expect(onShowAll).toHaveBeenCalledTimes(1);
    });
});
