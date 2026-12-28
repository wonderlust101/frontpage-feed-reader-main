'use client';

// The reader's preferences (Front Page's and Uncategorized's layouts, the hints they have seen): a change shows at once,
// then is saved.

import type { Preferences, UpdatePreferencesRequest } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { PREFERENCES_ONLY } from '@/lib/query/keys';
import { preferencesQuery } from '../preferences-query';

export function usePreferencesWrite() {
    const client = useQueryClient();
    const write = useListWrite(PREFERENCES_ONLY);

    function show(changes: UpdatePreferencesRequest) {
        client.setQueryData(preferencesQuery.queryKey, (data) => data && { preferences: withChanges(data.preferences, changes) });
    }

    // Resolves to why the server refused it (null: saved). Its answer isn't applied: a newer pick may be showing by then.
    async function save(changes: UpdatePreferencesRequest) {
        show(changes);

        const { failure } = await write('PATCH', '/api/preferences', changes);

        return failure;
    }

    return { show, save };
}

// As the server applies them: a layout sent for Front Page is picked, and hints join those already seen.
function withChanges(preferences: Preferences, { seen, ...layouts }: UpdatePreferencesRequest): Preferences {
    const next = { ...preferences, ...layouts };

    if (layouts.layout)
        next.isLayoutPicked = true;

    // An older API's answer has no `seen`: a list made here would claim the other hints weren't.
    if (seen && preferences.seen)
        next.seen = [...preferences.seen, ...seen];

    return next;
}
