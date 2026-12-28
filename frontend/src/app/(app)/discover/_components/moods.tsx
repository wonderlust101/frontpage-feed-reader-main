// The moods with something in them, in their order. The sign-in check comes first: without it Next would read the
// catalogue while building, where there is no API.

import { MOODS } from '@frontpage/shared/catalogue';
import { requireUser } from '@/features/auth/require-user';
import { DiscoverEnd } from '@/features/discover/components/discover-end';
import { MoodSection } from '@/features/discover/components/mood-section';
import { readDiscover } from '@/features/discover/discover-server';
import { DISCOVER_PAGE } from '@/lib/routes';

export async function Moods() {
    await requireUser(DISCOVER_PAGE);

    const { categories } = await readDiscover();
    const now = new Date();
    const moods = MOODS.map((mood) => ({ mood, categories: categories.filter((category) => category.mood === mood.id && category.feeds.length > 0) }))
        .filter((entry) => entry.categories.length > 0);

    return (
        <div className="discover-moods">
            {moods.map((entry, index) => (
                <MoodSection key={entry.mood.id} {...entry} now={now} isFirst={index === 0} />
            ))}
            <DiscoverEnd />
        </div>
    );
}
