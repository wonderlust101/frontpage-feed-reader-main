// NoResults: a search that finds nothing under a filter names the filter, and its button clears both, since the filter
// may be what hides the feed.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { NoResults } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-notices';

withDom();

describe('NoResults', () => {
    test('a search alone says nothing matches and offers to clear it', () => {
        render(<NoResults search="bbc " filters={[]} onClear={() => {}} />);

        expect(screen.getByText('Nothing matches “bbc”')).toBeDefined();
        expect(screen.getByRole('button', { name: 'Clear Search' })).toBeDefined();
    });

    test('under a filter it names the filter and clears both', () => {
        const onClear = mock(() => {});

        render(<NoResults search="bbc" filters={['Needs attention']} onClear={onClear} />);
        expect(screen.getByText('Nothing in Needs attention matches “bbc”')).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Clear Search and Filters' }));
        expect(onClear).toHaveBeenCalledTimes(1);
    });
});
