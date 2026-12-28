// ShellToastHost: whose toasts move into the dialog that is open, for a dialog beside the shell as well as inside it.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { Toast } from '../../../src/components/feedback/toast';
import { ShellToast, ShellToastHost, useToastDrawer } from '../../../src/components/app-shell/shell-toast';

withDom();

// A dialog, opened and closed by its buttons.
function Beside() {
    const setToastDialog = useToastDrawer();

    return (
        <dialog open aria-label="Beside">
            <button type="button" onClick={(event) => setToastDialog?.(event.currentTarget.closest('dialog'))}>Take In</button>
            <button type="button" onClick={() => setToastDialog?.(null)}>Let Go</button>
        </dialog>
    );
}

function Shell({ children }: { children?: ReactNode }) {
    return (
        <ShellToastHost>
            {children}
            <ShellToast toast={<Toast tone="error" lead="Couldn’t Follow" onDismiss={() => {}} />} />
        </ShellToastHost>
    );
}

describe('ShellToastHost', () => {
    test('with one around both, the shell’s toast moves into a dialog beside it and back', () => {
        render(
            <ShellToastHost>
                <Shell />
                <Beside />
            </ShellToastHost>,
        );

        const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Beside' });

        expect(within(dialog).queryByRole('alert')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Take In' }));
        expect(within(dialog).getByRole('alert').textContent).toContain('Couldn’t Follow');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Let Go' }));
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(screen.getByRole('alert')).toBeTruthy();
    });

    test('on its own, the shell has its own', () => {
        render(
            <Shell>
                <Beside />
            </Shell>,
        );

        const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Beside' });

        fireEvent.click(screen.getByRole('button', { name: 'Take In' }));
        expect(within(dialog).getByRole('alert')).toBeTruthy();
    });
});
