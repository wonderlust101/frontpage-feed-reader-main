// The moods with something in them, in their order. The sign-in check comes first: without it Next would read the
// catalogue while building, where there is no API.

import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { DiscoverEnd } from '@/features/discover/components/discover-end';
import { MoodSection } from '@/features/discover/components/mood-section';
import { readDiscover } from '@/features/discover/discover-server';
import { DISCOVER_PAGE } from '@/lib/routes';
import { FollowButton } from '../../_components/follow-button';
import { moodsOf } from '../_lib/stops';
import { ArriveAt } from './arrive-at';
import { FiledIn } from './filed-in';
import { SurpriseMe } from './surprise-me';
import { WatchedMoods } from './watched-moods';

export async function Moods() {
    await requireUser(DISCOVER_PAGE);

    const { categories, readAt } = await readDiscover();
    const moods = moodsOf(categories);
    const now = new Date(readAt);

    // No catalogue in the database: the app's error card, rather than a page of nothing.
    if (moods.length === 0)
        throw new Error('Discover has no feeds');

    return (
        <WatchedMoods>
            {moods.map((entry, index) => (
                <MoodSection
                    key={entry.mood.id}
                    {...entry}
                    now={now}
                    isFirst={index === 0}
                    // The id and the title alone: what goes to a browser part is sent twice.
                    follow={({ id, title }) => <FollowButton feed={{ id, title }} />}
                    filed={({ id, title }, { name, color }) => <FiledIn feed={{ id, title }} topic={{ name, color: fieldOrNone(color).color }} />}
                />
            ))}
            <DiscoverEnd surprise={<SurpriseMe />} />
            <ArriveAt />
        </WatchedMoods>
    );
}
