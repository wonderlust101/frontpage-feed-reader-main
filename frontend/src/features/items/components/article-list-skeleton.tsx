// "Sticker ghosts": a date heading over three rows of soft bars in the real row's shape, in the page's layout, while the
// first page loads.

import type { PageLayout } from '@frontpage/shared';
import type { ItemScope } from '../items-query';
import { CARD_ARTICLE, CARD_FEED_LINE, CARD_FOOT, CARD_ITEM, PICTURE_SUMMARY } from './article-card';
import { ROW_BODY_CELL, ROW_GRID, ROW_ACTIONS_CLEARANCE, ROW_TIME_CELL, ROW_TEXT_COLUMN, ROW_TIME_MID } from './article-row';
import { MEDIA_GRID, MEDIA_TIME_MID, PICTURE_CELL } from './media-row';
import { ReadDot } from './read-dot';

const GHOST_ROWS = [0, 1, 2];

// Soft bars, no shimmer; `ghost-bar` outlines them in forced colors, which drop fills.
const BAR = 'ghost-bar block rounded-tag bg-skeleton';

// A ghost title is two lines, as most real titles are, so the rows below don't jump when they arrive; then each card's
// picture box and summary lines at the real one's line height: a band's summary shows at every width, a picture card's
// only from 15em (E6).
export const GHOST_TITLE = 'type-title flex h-[2lh] flex-col justify-evenly';
const TITLE_LINES = ['w-11/12', 'w-2/5'];
// A List row from 48em gives its title the wide column, where most titles take one line (measured on The Verge and
// Hacker News at 1440): its ghost is one line there, so most rows land without moving up.
const LIST_GHOST_TITLE = 'type-title flex h-[2lh] flex-col justify-evenly @min-[48em]:h-[1lh]';
const LIST_TITLE_LINES = ['w-11/12', 'w-2/5 @min-[48em]:hidden'];

export const GHOST_CARD = {
    // A picture card's column is narrow, so its titles mostly run to three lines; its ghost holds three, so the row doesn't
    // grow when the cards land. A band's wide title keeps the row's two.
    picture: {
        box: 'ghost-bar block aspect-[3/2] rounded-control bg-skeleton',
        title: 'type-title flex h-[3lh] flex-col justify-evenly',
        titleLines: ['w-11/12', 'w-full', 'w-3/5'],
        summary: `${PICTURE_SUMMARY} flex h-[2lh] flex-col justify-evenly leading-[1.55]`,
        lines: ['w-11/12', 'w-2/3'],
    },
    band: {
        box: 'ghost-bar block aspect-[9/2] rounded-control bg-skeleton',
        title: GHOST_TITLE,
        titleLines: TITLE_LINES,
        summary: 'flex h-[5lh] flex-col justify-evenly leading-[1.55]',
        lines: ['w-11/12', 'w-full', 'w-5/6', 'w-3/4', 'w-2/3'],
    },
};

interface ArticleListSkeletonProps {
    scope?: ItemScope['kind'];
    layout: PageLayout;
    variant?: 'picture' | 'band';
    // The day stripe's colour, as the list will draw it (dayStripe); the soft placeholder fill until the page's is known.
    stripe?: string;
}

// A feed's page has no byline, a category's has the feed link only, and All items adds the category link. Media adds the
// picture's box; Cards draws picture cards, or band cards where the list already knows its feed is a text feed.
export function ArticleListSkeleton({ scope = 'all', layout, variant = 'picture', stripe = 'var(--color-skeleton)' }: ArticleListSkeletonProps) {
    const isMedia = layout === 'media';

    return (
        <div role="status" data-layout={layout} data-skeleton className="article-list">
            <span className="sr-only">Loading articles</span>
            <div aria-hidden="true">
                <div className="flex h-(--date-heading-h) items-end border-b-[3px] px-1 pb-2" style={{ borderBottomColor: stripe }}>
                    <span className="ghost-bar block h-5 w-40 rounded-tag bg-skeleton opacity-70" />
                </div>
                <div className="day-list @container">
                    {GHOST_ROWS.map((row) => layout === 'cards' ? <GhostCard key={row} scope={scope} variant={variant} /> : (
                        <div key={row} className={`${isMedia ? MEDIA_GRID : ROW_GRID} border-b border-rule-soft last:border-b-0`}>
                            {/* Each bar sits in a box as tall as the real line (the feed line grows to its sticker), so a ghost row matches
                                a real one at any density and text size. The time line is the real one's: a read dot's empty slot, which
                                sets its height, then the bar where the time starts. */}
                            <span className={`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE} ${isMedia ? MEDIA_TIME_MID : ROW_TIME_MID}`}>
                                <ReadDot isRead />
                                <span className="text-meta">
                                    <span className="ghost-bar inline-block h-2.5 w-10 rounded-tag bg-skeleton align-middle" />
                                </span>
                            </span>
                            {isMedia && (
                                <div className={PICTURE_CELL}>
                                    <span className="ghost-bar block aspect-[3/2] rounded-control bg-skeleton" />
                                </div>
                            )}
                            <div className={ROW_BODY_CELL}>
                                <div className={ROW_TEXT_COLUMN}>
                                    {isMedia ? <GhostTitle /> : <GhostTitle className={LIST_GHOST_TITLE} lines={LIST_TITLE_LINES} />}
                                    {/* A mid-width row's time leads its byline line (BylineTime); on a feed's page that time is the whole line. */}
                                    <span
                                        data-byline
                                        className={`mt-[calc(var(--density)*0.5rem)] min-h-[1lh] items-center gap-x-4 ${scope !== 'feed' ? 'flex' : isMedia ? 'hidden @min-[34em]:@max-[52em]:flex' : 'hidden @min-[34em]:@max-[48em]:flex'}`}
                                    >
                                        <span data-lead className={`${BAR} h-2.5 w-14 ${isMedia ? 'hidden @min-[34em]:@max-[52em]:block' : 'hidden @min-[34em]:@max-[48em]:block'}`} />
                                        {scope !== 'feed' && (
                                            <span className="flex items-center gap-2">
                                                <span className={`${BAR} size-[1.5em]`} />
                                                <span className={`${BAR} h-2.5 w-32`} />
                                            </span>
                                        )}
                                        {scope === 'all' && <span className={`${BAR} h-2.5 w-20`} />}
                                    </span>
                                    <span className="mt-[calc(var(--density)*0.625rem)] flex h-[2lh] flex-col justify-evenly leading-[1.55] in-data-[density=compact]:hidden">
                                        <span className={`${BAR} h-2.5 w-11/12`} />
                                        <span className={`${BAR} h-2.5 w-2/3`} />
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

// A ghost card in the real card's cells: the picture or band, the title line, the feed line (not on a feed's page), the
// summary and the foot.
function GhostCard({ scope, variant }: { scope: ItemScope['kind']; variant: 'picture' | 'band' }) {
    const ghost = GHOST_CARD[variant];

    return (
        <div data-variant={variant} className={CARD_ITEM}>
            <div className={CARD_ARTICLE}>
                <span className={ghost.box} />
                <GhostTitle className={ghost.title} lines={ghost.titleLines} />
                {scope !== 'feed' && (
                    <span data-byline className={CARD_FEED_LINE}>
                        <span className={`${BAR} size-[1.5em]`} />
                        <span className={`${BAR} mt-[calc(0.75em-0.3125rem)] h-2.5 w-24`} />
                    </span>
                )}
                {/* All items' cards name their category on a line of their own. */}
                {scope === 'all' && (
                    <span data-category className="flex h-[1lh] items-center">
                        <span className={`${BAR} h-2.5 w-20`} />
                    </span>
                )}
                <span className={ghost.summary}>
                    {ghost.lines.map((width) => (
                        <span key={width} className={`${BAR} h-2.5 ${width}`} />
                    ))}
                </span>
                <span className={CARD_FOOT}>
                    <ReadDot isRead />
                    <span className="ghost-bar inline-block h-2.5 w-10 rounded-tag bg-skeleton" />
                </span>
            </div>
        </div>
    );
}

function GhostTitle({ className = GHOST_TITLE, lines = TITLE_LINES }: { className?: string; lines?: string[] }) {
    return (
        <span className={className}>
            {lines.map((width) => (
                <span key={width} className={`${BAR} h-4 ${width}`} />
            ))}
        </span>
    );
}
