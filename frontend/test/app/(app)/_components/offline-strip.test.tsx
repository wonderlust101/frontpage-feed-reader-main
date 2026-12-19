// OfflineStrip: says the reader is offline and that what's loaded still works; Try again asks to read again, shows
// Trying… for a beat, and if the browser is still offline then, says so in the explanation's place.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, jest, test } from 'bun:test';
import { OfflineStrip, TRY_BEAT_MS } from '../../../../src/app/(app)/_components/offline-strip';
import { found } from '../../../helpers/reader';

withDom();

afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(navigator, 'onLine');
});

const STILL_OFFLINE = "You're offline. Reconnect, then try again.";

function liveLine(container: HTMLElement) {
    return found(container.querySelector('[aria-live="polite"]') ?? undefined);
}

describe('OfflineStrip', () => {
    // The strip itself isn't a live region: one that arrives already filled is often not read; the list page announces.
    test('says the exact copy, and Try again calls onTryAgain', () => {
        let tries = 0;

        const { container } = render(<OfflineStrip onTryAgain={() => tries++} />);

        const strip = found(container.firstElementChild ?? undefined);

        expect(screen.queryByRole('status')).toBeNull();

        expect(strip.textContent).toContain("You're offline.");
        expect(strip.textContent).toContain("What's loaded still works; we'll catch up when you're back.");

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        expect(tries).toBe(1);
    });

    // Two whole sentences share one cell, so the answer takes the explanation's place and the strip never grows.
    test('the answer line shares a cell with the explanation, empty and visible before anything is tried', () => {
        const { container } = render(<OfflineStrip onTryAgain={() => {}} />);

        const line = liveLine(container);
        const cell = found(line.parentElement ?? undefined);
        const layers = [...cell.children];

        expect(cell.classList.contains('grid')).toBe(true);
        expect(layers).toHaveLength(2);
        expect(layers.every((layer) => layer.classList.contains('col-start-1') && layer.classList.contains('row-start-1'))).toBe(true);
        expect(layers.at(-1)).toBe(line);
        expect(line.textContent).toBe('');
        expect(line.classList.contains('invisible')).toBe(false);
        expect(layers[0]?.classList.contains('invisible')).toBe(false);
        expect(container.querySelector('[class*="min-h-["]')).toBeNull();
    });

    test('Try again shows Trying… busy, never disabled, then still offline after the beat says so', () => {
        jest.useFakeTimers();
        Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });

        const { container } = render(<OfflineStrip onTryAgain={() => {}} />);

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        const busy = screen.getByRole('button', { name: 'Trying…' });

        expect(busy.getAttribute('aria-busy')).toBe('true');
        expect(busy.hasAttribute('disabled')).toBe(false);
        expect(liveLine(container).textContent).toBe('');
        expect(liveLine(container).parentElement?.firstElementChild?.classList.contains('invisible')).toBe(false);

        act(() => void jest.advanceTimersByTime(TRY_BEAT_MS));

        const line = liveLine(container);

        expect(line.textContent).toBe(STILL_OFFLINE);
        expect(line.classList.contains('invisible')).toBe(false);
        expect(line.parentElement?.firstElementChild?.classList.contains('invisible')).toBe(true);
        expect(screen.getByRole('button', { name: 'Try again' }).hasAttribute('aria-busy')).toBe(false);
    });

    test('a click while trying asks once', () => {
        let tries = 0;

        render(<OfflineStrip onTryAgain={() => tries++} />);
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        fireEvent.click(screen.getByRole('button', { name: 'Trying…' }));

        expect(tries).toBe(1);
    });
});
