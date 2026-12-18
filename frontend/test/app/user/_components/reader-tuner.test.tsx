// ReaderTuner: the reader's non-modal Text popover. Focus goes in on open and back to Aa on close (Escape or Done), and
// while open <html> says how it is placed, for the page's room under a sheet (FR-19).

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { useId, useRef, useState } from 'react';
import { ReaderTuner } from '../../../../src/app/user/_components/reader-tuner';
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
    test('opening focuses the open setting\'s checked choice and tells the page', () => {
        open();

        expect(tuner().matches(':popover-open')).toBe(true);
        expect(document.activeElement === screen.getByRole('radio', { name: /^100%/ })).toBe(true);
        expect(opens).toEqual([true]);
    });

    test('Escape closes and focus returns to Aa', () => {
        open();
        fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

        expect(tuner().matches(':popover-open')).toBe(false);
        expect(document.activeElement === aa()).toBe(true);
        expect(opens).toEqual([true, false]);
    });

    test('Done closes and focus returns to Aa', () => {
        open();
        act(() => screen.getByRole('button', { name: 'Done' }).click());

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

        act(() => screen.getByRole('button', { name: 'Done' }).click());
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
        expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    });

    test('no reset in the tuner', () => {
        open();

        expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
        expect(tuner().textContent).not.toContain('Reset');
    });

    // Non-modal: no scrim and the article stays reachable; a manual popover never closes on a click outside.
    test('stays open when focus or a click goes elsewhere', () => {
        render(
            <>
                <Tuner />
                <a href="#elsewhere">Elsewhere</a>
            </>,
        );
        act(() => aa().click());
        act(() => screen.getByRole('link', { name: 'Elsewhere' }).focus());

        expect(tuner().getAttribute('aria-modal')).toBeNull();
        expect(tuner().matches(':popover-open')).toBe(true);
    });
});
