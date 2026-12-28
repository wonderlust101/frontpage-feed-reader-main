// Discover's categories as one of its two lists. The sign-in check comes first, as in moods.tsx.

import type { ComponentType } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { readDiscover } from '@/features/discover/discover-server';
import { DISCOVER_PAGE } from '@/lib/routes';
import { stopsOf, type MoodStops } from '../_lib/stops';

export async function Stops({ List }: { List: ComponentType<{ moods: MoodStops[] }> }) {
    await requireUser(DISCOVER_PAGE);

    return <List moods={stopsOf((await readDiscover()).categories)} />;
}
