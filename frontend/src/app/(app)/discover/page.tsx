// Discover: the catalogue's feeds by mood, for signed-in readers. Its title is in the first HTML; the moods stream in once
// the reader is known. The shell draws no sidebar here (reader-shell.tsx): the list of categories has its place.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { AddFeedButton } from '../_components/add-feed';
import { DiscoverSkeleton } from './_components/discover-skeleton';
import { Moods } from './_components/moods';
import './discover.css';

export const metadata: Metadata = { title: 'Discover' };

export default function DiscoverPage() {
    return (
        <div className="discover flex">
            {/* As wide as the sidebar, so the feeds line up with the front page's list. */}
            <div className="w-sidebar flex-none max-lg:hidden" />
            <div className="min-w-0 flex-1">
                <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-12 max-lg:py-6">
                    <SectionSwitch className="-mt-3 mb-4" />
                    <header className="flex min-h-14 items-center justify-between gap-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-3.5">
                        <div>
                            <h1 tabIndex={-1} className="type-headline text-balance">
                                What Are You in the Mood For?
                            </h1>
                            <p className="text-ui text-pretty text-ink-2 max-sm:mt-1">Pick a mood and open any article. If you like the feed, press Follow.</p>
                        </div>
                        <AddFeedButton variant="secondary" className="flex-none whitespace-nowrap max-sm:justify-center max-sm:px-2" />
                    </header>
                    <div className="mt-4 rule-t max-lg:hidden" />
                    {/* The categories' room along the top below lg: a capsule, its padding and the line under it. */}
                    <div className="mt-3 h-[3.8125rem] max-sm:mt-2.5 lg:hidden" />
                    <Suspense fallback={<DiscoverSkeleton />}>
                        <Moods />
                    </Suspense>
                </div>
            </div>
        </div>
    );
}
