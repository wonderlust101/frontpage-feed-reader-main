// CardListItem: one card in the list. Its Tab stops are its title and ⋯ (which holds Go to feed and category), its feed
// line is the byline's, and on All Items its category is a link under it.

import '../../../helpers/popover';
import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { type QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { CardListItem } from '../../../../src/app/(app)/_components/card-list-item';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubReadActions } from '../../../helpers/read-actions';
import { CATEGORY_LIST, found, PREFERENCES, SUBSCRIPTION_LIST, ReaderQueries } from '../../../helpers/reader';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
const ALL: ItemScope = { kind: 'all' };
const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };
let client: QueryClient;

beforeEach(() => {
    client = createQueryClient();
    seedReaderCache(client, { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
});

afterEach(() => client.clear());

// An article from CSS-Tricks, in Design (sky).
function item(n: number, overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: `a${n}`,
        shortId: `a${n}`,
        feed: { id: 'f-css', title: 'CSS-Tricks', slug: 'f-css', iconUrl: null, categoryId: 'design', health: 'active', language: null },
        title: `Article ${n}`,
        url: `https://example.test/${n}`,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        firstSeenAt: SORT_AT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        ...overrides,
    };
}

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderQueries client={client}>
            <FeedbackProvider>
                <ReadActionsContext value={stubReadActions().actions}>
                    <ReaderNavStoreProvider>
                        <ul>{children}</ul>
                    </ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        </ReaderQueries>
    );
}

function renderCards(scope: ItemScope, articles: ItemSummary[]) {
    return render(
        <>
            {articles.map((article) => (
                <CardListItem key={article.id} item={article} scope={scope} timeLabel="2h ago" dateTime={SORT_AT} fullTime="December 4" isNew={false} variant="picture" priority={false} />
            ))}
        </>,
        { wrapper: Session },
    );
}

// What Tab stops on in a card: what has no tabindex of -1.
function tabStops(card: HTMLElement) {
    return [...card.querySelectorAll<HTMLElement>('a[href], button, [tabindex]')].filter((element) => element.getAttribute('tabindex') !== '-1');
}

async function openMenu() {
    act(() => screen.getByRole('button', { name: 'Actions for Article 1' }).click());
    await waitFor(() => expect(screen.queryAllByRole('menuitem', { name: 'Mark as Read' }).length).toBe(1));
}

describe('CardListItem', () => {
    // One link per card (G16): the feed's link is the mouse's, and ⋯ holds Go to feed for the keyboard (G15).
    test('a card tabs its title, then ⋯, and nothing else', () => {
        renderCards(ALL, [item(1)]);

        const card = screen.getByRole('listitem');
        const [title, menu, ...others] = tabStops(card);

        expect(title === within(card).getByRole('link', { name: 'Unread, Article 1' })).toBe(true);
        expect(title?.getAttribute('href')).toBe('/all/a1');
        expect(menu === within(card).getByRole('button', { name: 'Actions for Article 1' })).toBe(true);
        expect(others).toHaveLength(0);
        expect(card.querySelector('a[href="/feed/f-css"]')?.getAttribute('tabindex')).toBe('-1');
        expect(card.querySelector('a[href="/category/design"]')?.getAttribute('tabindex')).toBe('-1');
    });

    test('a card\'s ⋯ goes to its feed', async () => {
        renderCards(DESIGN, [item(1)]);
        await openMenu();

        expect(screen.getByRole('menuitem', { name: 'Go to Feed' }).getAttribute('href')).toBe('/feed/f-css');
    });

    test('on the feed\'s own page a card\'s ⋯ has no Go to feed', async () => {
        renderCards({ kind: 'feed', id: 'f-css', slug: 'f-css' }, [item(1)]);
        await openMenu();

        expect(screen.queryByRole('menuitem', { name: 'Go to Feed' })).toBeNull();
    });

    // The category shows by more than the picture's tint (F28), and is said: the dot has the category's name.
    test('on All Items a card\'s category is a link with its dot, like the feed\'s, and its ⋯ goes there', async () => {
        renderCards(ALL, [item(1)]);

        const card = screen.getByRole('listitem');
        // Its own line under the feed's, with the dot before the name.
        const category = found(card.querySelector<HTMLElement>('a[href="/category/design"]') ?? undefined);

        expect(category.textContent).toBe('Design');
        expect(category.closest('[data-byline]')).toBeNull();
        expect(category.querySelector('[style]')?.getAttribute('style')).toContain('var(--color-field-sky)');

        await openMenu();
        expect(screen.getByRole('menuitem', { name: 'Go to Category' }).getAttribute('href')).toBe('/category/design');
    });

    test('a category page\'s card has the feed line but no category, and its ⋯ no Go to category', async () => {
        renderCards(DESIGN, [item(1)]);

        const card = screen.getByRole('listitem');

        expect(card.querySelector('[data-byline] a')?.getAttribute('href')).toBe('/feed/f-css');
        expect(within(card).queryByText('Design')).toBeNull();

        await openMenu();
        expect(screen.queryByRole('menuitem', { name: 'Go to Category' })).toBeNull();
    });

    // A6: the card's feed line is the byline's: a feed in trouble says so, after its link.
    test('a failing feed\'s card shows its health mark after the feed\'s link', () => {
        client.setQueryData(subscriptionsQuery.queryKey, {
            subscriptions: [{ ...SUBSCRIPTION_LIST.subscriptions[0]!, health: 'error' as const }, ...SUBSCRIPTION_LIST.subscriptions.slice(1)],
        });
        renderCards(ALL, [item(1, { feed: { ...item(1).feed, health: 'error' } })]);

        const card = screen.getByRole('listitem');
        const line = [...found(card.querySelector('[data-byline]') ?? undefined).children];

        expect(line[0]?.getAttribute('href')).toBe('/feed/f-css');
        expect(line[1] === within(card).getByText('Can’t reach')).toBe(true);
        expect(line).toHaveLength(2);
    });

    // As a row does: its menu has no Open original or Copy link, so the card says why.
    test('a card with no safe link to the original says so under its title', () => {
        renderCards(ALL, [item(1, { url: 'javascript:alert(1)' }), item(2)]);

        const [scripted, safe] = screen.getAllByRole('listitem');
        const note = within(found(scripted)).getByText('No link to the original');

        expect(note.previousElementSibling?.tagName).toBe('H3');
        expect(within(found(safe)).queryByText('No link to the original')).toBeNull();
    });
});
