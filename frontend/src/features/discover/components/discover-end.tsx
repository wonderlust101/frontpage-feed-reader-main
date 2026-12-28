// The end of Discover: a sticker of each mood, and two ways on. `surprise`: the Surprise Me button.

import { MOODS } from '@frontpage/shared/catalogue';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ACTION_BUTTON } from '@/components/ui/action-row';
import { buttonClassName } from '@/components/ui/button';
import { CategoryIcon } from '@/components/ui/catalogue-icons';
import { READER_HOME } from '@/lib/routes';

export function DiscoverEnd({ surprise }: { surprise: ReactNode }) {
    return (
        <section className="discover-end">
            <div aria-hidden="true" className="flex flex-wrap justify-center">
                {MOODS.map((mood) => (
                    <span key={mood.id} className="discover-end-sticker" style={{ background: `var(--color-field-${mood.color})` }}>
                        <CategoryIcon id={mood.categories[0]} mood={mood.id} />
                    </span>
                ))}
            </div>
            <h2 className="type-headline">You’ve Reached the End</h2>
            <p className="text-ui text-ink-2">Nothing caught your eye? Press Surprise Me and we’ll pick something for you.</p>
            <div className="flex flex-wrap justify-center gap-3">
                <Link href={READER_HOME} className={buttonClassName('primary', ACTION_BUTTON)}>
                    Go to Your Front Page
                </Link>
                {surprise}
            </div>
        </section>
    );
}
