// The moods with something in them, in their order. The sign-in check comes first: without it Next would read the
// catalogue while building, where there is no API.

import { MOODS } from '@frontpage/shared/catalogue';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { DiscoverEnd } from '@/features/discover/components/discover-end';
import { MoodSection } from '@/features/discover/components/mood-section';
import { readDiscover } from '@/features/discover/discover-server';
import { DISCOVER_PAGE } from '@/lib/routes';
import { FollowButton } from '../../_components/follow-button';
import { FiledIn } from './filed-in';

export async function Moods() {
    await requireUser(DISCOVER_PAGE);

    const { categories } = await readDiscover();
    const now = new Date();
    const moods = MOODS.map((mood) => ({ mood, categories: categories.filter((category) => category.mood === mood.id && category.feeds.length > 0) }))
        .filter((entry) => entry.categories.length > 0);

    return (
        <div className="discover-moods">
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
            <DiscoverEnd />
        </div>
    );
}
