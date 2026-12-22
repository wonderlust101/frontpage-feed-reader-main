// MissingPage: what's missing, why (in a guest's words for a guest), and a way on: home by default, or where the page says.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { MissingPage } from '../../../../src/app/(app)/_components/missing-page';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { readerCategoryHref } from '../../../../src/lib/routes';

withDom();

const AsReader = ({ children }: { children: ReactNode }) => <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>;

describe('MissingPage', () => {
    test('link goes where it is told; default stays Go to All items', () => {
        const { unmount } = render(<MissingPage title="Gone" body="It went." />, { wrapper: AsReader });

        expect(screen.getByRole('link', { name: 'Go to All items' }).getAttribute('href')).toBe('/all');
        unmount();

        render(<MissingPage title="Gone" body="It went." link={{ href: readerCategoryHref('design'), label: 'Go to Design' }} />, { wrapper: AsReader });

        expect(screen.getByRole('link', { name: 'Go to Design' }).getAttribute('href')).toBe('/category/design');
        expect(screen.queryByRole('link', { name: 'Go to All items' })).toBeNull();
    });

    // A guest can't delete a category or unsubscribe from a feed: the catalogue is fixed, so the reader's why doesn't fit.
    test('a guest is told why in their own words', () => {
        const { unmount } = render(<MissingPage title="This feed isn’t here" body="You may have unsubscribed from it, or the link is wrong." />, { wrapper: AsReader });

        expect(screen.getByText(/unsubscribed/)).toBeTruthy();
        unmount();

        render(
            <LibrarySourceContext value={GUEST_SOURCE}>
                <MissingPage title="This feed isn’t here" body="You may have unsubscribed from it, or the link is wrong." />
            </LibrarySourceContext>,
        );

        expect(screen.queryByText(/unsubscribed/)).toBeNull();
        expect(screen.getByText('The link may be old, or the address has a typo.')).toBeTruthy();
    });
});
