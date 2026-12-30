// Discover: the catalogue's feeds by mood, for signed-in readers. Its title is in the first HTML; the moods stream in once
// the reader is known. The shell draws no sidebar here (reader-shell.tsx): the list of categories stands in its place.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { AddFeedButton } from '../_components/add-feed';
import { CapsuleStrip } from './_components/capsule-strip';
import { CategoryStops } from './_components/category-stops';
import { DiscoverSkeleton } from './_components/discover-skeleton';
import { Moods } from './_components/moods';
import { Stops } from './_components/stops';
import { SurpriseMe } from './_components/surprise-me';
import { EVERY_STOP } from './_lib/stops';
import './discover.css';

export const metadata: Metadata = { title: 'Discover' };

// The two share a phone's row.
const HEADER_BUTTON = 'whitespace-nowrap max-sm:flex-1 max-sm:justify-center max-sm:px-2';

export default function DiscoverPage() {
    return (
        <div className="discover flex">
            {/* As wide as the sidebar, so the feeds line up with the front page's list. */}
            <div className="discover-stops w-sidebar flex-none max-lg:hidden">
                <Suspense fallback={<CategoryStops moods={EVERY_STOP} />}>
                    <Stops List={CategoryStops} />
                </Suspense>
            </div>
            {/* Skip to Content leads here (reader-shell.tsx), past the list. */}
            <div id="discover-content" tabIndex={-1} className="min-w-0 flex-1">
                <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-12 max-lg:py-6">
                    <SectionSwitch className="-mt-3 mb-4" />
                    {/* Side by side while the title keeps 12em, which large text may not leave it. */}
                    <header className="flex min-h-14 items-center justify-between gap-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-3.5 sm:flex-wrap">
                        <div className="sm:flex-[1_1_12em]">
                            <h1 tabIndex={-1} className="type-headline text-balance">
                                What Are You in the Mood For?
                            </h1>
                            <p className="text-ui text-pretty text-ink-2 max-sm:mt-1">Pick a category and open any article. If you like the feed, press Follow.</p>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                            <AddFeedButton variant="secondary" className={HEADER_BUTTON} />
                            <SurpriseMe className={HEADER_BUTTON} />
                        </div>
                    </header>
                    <div className="mt-4 rule-t max-lg:hidden" />
                    <Suspense fallback={<CapsuleStrip moods={EVERY_STOP} />}>
                        <Stops List={CapsuleStrip} />
                    </Suspense>
                    <Suspense fallback={<DiscoverSkeleton />}>
                        <Moods />
                    </Suspense>
                </div>
            </div>
        </div>
    );
}
