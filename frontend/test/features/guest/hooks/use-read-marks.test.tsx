// The guest's read marks in localStorage: a first visit's start is saved, a save reaches every user of the hook, another
// tab's change comes through, and blocked storage still holds marks for the visit.

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readMarks, saveReadMarks, useReadMarks } from '../../../../src/features/guest/hooks/use-read-marks';
import { READ_MARKS_KEY, type ReadMarks } from '../../../../src/features/guest/read-marks';
import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

withDom();

const SAVED: ReadMarks = { version: 1, start: '2026-12-18T08:00:00.000Z', cutoffs: {}, marks: {} };

beforeEach(() => localStorage.clear());

afterEach(() => {
    restoreGlobals();
    // A working write tells the hook storage is writable again, as a later test needs.
    saveReadMarks(SAVED);
    localStorage.clear();
});

describe('readMarks', () => {
    test('saves a first visit’s state, so a reload keeps its start', () => {
        const first = readMarks();

        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? 'null')).toEqual(first);
        expect(readMarks()).toBe(first);
    });

    test('replaces a broken value with a fresh state', () => {
        localStorage.setItem(READ_MARKS_KEY, '{broken');

        const state = readMarks();

        expect(state.version).toBe(1);
        expect(localStorage.getItem(READ_MARKS_KEY)).toBe(JSON.stringify(state));
    });
});

describe('useReadMarks', () => {
    test('shows a save at once', () => {
        localStorage.setItem(READ_MARKS_KEY, JSON.stringify(SAVED));

        const { result } = renderHook(() => useReadMarks());

        expect(result.current).toEqual(SAVED);

        const next = { ...SAVED, start: '2026-12-18T09:00:00.000Z' };

        act(() => saveReadMarks(next));

        expect(result.current).toEqual(next);
        expect(JSON.parse(localStorage.getItem(READ_MARKS_KEY) ?? 'null')).toEqual(next);
    });

    test('follows another tab’s change', () => {
        localStorage.setItem(READ_MARKS_KEY, JSON.stringify(SAVED));

        const { result } = renderHook(() => useReadMarks());
        // Now, since cutoffs over 30 days old are dropped.
        const other = { ...SAVED, cutoffs: { 'c/world-news': new Date().toISOString() } };

        act(() => {
            localStorage.setItem(READ_MARKS_KEY, JSON.stringify(other));
            window.dispatchEvent(new StorageEvent('storage', { key: READ_MARKS_KEY }));
        });

        expect(result.current).toEqual(other);
    });

    test('keeps marks in memory for the visit when storage is blocked', () => {
        setGlobal('localStorage', {
            getItem: () => {
                throw new Error('blocked');
            },
            setItem: () => {
                throw new Error('blocked');
            },
        });

        const { result } = renderHook(() => useReadMarks());
        const next = { ...SAVED, start: '2026-12-18T11:00:00.000Z' };

        act(() => saveReadMarks(next));

        expect(result.current).toEqual(next);
    });

    test('keeps marks in memory, with one snapshot, when storage reads but can’t write', () => {
        const stored = JSON.stringify(SAVED);

        setGlobal('localStorage', {
            getItem: () => stored,
            setItem: () => {
                throw new Error('quota');
            },
        });

        const { result } = renderHook(() => useReadMarks());
        const next = { ...SAVED, start: '2026-12-18T11:00:00.000Z' };

        act(() => saveReadMarks(next));

        expect(result.current).toEqual(next);
        expect(readMarks()).toBe(readMarks());
        expect(readMarks()).toEqual(next);
    });

    test('gives one snapshot on a first visit when storage reads but can’t write', () => {
        setGlobal('localStorage', {
            getItem: () => null,
            setItem: () => {
                throw new Error('quota');
            },
        });

        const { result } = renderHook(() => useReadMarks());

        expect(result.current).toBe(readMarks());
        expect(readMarks()).toBe(readMarks());
    });
});
