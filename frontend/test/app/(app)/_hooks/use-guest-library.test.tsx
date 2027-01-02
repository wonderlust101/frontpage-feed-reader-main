// A guest's Mark as Read: everything the list had when it was read turns read, whatever the device's clock says.

import { withDom } from '../../../helpers/dom';
import type { ItemListResponse, ItemSummary } from '@frontpage/shared';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useGuestLibrary } from '../../../../src/app/(app)/_hooks/use-guest-library';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { readMarks } from '../../../../src/features/guest/hooks/use-read-marks';
import { isUnread, parseReadMarks, READ_MARKS_KEY } from '../../../../src/features/guest/read-marks';
import { itemsKey } from '../../../../src/features/items/items-query';
import { createQueryClient } from '../../../../src/lib/query/client';
import { GUEST_FEEDS_KEY } from '../../../../src/features/guest/guest-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { ReaderQueries } from '../../../helpers/reader';

withDom();

const READ_AT = '2026-12-20T12:00:30.000Z';
const FEED = { id: '0b6f1c9e-3a4d-4c2b-9f1e-7d8a5b6c4e21', categoryId: 'science' };

const article = (id: string, firstSeenAt: string) => ({ id, shortId: id, firstSeenAt, sortAt: firstSeenAt, isRead: false, feed: { ...FEED, slug: 'nasa' } }) as unknown as ItemSummary;
const SHOWN = article('shown', '2026-12-20T11:00:00.000Z');
const JUST_IN = article('just-in', '2026-12-20T12:00:10.000Z');
const LATER = article('later', '2026-12-20T12:30:00.000Z');

let api: ApiStub;
let client: QueryClient;

beforeEach(() => {
    api = stubApi();
    api.answer('GET', '/api/guest/items/counts', ...Array.from({ length: 6 }, () => ({ body: { total: { items: 0, unread: 0 }, categories: [], feeds: [] } })));
    client = createQueryClient();
    client.setQueryData(GUEST_FEEDS_KEY, { feeds: [FEED] });
    client.setQueryData<InfiniteData<ItemListResponse, string | null>>(itemsKey({ kind: 'all' }), { pages: [{ items: [SHOWN, JUST_IN], nextCursor: null, asOf: READ_AT, hasPictures: null }], pageParams: [null] });
});

afterEach(() => {
    setSystemTime();
    client.clear();
    localStorage.clear();
    api.restore();
});

const wrapper = ({ children }: { children: ReactNode }) => (
    <ReaderQueries client={client}>
        <FeedbackProvider>
            <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
        </FeedbackProvider>
    </ReaderQueries>
);

describe('Mark as Read', () => {
    test.each([
        ['right', '2026-12-20T12:01:00.000Z'],
        ['two hours ahead', '2026-12-20T14:01:00.000Z'],
        ['two hours behind', '2026-12-20T10:01:00.000Z'],
    ])('with a clock that is %s: what the list had is read, what comes later is new', async (_, clock) => {
        setSystemTime(new Date(clock));

        const { result } = renderHook(() => useGuestLibrary(), { wrapper });

        await act(async () => void (await result.current.readActions.markAllRead({ kind: 'all' }, 'Front Page')));

        expect([SHOWN, JUST_IN, LATER].map((item) => isUnread(item, readMarks()))).toEqual([false, false, true]);

        // As a reload or another tab reads it.
        const stored = parseReadMarks(localStorage.getItem(READ_MARKS_KEY), new Date());

        expect([SHOWN, JUST_IN, LATER].map((item) => isUnread(item, stored))).toEqual([false, false, true]);
    });

    test('its Undo leaves an article of another list, read since, as it is', async () => {
        const gaming = { ...article('gaming', '2026-12-20T11:30:00.000Z'), feed: { id: '1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32', categoryId: 'gaming', slug: 'ign' } } as unknown as ItemSummary;

        setSystemTime(new Date('2026-12-20T12:01:00.000Z'));

        const { result } = renderHook(() => ({ library: useGuestLibrary(), feedback: useFeedbackStore() }), { wrapper });

        await act(async () => void (await result.current.library.readActions.markAllRead({ kind: 'category', id: 'science' }, 'Science')));
        await act(async () => void (await result.current.library.readActions.setRead([gaming], true)));
        await act(async () => result.current.feedback.getState().queue.shown?.onUndo?.());

        expect([SHOWN, gaming].map((item) => isUnread(item, readMarks()))).toEqual([true, false]);
    });
});
