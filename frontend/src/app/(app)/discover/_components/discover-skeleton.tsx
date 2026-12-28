// Discover while its moods load: the first mood as it will stand.

import { MOODS } from '@frontpage/shared/catalogue';
import { MoodSection } from '@/features/discover/components/mood-section';

export function DiscoverSkeleton() {
    return (
        <div aria-busy="true" data-skeleton className="discover-moods">
            <p role="status" className="sr-only">
                Loading Discover
            </p>
            <div aria-hidden="true">
                <MoodSection mood={MOODS[0]} />
            </div>
        </div>
    );
}
