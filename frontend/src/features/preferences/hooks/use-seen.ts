'use client';

// What the reader was already shown (the welcome, the tours, the tips): once seen, it never comes back, on any device.

import type { Hint, Preferences } from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { RequestFailure } from '@/lib/api/browser';
import { preferencesQuery } from '../preferences-query';
import { usePreferencesWrite } from './use-preferences-write';

export function useSeen() {
    const client = useQueryClient();
    const { save } = usePreferencesWrite();
    // Never asks for them: the shell does, and a guest's (under the same key) aren't the API's.
    const { data } = useQuery({ ...preferencesQuery, enabled: false });

    // True while the answer isn't known, or from an older API without one, so nothing shows by mistake.
    function has(hint: Hint): boolean {
        return data?.preferences.seen?.includes(hint) ?? true;
    }

    // Resolves to why it couldn't be saved (null: it was), with the hint unseen again; the caller decides what to say.
    async function mark(hint: Hint): Promise<RequestFailure | null> {
        if (client.getQueryData(preferencesQuery.queryKey)?.preferences.seen?.includes(hint))
            return null;

        const failure = await save({ seen: [hint] });

        if (failure)
            client.setQueryData(preferencesQuery.queryKey, (known) => known && { preferences: without(known.preferences, hint) });

        return failure;
    }

    return { has, mark };
}

function without(preferences: Preferences, hint: Hint): Preferences {
    return { ...preferences, seen: preferences.seen?.filter((entry) => entry !== hint) };
}
