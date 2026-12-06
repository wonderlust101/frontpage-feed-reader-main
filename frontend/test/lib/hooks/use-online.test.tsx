// useOnline: true on the server, then the browser's own answer, which flips on its offline and online events.

import { withDom } from '../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { useOnline } from '../../../src/lib/hooks/use-online';

withDom();

let online = true;

afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine');
});

function goOnline(value: boolean) {
    online = value;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}

function Show() {
    return <p>{String(useOnline())}</p>;
}

describe('useOnline', () => {
    test('is true on the server', () => {
        expect(renderToString(<Show />)).toContain('true');
    });

    test('flips on offline, and back on online', () => {
        const { result } = renderHook(() => useOnline());

        expect(result.current).toBe(true);

        act(() => goOnline(false));
        expect(result.current).toBe(false);

        act(() => goOnline(true));
        expect(result.current).toBe(true);
    });
});
