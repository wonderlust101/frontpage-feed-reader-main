// Discover while its moods load: the first mood in the boxes its categories will stand in (keep in step with CategoryPanel,
// LeadStory and FeedCard), so little moves as they arrive.

import { MOODS } from '@frontpage/shared/catalogue';
import type { ReactNode } from 'react';
import { MoodOpener } from '@/features/discover/components/mood-section';

export function DiscoverSkeleton() {
    return (
        <div aria-busy="true" data-skeleton className="discover-moods">
            <p role="status" className="sr-only">
                Loading Discover
            </p>
            <div className="discover-mood">
                <MoodOpener mood={MOODS[0]} />
                <div aria-hidden="true">
                    <GhostPanel shape="cover" />
                    <GhostPanel shape="wide" />
                </div>
            </div>
        </div>
    );
}

function GhostPanel({ shape }: { shape: 'cover' | 'wide' }) {
    return (
        <div className="discover-panel" data-shape={shape} style={{ '--rows': 3, '--rows-in-pairs': 2 }}>
            <div className="discover-panel-head">
                <span className="discover-sticker" />
                <span className="h-5 w-40 rounded-full bg-skeleton" />
            </div>
            <div className="discover-first">
                <div className="discover-lead" data-photo>
                    <div className="discover-photo bg-skeleton" />
                    <GhostNote>
                        <Lines count={4} className="discover-summary" />
                    </GhostNote>
                </div>
                <GhostCard />
                <GhostCard />
            </div>
            <div className="discover-more">
                <GhostCard />
                <GhostCard />
            </div>
        </div>
    );
}

function GhostCard() {
    return (
        <div className="discover-card" data-photo>
            <div className="discover-photo bg-skeleton" />
            <GhostNote />
        </div>
    );
}

function GhostNote({ children }: { children?: ReactNode }) {
    return (
        <div className="discover-note">
            <div className="discover-feed">
                <span className="discover-square border-transparent bg-skeleton" />
                <span className="h-4 w-1/2 rounded-full bg-skeleton" />
            </div>
            <div className="discover-story">
                <Lines count={2} className="discover-title" />
                {children}
            </div>
            {/* The lead's other new stories, which only a wide page shows. */}
            {children && (
                <div className="discover-newest">
                    <Lines count={5} className="text-ui leading-[1.35]" />
                </div>
            )}
            <div className="discover-foot">
                <span className="discover-time" />
                <span className="discover-follow" />
            </div>
        </div>
    );
}

// As high as that many lines of the text it stands for, in its own type.
function Lines({ count, className }: { count: number; className: string }) {
    return <span className={`${className} rounded-toggle bg-skeleton whitespace-pre-line text-transparent`}>{Array.from({ length: count }, () => '\u00a0').join('\n')}</span>;
}
