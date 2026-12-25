// The sidebar when its lists didn't load: its own words and Try Again, or none of them when the page's card has them.

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '@/app/(app)/_components/reader-session';
import { CategoriesLoadError, FeedsLoadError } from '@/app/(app)/_components/shell-load-errors';
import { useReaderLibrary } from '@/app/(app)/_hooks/use-reader-library';
import { ReaderNavStoreProvider } from '@/app/(app)/_lib/reader-nav-store';
import { FeedbackProvider } from '@/components/feedback/feedback-store';
import { itemsQuery } from '@/features/items/items-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { withDom } from '../../../helpers/dom';
import { CATEGORY_LIST, PREFERENCES, recordingFocus, SUBSCRIPTION_LIST, type FixtureLists } from '../../../helpers/reader';

withDom();

// 403 isn't retried, so the failure shows at once.
const FAILED = { status: 403, body: { error: 'forbidden' } };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

function Sidebar() {
    const { library } = useReaderLibrary(recordingFocus().focus);
    const { categories, subscriptions } = library;

    if (categories.state.status === 'error')
        return <CategoriesLoadError library={library} />;

    return subscriptions.state.status === 'error' ? <FeedsLoadError library={library} /> : <p>Loaded</p>;
}

function Articles() {
    useInfiniteQuery(itemsQuery({ kind: 'all' }, null));

    return null;
}

function show(lists: FixtureLists, page?: ReactNode) {
    render(
        <ReaderSession lists={lists}>
            <FeedbackProvider>
                <ReaderNavStoreProvider>
                    <Sidebar />
                    {page}
                </ReaderNavStoreProvider>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

describe('the sidebar’s load errors', () => {
    test('categories: Try Again keeps the words up while it reads, then gives way to the list', async () => {
        api.answer('GET', '/api/categories', FAILED, { held: true, body: CATEGORY_LIST });
        show({ categories: null, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES });

        fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }));
        expect(await screen.findByRole('button', { name: 'Trying…' })).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe('Your Categories Didn’t Show Up');

        api.release();
        await screen.findByText('Loaded');
    });

    test('feeds alone are named', async () => {
        api.answer('GET', '/api/subscriptions', FAILED);
        show({ categories: CATEGORY_LIST, subscriptions: null, preferences: PREFERENCES });

        await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Your Feeds Didn’t Show Up'));
    });

    test('with the articles gone too, the page’s card has the words and the only Try Again', async () => {
        api.answer('GET', '/api/categories', FAILED);
        api.answer('GET', '/api/subscriptions', FAILED);
        api.answer('GET', '/api/items', FAILED);
        show({ categories: null, subscriptions: null, preferences: PREFERENCES }, <Articles />);

        await screen.findByText('Categories didn’t load.');
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
