// What each reader address says when it leads nowhere: the three article routes say the article isn't here (never the
// category's or feed's words, since its list may be right there), and each list says what may have happened to it.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ComponentType, ReactNode } from 'react';
import { LibrarySourceContext } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';

withDom();

const { default: AllArticleNotFound } = await import('../../../../src/app/(app)/all/[article]/not-found');
const { default: CategoryArticleNotFound } = await import('../../../../src/app/(app)/category/[slug]/[article]/not-found');
const { default: FeedArticleNotFound } = await import('../../../../src/app/(app)/feed/[slug]/[article]/not-found');
const { default: CategoryNotFound } = await import('../../../../src/app/(app)/category/[slug]/not-found');
const { default: FeedNotFound } = await import('../../../../src/app/(app)/feed/[slug]/not-found');

const AsReader = ({ children }: { children: ReactNode }) => <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>;

// The page's heading, why, and its way on.
function shown(Page: ComponentType) {
    const { unmount } = render(<Page />, { wrapper: AsReader });
    const link = screen.getByRole('link');
    const result = [screen.getByRole('heading', { level: 1 }).textContent, screen.getByRole('heading').nextElementSibling?.textContent, `${link.textContent} ${link.getAttribute('href')}`];

    unmount();

    return result;
}

describe('not-found pages', () => {
    test('every article route says the article isn’t here, and why, with the way to All items', () => {
        for (const Page of [AllArticleNotFound, CategoryArticleNotFound, FeedArticleNotFound])
            expect(shown(Page)).toEqual(['This article isn’t here', 'You may have unfollowed its feed, or its category was renamed or deleted.', 'Go to All items /all']);
    });

    test('a category or feed address says what may have happened to it', () => {
        expect(shown(CategoryNotFound)).toEqual(['This category isn’t here', 'It may have been renamed or deleted, or the link is wrong.', 'Go to All items /all']);
        expect(shown(FeedNotFound)).toEqual(['This feed isn’t here', 'You may have unsubscribed from it, or it was renamed, or the link is wrong.', 'Go to All items /all']);
    });
});
