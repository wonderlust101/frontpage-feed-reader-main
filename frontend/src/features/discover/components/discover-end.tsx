// The end of Discover: a sticker of each mood, and the way back to the front page.

import { MOODS } from '@frontpage/shared/catalogue';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { CategoryIcon } from '@/components/ui/catalogue-icons';
import { READER_HOME } from '@/lib/routes';

export function DiscoverEnd() {
    return (
        <section className="discover-end">
            <div aria-hidden="true" className="flex">
                {MOODS.map((mood) => (
                    <span key={mood.id} className="discover-end-sticker" style={{ background: `var(--color-field-${mood.color})` }}>
                        <CategoryIcon id={mood.categories[0]} mood={mood.id} />
                    </span>
                ))}
            </div>
            <h2 className="type-headline">You’ve Reached the End</h2>
            <Link href={READER_HOME} className={buttonClassName('primary')}>
                Go to Your Front Page
            </Link>
        </section>
    );
}
