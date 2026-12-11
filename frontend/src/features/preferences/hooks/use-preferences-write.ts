'use client';

// All items' and Uncategorized's layouts, kept in the reader's preferences: a change shows at once, then is saved.

import type { UpdatePreferencesRequest } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { PREFERENCES_ONLY } from '@/lib/query/keys';
import { preferencesQuery } from '../preferences-query';

export function usePreferencesWrite() {
    const client = useQueryClient();
    const write = useListWrite(PREFERENCES_ONLY, 'layout');

    function showLayout(changes: UpdatePreferencesRequest) {
        client.setQueryData(preferencesQuery.queryKey, (data) => data && { preferences: { ...data.preferences, ...changes } });
    }

    // Resolves to why the server refused it (null: saved). Its answer isn't applied: a newer pick may be showing by then.
    async function setLayout(changes: UpdatePreferencesRequest) {
        showLayout(changes);

        const { failure } = await write('PATCH', '/api/preferences', changes);

        return failure;
    }

    return { showLayout, setLayout };
}
