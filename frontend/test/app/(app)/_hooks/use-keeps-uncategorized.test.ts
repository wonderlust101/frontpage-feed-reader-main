// useKeepsUncategorized: once Uncategorized's row has shown (it held feeds, or its page was open), it stays until the
// next full load, so filing its last feed or leaving its page at 0 never removes it.

import { withDom } from '../../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { useKeepsUncategorized } from '../../../../src/app/(app)/_hooks/use-keeps-uncategorized';

withDom();

function setup(hasFeeds: boolean, isOnItsPage: boolean) {
    return renderHook(({ hasFeeds, isOnItsPage }) => useKeepsUncategorized(hasFeeds, isOnItsPage), { initialProps: { hasFeeds, isOnItsPage } });
}

describe('useKeepsUncategorized', () => {
    test('shown with feeds, it stays once its last feed is filed', () => {
        const { result, rerender } = setup(true, false);

        expect(result.current).toBe(true);
        rerender({ hasFeeds: false, isOnItsPage: false });
        expect(result.current).toBe(true);
    });

    test('not shown at first, it turns on once a feed lands in it, and stays', () => {
        const { result, rerender } = setup(false, false);

        expect(result.current).toBe(false);
        rerender({ hasFeeds: true, isOnItsPage: false });
        expect(result.current).toBe(true);
        rerender({ hasFeeds: false, isOnItsPage: false });
        expect(result.current).toBe(true);
    });

    test('never shown, it stays off', () => {
        const { result, rerender } = setup(false, false);

        rerender({ hasFeeds: false, isOnItsPage: false });
        expect(result.current).toBe(false);
    });

    test('shown only by its own page (a fresh load there at 0), it stays once the page is left', () => {
        const { result, rerender } = setup(false, true);

        expect(result.current).toBe(true);
        rerender({ hasFeeds: false, isOnItsPage: false });
        expect(result.current).toBe(true);
    });
});
