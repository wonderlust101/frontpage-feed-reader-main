'use client';

import type { SessionUser } from '@frontpage/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { SESSION_USER_KEY } from '@/lib/query/keys';

// The signed-in reader as last saved in this tab; `user` is the server's copy, used until something changes it.
export function useSessionUser(user: SessionUser): SessionUser {
    return useQuery({ queryKey: SESSION_USER_KEY, queryFn: skipToken, initialData: user }).data ?? user;
}
