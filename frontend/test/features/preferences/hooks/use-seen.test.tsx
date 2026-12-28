// What a reader was already shown: nothing shows while the answer isn't known, and a hint marked is gone at once, saved
// once, and back only when the save fails.

import { withDom } from '../../../helpers/dom';
import { HINTS, type Hint, type PreferencesResponse } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import type { ReactNode } from 'react';
import { parseGuestLayouts } from '../../../../src/features/guest/guest-layouts';
import { guestPreferences } from '../../../../src/features/guest/guest-library';
import { useSeen } from '../../../../src/features/preferences/hooks/use-seen';
import type { RequestFailure } from '../../../../src/lib/api/browser';
import { createQueryClient } from '../../../../src/lib/query/client';
import { PREFERENCES_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
    setSystemTime();
});

function setup(preferences: PreferencesResponse | null, isGuest = false) {
    const client = createQueryClient({ isGuest });

    if (preferences)
        client.setQueryData(PREFERENCES_KEY, preferences);

    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    return { ...renderHook(() => useSeen(), { wrapper }), client };
}

function having(...seen: Hint[]): PreferencesResponse {
    return { preferences: { ...PREFERENCES.preferences, seen } };
}

// Lets the held save answer, and the query cache tell its observers.
async function settle(marking: Promise<RequestFailure | null> | undefined) {
    let failure: RequestFailure | null | undefined;

    await act(async () => {
        api.release();
        failure = await marking;
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    return failure;
}

describe('has', () => {
    test('says which hints the reader has seen', () => {
        const { result } = setup(having('welcome'));

        expect(result.current.has('welcome')).toBe(true);
        expect(result.current.has('tour-article')).toBe(false);
    });

    test('while the preferences aren\'t known, every hint counts as seen, and nothing is asked', () => {
        const { result } = setup(null);

        expect(HINTS.every(result.current.has)).toBe(true);
        expect(api.requests).toEqual([]);
    });

    test('an older backend\'s answer, without `seen`, shows no hint', () => {
        const { result } = setup({ preferences: { layout: 'list', uncategorizedLayout: null } } as PreferencesResponse);

        expect(HINTS.every(result.current.has)).toBe(true);
    });

    // A guest's preferences sit under the reader's key: a stale one must never be read again from the reader's API.
    test('a guest sees none, and nothing is asked however long they stay', () => {
        const preferences = guestPreferences(parseGuestLayouts(undefined));
        const { client } = setup(preferences, true);

        setSystemTime(new Date(Date.now() + 60 * 60 * 1000));

        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
        const { result } = renderHook(() => useSeen(), { wrapper });

        expect(HINTS.every(result.current.has)).toBe(true);
        expect(api.requests).toEqual([]);
    });
});

describe('mark', () => {
    test('counts at once, is saved once, and keeps those seen before', async () => {
        api.answer('PATCH', '/api/preferences', { held: true });

        const { result, client } = setup(having('welcome'));
        let marking: Promise<RequestFailure | null> | undefined;

        await act(async () => {
            marking = result.current.mark('tip-feed');
        });

        // The request is still held.
        await waitFor(() => expect(result.current.has('tip-feed')).toBe(true));
        expect(client.getQueryData<PreferencesResponse>(PREFERENCES_KEY)).toEqual(having('welcome', 'tip-feed'));

        expect(await settle(marking)).toBeNull();
        expect(await result.current.mark('tip-feed')).toBeNull();
        expect(api.requests.map(({ method, path, body }) => ({ method, path, body }))).toEqual([{ method: 'PATCH', path: '/api/preferences', body: { seen: ['tip-feed'] } }]);
    });

    test('a failed save takes back only its own hint, and answers why', async () => {
        api.answer('PATCH', '/api/preferences', { held: true, networkError: true }, {});

        const { result } = setup(having('welcome'));
        let failing: Promise<RequestFailure | null> | undefined;

        await act(async () => {
            failing = result.current.mark('tip-feed');
            await result.current.mark('tip-category');
        });

        expect(await settle(failing)).toMatchObject({ status: 0 });
        expect(result.current.has('tip-feed')).toBe(false);
        expect(result.current.has('tip-category')).toBe(true);
        expect(result.current.has('welcome')).toBe(true);
    });

    test('one marked before the preferences are known is saved all the same', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = setup(null);

        expect(await settle(result.current.mark('welcome'))).toBeNull();
        expect(api.requests).toHaveLength(1);
    });
});
