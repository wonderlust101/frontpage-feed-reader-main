// The front page of a reader who follows nothing: back to the welcome's moods, or into Discover by one of them, or a site of
// their own. From 1600 px the moods have the welcome's photos, without a headline, so none seems to belong to a story.

import { CATALOGUE, MOODS } from '@frontpage/shared/catalogue';
import type { Route } from 'next';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { MoodSticker } from '@/features/welcome/components/mood-sticker';
import { MoodPhotos } from '@/features/welcome/components/mood-tiles';
import { DISCOVER_PAGE, WELCOME_PAGE } from '@/lib/routes';
import { AddFeedButton } from './add-feed';
import './no-feeds.css';

export function NoFeeds() {
    return (
        <div className="pt-3">
            <h2 className="type-state-page text-balance">Nothing to Read Yet</h2>
            <p className="mt-2 text-ui text-ink-2">Pick a few moods, and we’ll fill it for you.</p>
            <Link href={WELCOME_PAGE} className={buttonClassName('primary', 'mt-4 justify-center max-sm:min-h-12 max-sm:w-full')}>
                Pick My Moods
            </Link>
            <h3 className="type-title mt-8">Or Look Around on Discover</h3>
            {/* The role is spelled out: Safari drops it from a list without bullets. */}
            <ul role="list" className="no-feeds-moods">
                {MOODS.map((mood) => (
                    <li key={mood.id}>
                        <Link href={`${DISCOVER_PAGE}#${mood.categories[0]}` as Route} className="no-feeds-mood" style={{ '--mood': `var(--color-field-${mood.color})` }}>
                            <MoodSticker mood={mood.id} />
                            <span className="min-w-0 flex-1">
                                <strong className="no-feeds-name">{mood.name}</strong>
                                <span className="block text-meta text-ink-2">
                                    {mood.categories.map((id) => CATALOGUE.find((category) => category.id === id)?.name).join(', ')}
                                </span>
                            </span>
                            <Icon name="forward" size="inline" className="flex-none text-ink-2" />
                            <MoodPhotos categories={mood.categories} loading="lazy" />
                        </Link>
                    </li>
                ))}
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
                <p className="text-ui text-ink-2">Already have a site in mind?</p>
                <AddFeedButton variant="secondary" className="justify-center max-sm:w-full" />
            </div>
        </div>
    );
}
