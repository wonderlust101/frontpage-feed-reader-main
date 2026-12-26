'use client';

import type { SessionUser } from '@frontpage/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { sessionUserKey } from '@/lib/query/keys';

// The signed-in reader as last saved in this tab; `user` is the server's copy, used until something changes it. Kept for
// good: with the shell hidden behind another page nothing watches it, and dropping it would bring the old name back.
export function useSessionUser(user: SessionUser): SessionUser {
    const saved = useQuery({ queryKey: sessionUserKey(user.id), queryFn: skipToken, initialData: user, gcTime: Infinity }).data ?? user;

    // An email verified in another tab: verifying is never undone, so the server's newer word counts.
    return user.emailVerified && !saved.emailVerified ? { ...saved, emailVerified: true } : saved;
}
