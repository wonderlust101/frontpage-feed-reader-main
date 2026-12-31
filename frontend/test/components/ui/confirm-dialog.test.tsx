// ConfirmDialog: the confirm comes first, so it is on top when the buttons stack on phones, in the tone it was given.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { Activity } from 'react';
import { ConfirmDialog } from '../../../src/components/ui/confirm-dialog';

function renderDialog(tone?: 'destructive' | 'primary') {
    render(
        <ConfirmDialog open={false} title="Delete Design?" confirmLabel="Delete Category" tone={tone} onConfirm={() => {}} onCancel={() => {}}>
            Its feeds move to Uncategorized.
        </ConfirmDialog>,
    );

    return screen.getAllByRole('button', { hidden: true });
}

describe('ConfirmDialog', () => {
    test('the confirm comes before Cancel in the code', () => {
        expect(renderDialog().map((button) => button.textContent)).toEqual(['Delete Category', 'Cancel']);
    });

    test('a destructive confirm fills red and a primary one Lemon', () => {
        expect(renderDialog()[0]?.className).toContain('bg-destructive');
        cleanup();
        expect(renderDialog('primary')[0]?.className).toContain('bg-field-lemon');
    });

    // It fades for a moment, and can still be pressed.
    test('a press on the confirm as the box fades away confirms nothing', () => {
        const onConfirm = mock();
        const box = (open: boolean) => <ConfirmDialog open={open} title="Mark All as Read?" confirmLabel="Mark as Read" onConfirm={onConfirm} onCancel={() => {}}>Everything.</ConfirmDialog>;
        const { rerender } = render(box(true));
        const confirm = screen.getByRole('button', { name: 'Mark as Read' });

        fireEvent.click(confirm);
        rerender(box(false));
        fireEvent.click(confirm);

        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    // The browser picks the first button of a dialog, the confirm, unless it is told otherwise.
    test('opens on Cancel, so a second Enter confirms nothing, and closes again', () => {
        const box = (open: boolean) => (
            <ConfirmDialog open={open} title="Mark All as Read?" confirmLabel="Mark as Read" onConfirm={() => {}} onCancel={() => {}}>Everything.</ConfirmDialog>
        );
        const { container, rerender } = render(box(false));

        // A browser gives nothing in a closed dialog the focus; happy-dom does.
        (document.activeElement as HTMLElement).blur();
        rerender(box(true));
        expect(document.activeElement?.textContent).toBe('Cancel');

        rerender(box(false));
        expect(container.querySelector('dialog')?.open).toBe(false);
    });

    // Next hides the page they leave: the box would stay over the next one, and block it.
    // A feed without a title is named by its address: one word, wider than a phone's dialog.
    test('a long word in the title or the text breaks', () => {
        renderDialog();

        for (const text of ['Delete Design?', 'Its feeds move to Uncategorized.'])
            expect(screen.getByText(text).className).toContain('wrap-anywhere');
    });

    // The focus opens past the text, on Cancel: what will happen is the box's description.
    test('its text is read out with its title', () => {
        renderDialog();

        const box = screen.getByRole('dialog', { hidden: true });

        expect(document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Its feeds move to Uncategorized.');
    });

    test('closes, and counts as cancelled, when the reader leaves the page', () => {
        const onCancel = mock();
        const page = (mode: 'visible' | 'hidden') => (
            <Activity mode={mode}>
                <ConfirmDialog open title="Mark All as Read?" confirmLabel="Mark as Read" onConfirm={() => {}} onCancel={onCancel}>Everything.</ConfirmDialog>
            </Activity>
        );
        const { container, rerender } = render(page('visible'));
        const dialog = container.querySelector('dialog')!;

        expect(dialog.open).toBe(true);
        rerender(page('hidden'));
        expect(dialog.open).toBe(false);
        // A browser says so a moment later; happy-dom at once, while React is at work and hears nothing.
        fireEvent(dialog, new Event('close'));
        expect(onCancel).toHaveBeenCalledTimes(1);
    });
});
