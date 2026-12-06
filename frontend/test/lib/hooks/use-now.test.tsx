// useNow: null on the server and while hydrating, then a stored date that moves every minute and when the tab returns.

import { withDom } from '../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, jest, setSystemTime, test } from 'bun:test';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { useNow } from '../../../src/lib/hooks/use-now';

withDom();

afterEach(() => {
    jest.useRealTimers();
    setSystemTime();
});

function Show() {
    return <p>{String(useNow()?.toISOString() ?? null)}</p>;
}

describe('useNow', () => {
    test('is null on the server and while hydrating, then a date', async () => {
        jest.useFakeTimers();
        setSystemTime(new Date('2026-12-04T17:00:00Z'));

        const html = renderToString(<Show />);

        expect(html).toContain('null');

        const container = document.createElement('div');

        container.innerHTML = html;
        document.body.append(container);

        let root: ReturnType<typeof hydrateRoot> | undefined;

        await act(async () => {
            root = hydrateRoot(container, <Show />);
        });

        expect(container.textContent).toBe('2026-12-04T17:00:00.000Z');
        act(() => root?.unmount());
        container.remove();
    });

    test('returns the same date between ticks, then a new one each minute', () => {
        jest.useFakeTimers();
        setSystemTime(new Date('2026-12-04T17:00:00Z'));

        const { result, rerender } = renderHook(() => useNow());
        const first = result.current;

        rerender();
        expect(result.current).toBe(first);

        act(() => {
            jest.advanceTimersByTime(60_000);
        });
        expect(result.current).not.toBe(first);
        expect(result.current?.toISOString()).toBe('2026-12-04T17:01:00.000Z');
    });

    test('a tab shown again reads the clock at once, and a hidden one does not tick', () => {
        jest.useFakeTimers();
        setSystemTime(new Date('2026-12-04T17:00:00Z'));

        const { result } = renderHook(() => useNow());
        const first = result.current;
        let state: DocumentVisibilityState = 'visible';

        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });

        state = 'hidden';
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
            setSystemTime(new Date('2026-12-04T20:00:00Z'));
            jest.advanceTimersByTime(180_000);
        });
        expect(result.current).toBe(first);

        state = 'visible';
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(result.current?.toISOString()).toBe('2026-12-04T20:03:00.000Z');
        Reflect.deleteProperty(document, 'visibilityState');
    });

    test('the last subscriber to leave stops the interval', () => {
        jest.useFakeTimers();

        const { unmount } = renderHook(() => useNow());

        expect(jest.getTimerCount()).toBe(1);
        unmount();
        expect(jest.getTimerCount()).toBe(0);
    });
});
