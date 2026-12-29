// A saved preference's store: it reads storage once, hears other tabs, and keeps working when storage refuses.

import { withDom } from '../../helpers/dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { createHtmlPreference, useStorageBlocked } from '../../../src/lib/preferences/html-preference';
import { restoreGlobals, setGlobal } from '../../helpers/globals';

const PREFERENCE = { key: 'test-pace', attribute: 'testPace', values: ['slow', 'fast'] } as const;

withDom();

// A storage whose calls are counted; `refuse` makes reads or writes throw, as a private window or full disk does.
function fakeStorage(stored: Record<string, string>, refuse: { reads?: boolean; writes?: boolean } = {}) {
    const calls = { getItem: 0 };
    const storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
        getItem: (key) => {
            calls.getItem += 1;

            if (refuse.reads)
                throw new DOMException('blocked', 'SecurityError');

            return stored[key] ?? null;
        },
        setItem: (key, value) => {
            if (refuse.writes)
                throw new DOMException('full', 'QuotaExceededError');

            stored[key] = value;
        },
        removeItem: (key) => {
            if (refuse.writes)
                throw new DOMException('full', 'QuotaExceededError');

            Reflect.deleteProperty(stored, key);
        },
    };

    setGlobal('localStorage', storage);

    return calls;
}

function fireStorage(key: string | null) {
    act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key }));
    });
}

// A saved write clears the shared blocked flag, so a test that blocked storage leaves nothing behind.
afterEach(() => {
    fakeStorage({});

    const { result, unmount } = renderHook(createHtmlPreference(PREFERENCE));

    act(() => result.current[1]('auto'));
    unmount();
    restoreGlobals();
    delete document.documentElement.dataset.testPace;
});

describe('createHtmlPreference', () => {
    test('reads an allowed stored value', () => {
        fakeStorage({ 'test-pace': 'fast' });

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        expect(result.current[0]).toBe('fast');
        expect(document.documentElement.dataset.testPace).toBe('fast');
    });

    test('reads a tampered value as auto', () => {
        fakeStorage({ 'test-pace': '"><script>' });

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        expect(result.current[0]).toBe('auto');
        expect(document.documentElement.dataset.testPace).toBeUndefined();
    });

    test('a choice is saved and copied onto <html>', () => {
        const stored: Record<string, string> = {};

        fakeStorage(stored);

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        act(() => result.current[1]('slow'));

        expect(result.current[0]).toBe('slow');
        expect(stored).toEqual({ 'test-pace': 'slow' });
        expect(document.documentElement.dataset.testPace).toBe('slow');

        act(() => result.current[1]('auto'));

        expect(stored).toEqual({});
        expect(document.documentElement.dataset.testPace).toBeUndefined();
    });

    test('a storage event from another tab re-renders with the new value', () => {
        const stored: Record<string, string> = {};

        fakeStorage(stored);

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        stored['test-pace'] = 'fast';
        fireStorage('test-pace');

        expect(result.current[0]).toBe('fast');
        expect(document.documentElement.dataset.testPace).toBe('fast');
    });

    test("another setting's storage event leaves this one alone", () => {
        const stored: Record<string, string> = {};
        const calls = fakeStorage(stored);

        renderHook(createHtmlPreference(PREFERENCE));
        stored['test-pace'] = 'fast';
        fireStorage('frontpage-theme');

        expect(calls.getItem).toBe(1);
    });

    test('localStorage.clear in another tab resets to auto', () => {
        const stored: Record<string, string> = { 'test-pace': 'fast' };

        fakeStorage(stored);

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        Reflect.deleteProperty(stored, 'test-pace');
        fireStorage(null);

        expect(result.current[0]).toBe('auto');
    });

    test('the storage listener goes away with the last subscriber', () => {
        const stored: Record<string, string> = {};
        const calls = fakeStorage(stored);
        const usePace = createHtmlPreference(PREFERENCE);
        const first = renderHook(usePace);
        const second = renderHook(usePace);

        first.unmount();
        stored['test-pace'] = 'fast';
        fireStorage('test-pace');

        expect(second.result.current[0]).toBe('fast');

        second.unmount();
        fireStorage('test-pace');
        renderHook(usePace);

        // Read for the first and, since a change could have gone unheard, for the one after the last left.
        expect(calls.getItem).toBe(3);
    });

    test("another tab's change shows even where nothing used the setting when it came", () => {
        const stored: Record<string, string> = { 'test-pace': 'slow' };

        fakeStorage(stored);

        const usePace = createHtmlPreference(PREFERENCE);

        renderHook(usePace).unmount();
        stored['test-pace'] = 'fast';
        fireStorage('test-pace');

        expect(renderHook(usePace).result.current[0]).toBe('fast');
        expect(document.documentElement.dataset.testPace).toBe('fast');
    });

    test('a choice that could not be saved outlives the page that made it', () => {
        fakeStorage({ 'test-pace': 'slow' }, { writes: true });

        const usePace = createHtmlPreference(PREFERENCE);
        const { result, unmount } = renderHook(usePace);

        act(() => result.current[1]('fast'));
        unmount();

        expect(renderHook(usePace).result.current[0]).toBe('fast');
    });

    test('getItem runs once across many renders', () => {
        const calls = fakeStorage({ 'test-pace': 'fast' });
        const usePace = createHtmlPreference(PREFERENCE);
        const { rerender } = renderHook(usePace);

        renderHook(usePace);
        rerender();
        rerender();

        expect(calls.getItem).toBe(1);
    });

    test('a blocked storage keeps the choice in memory and reports blocked', async () => {
        fakeStorage({}, { reads: true, writes: true });

        const usePace = createHtmlPreference(PREFERENCE);
        const { result } = renderHook(() => ({ pace: usePace(), isBlocked: useStorageBlocked() }));

        await waitFor(() => expect(result.current.isBlocked).toBe(true));
        expect(result.current.pace[0]).toBe('auto');

        act(() => result.current.pace[1]('fast'));

        expect(result.current.pace[0]).toBe('fast');
        expect(document.documentElement.dataset.testPace).toBe('fast');
    });

    test('a failed write (quota) still applies the new choice', async () => {
        const stored: Record<string, string> = { 'test-pace': 'slow' };
        const refuse = { writes: true };

        fakeStorage(stored, refuse);

        const usePace = createHtmlPreference(PREFERENCE);
        const { result } = renderHook(() => ({ pace: usePace(), isBlocked: useStorageBlocked() }));

        act(() => result.current.pace[1]('fast'));

        expect(result.current.pace[0]).toBe('fast');
        expect(stored).toEqual({ 'test-pace': 'slow' });
        await waitFor(() => expect(result.current.isBlocked).toBe(true));

        refuse.writes = false;
        act(() => result.current.pace[1]('auto'));

        await waitFor(() => expect(result.current.isBlocked).toBe(false));
        expect(stored).toEqual({});
    });

    test("while a write has failed, another tab's change to it still applies", () => {
        const stored: Record<string, string> = {};

        fakeStorage(stored, { writes: true });

        const { result } = renderHook(createHtmlPreference(PREFERENCE));

        act(() => result.current[1]('fast'));
        stored['test-pace'] = 'slow';
        fireStorage('test-pace');

        expect(result.current[0]).toBe('slow');
        expect(document.documentElement.dataset.testPace).toBe('slow');
    });
});
