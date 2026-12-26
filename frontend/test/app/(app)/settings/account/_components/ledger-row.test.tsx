// The Account page's row shapes: each is a region named by its label, so a screen reader can move from fact to fact.

import { withDom } from '../../../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { LedgerFormRow, LedgerRow } from '../../../../../../src/app/(app)/settings/account/_components/ledger-row';

withDom();

test('a row is named by its label and holds its value and action', () => {
    render(<LedgerRow label="Name" hint="Shown to you alone." action={<button>Edit Name</button>}>Ada</LedgerRow>);

    const row = screen.getByRole('region', { name: 'Name' });

    expect(within(row).getByText('Shown to you alone.')).toBeTruthy();
    expect(within(row).getByRole('heading', { level: 2, name: 'Name' })).toBeTruthy();
    expect(within(row).getByText('Ada')).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Edit Name' })).toBeTruthy();
});

test('an open row keeps its name around the form', () => {
    render(<LedgerFormRow label="Password"><form aria-label="Change password" /></LedgerFormRow>);

    expect(within(screen.getByRole('region', { name: 'Password' })).getByRole('form')).toBeTruthy();
});
