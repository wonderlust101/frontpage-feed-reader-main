// BottomSheet: Next hides a page the reader leaves, and a sheet left open would block the next one.

import { withDom } from '../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { expect, mock, test } from 'bun:test';
import { Activity } from 'react';
import { BottomSheet } from '../../../src/components/ui/bottom-sheet';

withDom();

test('closes when the reader leaves the page it is on', () => {
    const onClose = mock();
    const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><BottomSheet open title="View and Sort" onClose={onClose}>Feeds</BottomSheet></Activity>;
    const { container, rerender } = render(page('visible'));
    const sheet = container.querySelector('dialog')!;

    expect(sheet.open).toBe(true);
    rerender(page('hidden'));
    expect(sheet.open).toBe(false);
    // A browser says so a moment later; happy-dom at once, while React is at work and hears nothing.
    fireEvent(sheet, new Event('close'));
    expect(onClose).toHaveBeenCalledTimes(1);
});

test('text selected in it and let go of outside leaves it open; a tap outside closes it', () => {
    const onClose = mock();
    const { container } = render(<BottomSheet open title="View and Sort" onClose={onClose}><p>Feeds</p></BottomSheet>);
    const sheet = container.querySelector('dialog')!;

    fireEvent.pointerDown(sheet.querySelector('p')!);
    fireEvent.click(sheet);
    expect(onClose).toHaveBeenCalledTimes(0);

    fireEvent.pointerDown(sheet);
    fireEvent.click(sheet);
    expect(onClose).toHaveBeenCalledTimes(1);
});
