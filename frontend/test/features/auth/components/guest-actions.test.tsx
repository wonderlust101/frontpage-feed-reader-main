// A guest's Sign in links, in the header and in the drawer's account row: both come back to the page the guest was on.

import { path } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { GuestActions } from '../../../../src/features/auth/components/guest-actions';
import { GuestRow } from '../../../../src/features/auth/components/guest-row';

withDom();

afterEach(() => {
    path.name = '/all';
});

describe('a guest\'s Sign in', () => {
    test('the header\'s and the drawer\'s both keep the way back, as the account offer\'s does', () => {
        path.name = '/category/technology';
        render(
            <>
                <GuestActions />
                <GuestRow />
            </>,
        );

        expect(screen.getAllByRole('link', { name: 'Sign in' }).map((link) => link.getAttribute('href'))).toEqual(['/sign-in?next=%2Fcategory%2Ftechnology', '/sign-in?next=%2Fcategory%2Ftechnology']);
    });
});
