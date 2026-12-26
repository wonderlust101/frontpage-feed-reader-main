// The Account tile's live line.

import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { AccountStatus } from '../../../../../src/app/(app)/settings/_components/account-status';

withDom();

test('a verified email is said plainly', () => {
    const { container } = render(<AccountStatus emailVerified />);

    expect(container.textContent).toBe('Email verified');
    expect(container.querySelector('.text-warning')).toBeNull();
});

test('an unverified one is said in the warning tone, with its icon', () => {
    render(<AccountStatus emailVerified={false} />);

    const line = screen.getByText('Email not verified');

    expect(line.classList.contains('text-warning')).toBe(true);
    expect(line.querySelector('svg') !== null).toBe(true);
});
