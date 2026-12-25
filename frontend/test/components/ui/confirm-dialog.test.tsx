// ConfirmDialog: the confirm comes first, so it is on top when the buttons stack on phones, in the tone it was given.

import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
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
});
