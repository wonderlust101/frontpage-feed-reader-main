// useReadingDirection: top, down or up from the page's scroll, mirrored onto <html> as data-reading (D6).

import { withDom } from '../../../helpers/dom';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { Activity } from 'react';
import { useReadingDirection } from '../../../../src/app/user/_hooks/use-reading-direction';

withDom();

function scrollTo(y: number) {
    act(() => {
        Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
        window.dispatchEvent(new Event('scroll'));
    });
}

afterEach(() => scrollTo(0));

function Probe() {
    useReadingDirection();

    return null;
}

describe('useReadingDirection', () => {
    test('down after scrolling down past the title, up after 24px back up, top at the top', () => {
        const { result } = renderHook(() => useReadingDirection());

        expect(result.current).toBe('top');
        expect(document.documentElement.dataset.reading).toBeUndefined();

        scrollTo(400);
        expect(result.current).toBe('down');
        expect(document.documentElement.dataset.reading).toBe('down');

        // A jitter up doesn't flash the bar.
        scrollTo(380);
        expect(result.current).toBe('down');

        scrollTo(376);
        expect(result.current).toBe('up');
        expect(document.documentElement.dataset.reading).toBe('up');

        scrollTo(390);
        expect(result.current).toBe('down');

        scrollTo(0);
        expect(result.current).toBe('top');
        expect(document.documentElement.dataset.reading).toBeUndefined();
    });

    test('a reader hidden in an Activity and shown again reads where the page is, not where it was', () => {
        const { rerender } = render(
            <Activity mode="visible">
                <Probe />
            </Activity>,
        );

        scrollTo(400);
        expect(document.documentElement.dataset.reading).toBe('down');

        rerender(
            <Activity mode="hidden">
                <Probe />
            </Activity>,
        );
        expect(document.documentElement.dataset.reading).toBeUndefined();

        // Back at the top meanwhile (another page scrolled the window), with no scroll event for this reader.
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
        rerender(
            <Activity mode="visible">
                <Probe />
            </Activity>,
        );
        expect(document.documentElement.dataset.reading).toBeUndefined();
    });

    test('removes the data attribute on unmount', () => {
        const { unmount } = renderHook(() => useReadingDirection());

        scrollTo(400);
        expect(document.documentElement.dataset.reading).toBe('down');

        unmount();
        expect(document.documentElement.dataset.reading).toBeUndefined();
    });
});
