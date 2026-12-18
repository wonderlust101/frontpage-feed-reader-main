// ReaderTuner: the reader's non-modal Text popup. Focus goes in on open and back to Aa on close (Escape, its close
// button, or a press outside), and while open <html> says how it is placed, for the page's room under a sheet (FR-19).

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { Activity, useId, useRef, useState } from 'react';
import { ReaderTuner } from '../../../../src/app/user/_components/reader-tuner';
import { useReadingSettings } from '../../../../src/features/preferences/hooks/use-reading-settings';
import { resetReadingSettings } from '../../../helpers/reading-settings';

withDom();

let opens: boolean[] = [];

// Aa and the tuner as reader-text-controls.tsx draws them.
function Tuner({ withLink = true }: { withLink?: boolean }) {
    const id = useId();
    const aaRef = useRef<HTMLButtonElement>(null);
    const [isOpen, setIsOpen] = useState(false);

    return (
        <span data-reader-controls>
            <button ref={aaRef} type="button" popoverTarget={id} aria-expanded={isOpen}>
                Aa
            </button>
            <ReaderTuner
                id={id}
                aaRef={aaRef}
                onOpenChange={(open) => {
                    opens.push(open);
                    setIsOpen(open);
                }}
            >
                {withLink && <a href="/user/settings/reading">All reading settings ›</a>}
            </ReaderTuner>
        </span>
    );
}

function aa() {
    return screen.getByRole('button', { name: 'Aa' });
}

function tuner() {
    return screen.getByRole('dialog', { name: 'Text settings', hidden: true });
}

function open() {
    render(<Tuner />);
    act(() => aa().click());
}

afterEach(() => {
    opens = [];
    resetReadingSettings();
});

describe('ReaderTuner', () => {
    test('opening shows all four settings at once, focuses the first control and tells the page', () => {
        open();

        expect(tuner().matches(':popover-open')).toBe(true);
        expect(screen.getByRole('group', { name: 'Text size' })).toBeDefined();
        expect(screen.getByRole('combobox', { name: 'Typeface' })).toBeDefined();
        expect(screen.getByRole('radiogroup', { name: 'Line spacing' })).toBeDefined();
        expect(screen.getByRole('radiogroup', { name: 'Line length' })).toBeDefined();
        expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
        expect(document.activeElement === screen.getByRole('button', { name: 'Smaller text' })).toBe(true);
        expect(opens).toEqual([true]);
    });

    test('Escape closes and focus returns to Aa', () => {
        open();
        fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

        expect(tuner().matches(':popover-open')).toBe(false);
        expect(document.activeElement === aa()).toBe(true);
        expect(opens).toEqual([true, false]);
    });

    test('its close button closes and focus returns to Aa', () => {
        open();
        act(() => screen.getByRole('button', { name: 'Close text settings' }).click());

        expect(tuner().matches(':popover-open')).toBe(false);
        expect(document.activeElement === aa()).toBe(true);
    });

    // The page makes room under a sheet (and the header lets go at 200%) from this attribute; nothing outlives the tuner.
    test('marks <html> with its placement while open, and clears it on close and on unmount', () => {
        const { unmount } = render(<Tuner />);

        act(() => aa().click());
        // No reading column to measure beside: the sheet.
        expect(document.documentElement.dataset.tuner).toBe('sheet');
        expect(tuner().dataset.placement).toBe('sheet');

        act(() => screen.getByRole('button', { name: 'Close text settings' }).click());
        expect(document.documentElement.dataset.tuner).toBeUndefined();

        act(() => aa().click());
        unmount();
        expect(document.documentElement.dataset.tuner).toBeUndefined();
    });

    test("measures the sheet's height for the article's bottom padding, and removes it on unmount", () => {
        const { unmount } = render(<Tuner />);

        expect(document.documentElement.style.getPropertyValue('--tuner-sheet-h')).not.toBe('');
        unmount();
        expect(document.documentElement.style.getPropertyValue('--tuner-sheet-h')).toBe('');
    });

    test('no All reading settings link when the caller passes none', () => {
        render(<Tuner withLink={false} />);
        act(() => aa().click());

        expect(screen.queryByRole('link')).toBeNull();
        expect(tuner().querySelector('.reader-tuner-foot')).toBeNull();
    });

    test('no reset in the tuner', () => {
        open();

        expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
        expect(tuner().textContent).not.toContain('Reset');
    });

    // Non-modal: no scrim and the article stays reachable; focus may leave it, but a press outside closes it.
    test('stays open when focus goes elsewhere, and closes on a press outside, keeping that focus', () => {
        render(
            <>
                <Tuner />
                <a href="#elsewhere">Elsewhere</a>
            </>,
        );
        act(() => aa().click());

        const elsewhere = screen.getByRole('link', { name: 'Elsewhere' });

        act(() => elsewhere.focus());
        expect(tuner().getAttribute('aria-modal')).toBeNull();
        expect(tuner().matches(':popover-open')).toBe(true);

        fireEvent.pointerDown(elsewhere);
        expect(tuner().matches(':popover-open')).toBe(false);
        expect(document.activeElement === elsewhere).toBe(true);
    });

    test('Escape inside another open popover (⋯\'s menu) closes only that', () => {
        render(
            <>
                <Tuner />
                <div id="menu" popover="auto">
                    <button type="button">Mark as read</button>
                </div>
            </>,
        );
        act(() => aa().click());

        const menu = document.getElementById('menu')!;

        act(() => menu.showPopover());
        fireEvent.keyDown(screen.getByRole('button', { name: 'Mark as read' }), { key: 'Escape' });

        expect(tuner().matches(':popover-open')).toBe(true);
    });

    test('Escape closes it from anywhere on the page, leaving focus that was outside it', () => {
        render(
            <>
                <Tuner />
                <a href="#elsewhere">Elsewhere</a>
            </>,
        );
        act(() => aa().click());
        act(() => screen.getByRole('link', { name: 'Elsewhere' }).focus());
        fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

        expect(tuner().matches(':popover-open')).toBe(false);
        // Focus was outside the tuner, so it stays where the reader put it.
        expect(document.activeElement === screen.getByRole('link', { name: 'Elsewhere' })).toBe(true);
    });

    // Across lg its bar stops showing (display: none), so it would stay open where nothing can reach it.
    test('a resize that hides its bar closes it and tells the page', () => {
        open();

        const hidden = Object.assign(tuner(), { checkVisibility: () => false });

        act(() => window.dispatchEvent(new Event('resize')));
        expect(hidden.matches(':popover-open')).toBe(false);
        expect(opens).toEqual([true, false]);
        expect(document.documentElement.dataset.tuner).toBeUndefined();
    });

    // Next keeps a page it leaves, hidden (an Activity), and runs its effects' cleanups; shown again, it is placed again.
    test('a page shown again after Next kept it hidden marks <html> again', () => {
        const { rerender } = render(
            <Activity mode="visible">
                <Tuner />
            </Activity>,
        );

        act(() => aa().click());
        rerender(
            <Activity mode="hidden">
                <Tuner />
            </Activity>,
        );
        expect(document.documentElement.dataset.tuner).toBeUndefined();

        rerender(
            <Activity mode="visible">
                <Tuner />
            </Activity>,
        );
        expect(document.documentElement.dataset.tuner).toBe('sheet');
    });

    // The Back row moves its controls across sm, which unmounts an open tuner without a toggle event.
    test('unmounting while open tells the page it closed', () => {
        const { unmount } = render(<Tuner />);

        act(() => aa().click());
        unmount();
        expect(opens).toEqual([true, false]);
    });

    test('200% moves an open panel to the sheet', () => {
        render(
            <>
                <article data-reading-column />
                <Tuner />
            </>,
        );

        const column = document.querySelector<HTMLElement>('[data-reading-column]')!;
        const controls = document.querySelector<HTMLElement>('[data-reader-controls]')!;

        Object.assign(column, { getBoundingClientRect: () => ({ right: 600, top: 0, bottom: 0 }) });
        Object.assign(controls, { getBoundingClientRect: () => ({ right: 1400, top: 64, bottom: 116 }) });
        act(() => aa().click());
        expect(document.documentElement.dataset.tuner).toBe('panel');

        const { result, unmount } = renderHook(useReadingSettings);

        act(() => result.current.set('size', '200'));
        unmount();
        expect(document.documentElement.dataset.tuner).toBe('sheet');
    });
});
