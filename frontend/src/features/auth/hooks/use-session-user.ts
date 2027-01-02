'use client';

import type { SessionUser } from '@frontpage/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { sessionUserKey } from '@/lib/query/keys';

// The signed-in reader as last saved in this tab; `user` is the server's copy, used until something changes it. Kept for
// good: with the shell hidden behind another page nothing watches it, and dropping it would bring the old name back.
export function useSessionUser(user: SessionUser): SessionUser {
    const client = useQueryClient();
    const saved = useQuery({ queryKey: sessionUserKey(user.id), queryFn: skipToken, initialData: user, gcTime: Infinity }).data ?? user;
    // Changed in another tab. A page kept from before a save, or fetched before it, holds an older copy, which doesn't win.
    const isNewer = user.updatedAt > saved.updatedAt;

    // For every other place that shows the reader.
    useEffect(() => {
        if (isNewer)
            client.setQueryData(sessionUserKey(user.id), user);
    }, [isNewer, client, user]);

    if (isNewer)
        return user;

    // Confirming an email is never undone, so the server's word for it counts, whatever the dates say.
    return user.emailVerified && !saved.emailVerified ? { ...saved, emailVerified: true } : saved;
}

// A change just saved in this tab, for the cache. Its date puts it after the copies the server sent before, those of pages
// fetched ahead too, and never before the copy it changes, should this device's clock run behind the server's.
export function savedHere(reader: SessionUser, change: Partial<SessionUser>): SessionUser {
    const now = new Date().toISOString();

    return { ...reader, ...change, updatedAt: now > reader.updatedAt ? now : reader.updatedAt };
}
