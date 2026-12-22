// MissingPage: what's missing, why (in a guest's words for a guest), and a way on: home by default, or where the page says.
// Then the category and feed addresses that use it.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { MissingPage } from '../../../../src/app/(app)/_components/missing-page';
import { PageNotice } from '../../../../src/components/feedback/page-notice';
import { TextLink } from '../../../../src/components/ui/text-link';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { readerCategoryHref } from '../../../../src/lib/routes';

withDom();

const { default: CategoryNotFound } = await import('../../../../src/app/(app)/category/[slug]/not-found');
const { default: FeedNotFound } = await import('../../../../src/app/(app)/feed/[slug]/not-found');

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

    test("is the site's not-found notice (PageNotice) in the shell: centred, no stickers, no logo (the shell's header has it)", () => {
        const { container: missing, unmount } = render(<MissingPage title="Gone" body="It went." />, { wrapper: AsReader });
        const shown = missing.innerHTML;

        unmount();

        const { container: notice } = render(
            <PageNotice title="Gone" description="It went.">
                <TextLink href="/all" standalone className="self-start text-ui">
                    Go to All items
                </TextLink>
            </PageNotice>,
        );

        expect(shown).toBe(notice.innerHTML);
        expect(missing.querySelector('.stickers')).toBeNull();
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

// The page's heading, why, and its way on.
function shown(Page: ComponentType) {
    const { unmount } = render(<Page />, { wrapper: AsReader });
    const link = screen.getByRole('link');
    const result = [screen.getByRole('heading', { level: 1 }).textContent, screen.getByRole('heading').nextElementSibling?.textContent, `${link.textContent} ${link.getAttribute('href')}`];

    unmount();

    return result;
}

describe('the pages that use it', () => {
    test('a category or feed address says what may have happened to it', () => {
        expect(shown(CategoryNotFound)).toEqual(['This category isn’t here', 'It may have been renamed or deleted, or the link is wrong.', 'Go to All items /all']);
        expect(shown(FeedNotFound)).toEqual(['This feed isn’t here', 'You may have unsubscribed from it, or it was renamed, or the link is wrong.', 'Go to All items /all']);
    });
});
