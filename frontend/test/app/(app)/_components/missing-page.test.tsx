// MissingPage: what's missing, why (in a guest's words for a guest), and a way on: home by default, or where the page says.
// Then each reader address that uses it: an article never gets its list's words, since that list may be right there.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { MissingPage } from '../../../../src/app/(app)/_components/missing-page';
import { GUEST_SOURCE } from '../../../../src/app/(app)/_lib/guest-source';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { readerCategoryHref } from '../../../../src/lib/routes';

withDom();

const { default: AllArticleNotFound } = await import('../../../../src/app/(app)/all/[article]/not-found');
const { default: CategoryArticleNotFound } = await import('../../../../src/app/(app)/category/[slug]/[article]/not-found');
const { default: FeedArticleNotFound } = await import('../../../../src/app/(app)/feed/[slug]/[article]/not-found');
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

    test('sits in the run-off sticker frame, as the error pages do: decals for wide and narrow, hidden from screen readers', () => {
        const { container } = render(<MissingPage title="Gone" body="It went." />, { wrapper: AsReader });
        const piles = [...container.querySelectorAll('.stickers')];

        expect(piles).toHaveLength(2);
        expect(piles.every((pile) => pile.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Gone');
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
    test('every article route says the article isn’t here, and why, with the way to All items', () => {
        for (const Page of [AllArticleNotFound, CategoryArticleNotFound, FeedArticleNotFound])
            expect(shown(Page)).toEqual(['This article isn’t here', 'You may have unfollowed its feed, or its category was renamed or deleted.', 'Go to All items /all']);
    });

    test('a category or feed address says what may have happened to it', () => {
        expect(shown(CategoryNotFound)).toEqual(['This category isn’t here', 'It may have been renamed or deleted, or the link is wrong.', 'Go to All items /all']);
        expect(shown(FeedNotFound)).toEqual(['This feed isn’t here', 'You may have unsubscribed from it, or it was renamed, or the link is wrong.', 'Go to All items /all']);
    });
});
