// The moods with something in them, in their order. The sign-in check comes first: without it Next would read the
// catalogue while building, where there is no API.

import { MOODS } from '@frontpage/shared/catalogue';
import { requireUser } from '@/features/auth/require-user';
import { MoodSection } from '@/features/discover/components/mood-section';
import { readDiscover } from '@/features/discover/discover-server';
import { DISCOVER_PAGE } from '@/lib/routes';

export async function Moods() {
    await requireUser(DISCOVER_PAGE);

    const { categories } = await readDiscover();
    const shown = categories.filter((category) => category.feeds.length > 0);

    return (
        <div className="discover-moods">
            {MOODS.filter((mood) => shown.some((category) => category.mood === mood.id)).map((mood) => <MoodSection key={mood.id} mood={mood} />)}
        </div>
    );
}
