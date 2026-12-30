// The line under a list's title, apart from its header (list-header.test.tsx has the two together).

import { withDom } from '../../../helpers/dom';
import type { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Activity } from 'react';
import { CountsLine } from '../../../../src/app/(app)/_components/counts-line';
import { seedReaderCache } from '../../../../src/app/(app)/_components/reader-session';
import { UnreadCountContext } from '../../../../src/app/(app)/_lib/unread-count';
import { itemCountsQuery } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { CATEGORY_LIST, PREFERENCES, ReaderQueries, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let client: QueryClient;

function seed(unreadTotal: number) {
    seedReaderCache(client, { categories: { ...CATEGORY_LIST, unreadTotal }, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });
}

beforeEach(() => {
    client = createQueryClient();
    client.setQueryData(itemCountsQuery.queryKey, { total: { items: 214, unread: 12 }, categories: [], feeds: [] });
    seed(12);
});

const realAnimate = HTMLElement.prototype.animate;

afterEach(() => {
    HTMLElement.prototype.animate = realAnimate;
});

const line = <CountsLine scope={{ kind: 'all' }} status={null} filtered={false} className="invisible" />;

describe('CountsLine', () => {
    test('keeps its place unseen while the page is renamed', () => {
        const { container } = render(<ReaderQueries client={client}>{line}</ReaderQueries>);

        expect(container.querySelector('p')?.textContent).toBe('12 unread · 214 articles');
        expect(container.querySelector('p')?.classList.contains('invisible')).toBe(true);
    });

    test('a count that couldn’t be read is a question mark, said in words to a screen reader', () => {
        render(
            <ReaderQueries client={client}>
                <UnreadCountContext value={{ isLost: true, countAgain: async () => {} }}>{line}</UnreadCountContext>
            </ReaderQueries>,
        );

        expect(screen.getByText('? unread').getAttribute('aria-hidden')).toBe('true');
        expect(screen.getByText('Unread count didn’t load')).toBeTruthy();
    });

    test('what was read elsewhere is no news as the page shows again, even one drawn anew while hidden', () => {
        let stamps = 0;

        // happy-dom plays no animations.
        HTMLElement.prototype.animate = () => {
            stamps += 1;

            return {} as Animation;
        };

        const page = (mode: 'visible' | 'hidden') => (
            <Activity mode={mode}>
                <ReaderQueries client={client}>
                    <CountsLine scope={{ kind: 'all' }} status={null} filtered={false} className="" />
                </ReaderQueries>
            </Activity>
        );
        const { container, rerender } = render(page('visible'));

        rerender(page('hidden'));
        seed(0);
        rerender(page('hidden'));
        rerender(page('visible'));

        expect(container.querySelector('p')?.textContent).toBe('All caught up · 214 articles');
        expect(stamps).toBe(0);
    });
});
