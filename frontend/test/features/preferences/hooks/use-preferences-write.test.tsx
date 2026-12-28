// The reader's preferences: the cache shows a change before the server has it, applied as the server will.

import { withDom } from '../../../helpers/dom';
import type { Preferences, PreferencesResponse, UpdatePreferencesRequest } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { usePreferencesWrite } from '../../../../src/features/preferences/hooks/use-preferences-write';
import { PREFERENCES_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

function Session({ children }: { children: ReactNode }) {
    return <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>{children}</ReaderSession>;
}

test('save shows the change at once, then sends it', async () => {
    api.answer('PATCH', '/api/preferences', { held: true });

    const { result } = renderHook(() => ({ write: usePreferencesWrite(), client: useQueryClient() }), { wrapper: Session });
    let saving: Promise<unknown> | undefined;

    await act(async () => {
        saving = result.current.write.save({ uncategorizedLayout: 'cards' });
    });

    // The request is still held.
    expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'list', uncategorizedLayout: 'cards', isLayoutPicked: true, seen: [] } });
    expect(api.requests.map(({ method, path, body }) => ({ method, path, body }))).toEqual([{ method: 'PATCH', path: '/api/preferences', body: { uncategorizedLayout: 'cards' } }]);

    await act(async () => api.release());

    expect(await saving).toBeNull();
});

const NEW_READER: Preferences = { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: ['welcome'] };

test.each<[string, UpdatePreferencesRequest, Preferences]>([
    ['a layout for Front Page is picked, List too', { layout: 'list' }, { ...NEW_READER, isLayoutPicked: true }],
    ['one for Uncategorized picks nothing for Front Page', { uncategorizedLayout: 'media' }, { ...NEW_READER, uncategorizedLayout: 'media' }],
    ['a hint joins those already seen', { seen: ['tip-feed'] }, { ...NEW_READER, seen: ['welcome', 'tip-feed'] }],
])('%s', (_case, changes, after) => {
    const { result } = renderHook(() => ({ write: usePreferencesWrite(), client: useQueryClient() }), { wrapper: Session });

    act(() => {
        result.current.client.setQueryData<PreferencesResponse>(PREFERENCES_KEY, { preferences: NEW_READER });
        result.current.write.show(changes);
    });

    expect(result.current.client.getQueryData<PreferencesResponse>(PREFERENCES_KEY)).toEqual({ preferences: after });
});
