// The email row: the address, whether it is verified, and the way to verify it when it isn't.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { EmailRow } from '../../../../../../src/app/(app)/settings/account/_components/email-row';

withDom();

test('a verified email says so and offers nothing to do', () => {
    render(<EmailRow email="ada@example.com" emailVerified />);

    expect(screen.getByRole('region', { name: 'Email' }).textContent).toContain('ada@example.com');
    expect(screen.getByText('Email verified').closest('p')?.querySelector('svg')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/^Verify it/)).toBeNull();
});

test('a long address may break before the @, never first in the middle of a word', () => {
    render(<EmailRow email="ada@example.com" emailVerified />);

    expect(document.querySelector('wbr')?.nextSibling?.textContent).toBe('@example.com');
});

test('an unverified email says so in words with an icon, and links to verify it', () => {
    render(<EmailRow email="ada@example.com" emailVerified={false} />);

    expect(screen.getByText('Not verified').closest('p')?.querySelector('svg')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Verify Email' }).getAttribute('href')).toBe('/verify-email?from=settings');
    expect(screen.queryByText('Email verified')).toBeNull();
    expect(screen.getByText('Verify it so we can reach you for things like password resets.')).toBeTruthy();
});
