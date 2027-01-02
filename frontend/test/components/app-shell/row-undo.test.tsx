// RowUndo: a dropped feed's Undo on the row it landed on: a real button beside the row's link, Ctrl/⌘+Z, and the window's end.

import '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { UNDO_WINDOW_MS } from '../../../src/components/feedback/toast-queue';
import { NavRow } from '../../../src/components/app-shell/nav-row';
import { RowUndo } from '../../../src/components/app-shell/row-undo';
import { readerCategoryHref } from '../../../src/lib/routes';

withDom();

afterEach(cleanup);

function show(calls: string[], since = Date.now()) {
    return render(
        <NavRow
            href={readerCategoryHref('design')}
            label="Design"
            lead={null}
            color="red"
            isCurrent={false}
            count={3}
            undo={<RowUndo label="filing under Design" since={since} onUndo={() => void calls.push('undo')} onEnd={() => void calls.push('end')} />}
        />,
    );
}

describe('RowUndo', () => {
    test('is a real button beside the row link, never inside it, named for what it undoes', () => {
        show([]);

        const button = screen.getByRole('button', { name: 'Undo filing under Design' });

        expect(button.closest('a') === null).toBe(true);
        expect(button.getAttribute('aria-keyshortcuts')).toBe('Control+Z Meta+Z');
    });

    // The menu was closed before the window's end, which then never came; its timer would start over as the row is drawn again.
    test('drawn again after the window it ends at once; within it, it is still offered', () => {
        const calls: string[] = [];

        show(calls, Date.now() - UNDO_WINDOW_MS + 1_000);
        expect(calls).toEqual([]);
        cleanup();
        show(calls, Date.now() - UNDO_WINDOW_MS);
        expect(calls).toEqual(['end']);
    });

    test('Undo, Ctrl+Z and the end of the window each reach the row', () => {
        const calls: string[] = [];
        const { container } = show(calls);

        act(() => screen.getByRole('button', { name: 'Undo filing under Design' }).click());
        act(() => void fireEvent.keyDown(window, { key: 'z', ctrlKey: true }));
        act(() => void fireEvent.animationEnd(container.querySelector('.toast-timer') ?? document.body));

        expect(calls).toEqual(['undo', 'undo', 'end']);
    });
});
