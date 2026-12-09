// MissingPage: what's missing, why, and a way on: home by default, or where the page says.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { MissingPage } from '../../../../src/app/user/_components/missing-page';
import { readerCategoryHref } from '../../../../src/lib/routes';

withDom();

describe('MissingPage', () => {
    test('link goes where it is told; default stays Go to All items', () => {
        const { unmount } = render(<MissingPage title="Gone" body="It went." />);

        expect(screen.getByRole('link', { name: 'Go to All items' }).getAttribute('href')).toBe('/user');
        unmount();

        render(<MissingPage title="Gone" body="It went." link={{ href: readerCategoryHref('design'), label: 'Go to Design' }} />);

        expect(screen.getByRole('link', { name: 'Go to Design' }).getAttribute('href')).toBe('/user/c/design');
        expect(screen.queryByRole('link', { name: 'Go to All items' })).toBeNull();
    });
});
