// More from a feed, beside and after an article of it: its newest others, each opening on Discover in this one's place, and
// one with nothing to read on its own site.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { linkProps } from '../../../../helpers/link';
import type { GuestFeedSummary, ItemSummary } from '@frontpage/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { MoreFrom } from '../../../../../src/app/(app)/discover/_components/more-from';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../../../../src/app/(app)/_lib/reader-nav-store';
import { ReadActionsContext } from '../../../../../src/app/(app)/_lib/shared-library';
import { stubReadActions, type ReadActionsStub } from '../../../../helpers/read-actions';

withDom();

const NASA: GuestFeedSummary = { id: 'f-nasa', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: null, iconUrl: null, description: '', isFailing: false };
const NOW = Date.now();

let readActions: ReadActionsStub;
let nav: ReturnType<typeof useReaderNavStore> | undefined;

beforeEach(() => {
    readActions = stubReadActions();
});

function story(shortId: string, daysAgo: number, overrides: Partial<ItemSummary> = {}): ItemSummary {
    const sortAt = new Date(NOW - daysAgo * 86_400_000).toISOString();

    return {
        id: `id-${shortId}`, shortId, title: `Story ${shortId}`, url: `https://nasa.gov/${shortId}`, author: null, summary: '', imageUrl: null, publishedAt: sortAt, sortAt,
        firstSeenAt: sortAt, hasFullContent: true, isLinkOnly: false, discussionUrl: null, isRead: false,
        feed: { id: 'f-nasa', title: 'NASA', slug: 'nasa', iconUrl: null, categoryId: 'science', health: 'active', language: null }, ...overrides,
    };
}

function Probe() {
    const store = useReaderNavStore();

    useEffect(() => {
        nav = store;
    });

    return null;
}

function show(stories: ItemSummary[], form: 'margin' | 'end' = 'margin') {
    return render(
        <ReadActionsContext value={readActions.actions}>
            <ReaderNavStoreProvider>
                <Probe />
                <MoreFrom feed={NASA} stories={stories} form={form} />
            </ReaderNavStoreProvider>
        </ReadActionsContext>,
    );
}

describe('MoreFrom', () => {
    test('each article with how long ago it came, opening under Discover in this one\'s place', () => {
        show([story('a', 3), story('b', 5)]);

        expect(screen.getByRole('heading', { name: 'More from NASA' }).style.borderBottomColor).toBe('var(--color-field-aqua)');
        expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['3 days agoStory a', '5 days agoStory b']);
        expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/discover/nasa/a', '/discover/nasa/b']);
        // Back still leads to Discover, not through each article in turn.
        expect(linkProps.get('/discover/nasa/a')?.replace).toBeTrue();

        // The press without the page change.
        document.addEventListener('click', (event) => event.preventDefault(), { once: true });
        act(() => void fireEvent.click(screen.getByRole('link', { name: 'Story a' })));
        expect(nav?.getState().steppedTo).toBe('a');
    });

    test('one with nothing to read opens its site in a new tab, and counts as read', () => {
        show([story('a', 3, { isLinkOnly: true })]);

        const link = screen.getByRole('link', { name: /Story a/ });

        expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['https://nasa.gov/a', '_blank']);
        expect(link.textContent).toContain('opens nasa.gov in a new tab');

        document.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true });
        act(() => void fireEvent.click(link));
        expect(readActions.marks).toEqual([{ ids: ['id-a'], isRead: true }]);
        expect(nav?.getState().steppedTo).toBeNull();
    });

    test('with no other article there is no block', () => {
        const { container } = show([]);

        expect(container.childElementCount).toBe(0);
    });

    test('after the article it is named apart, and only there where the margin is folded away', () => {
        show([story('a', 3)], 'end');

        expect(screen.getByRole('region', { name: 'More from NASA, after the article' }).className).toContain('@min-[55em]:hidden');
    });
});
