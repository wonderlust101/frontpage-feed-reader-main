// "Sticker ghosts": a date heading over three rows of soft bars in the real row's shape, while the first page loads.

import type { ItemScope } from '../items-query';
import { ROW_BODY_CELL, ROW_GRID, ROW_ACTIONS_CLEARANCE, ROW_TIME_CELL, ROW_TEXT_COLUMN } from './article-row';
import { ReadDot } from './read-dot';

const GHOST_ROWS = [0, 1, 2];

// Soft bars, no shimmer; `ghost-bar` outlines them in forced colors, which drop fills.
const BAR = 'ghost-bar block rounded-tag bg-skeleton';

// A feed's page has no byline, a category's has the feed link only, and All items adds the category link.
export function ArticleListSkeleton({ scope = 'all' }: { scope?: ItemScope['kind'] }) {
    return (
        <div role="status">
            <span className="sr-only">Loading articles</span>
            <div aria-hidden="true">
                <div className="flex h-(--date-heading-h) items-end border-b-[3px] border-skeleton px-1 pb-2">
                    <span className="ghost-bar block h-5 w-40 rounded-tag bg-skeleton opacity-70" />
                </div>
                <div className="@container">
                    {GHOST_ROWS.map((row) => (
                        <div key={row} className={`${ROW_GRID} border-b border-rule-soft last:border-b-0`}>
                            {/* Each bar sits in a box as tall as the real line (the feed line grows to its sticker), so a ghost row matches
                                a real one at any density and text size. The time line is the real one's: a read dot's empty slot, which
                                sets its height, then the bar where the time starts. */}
                            <span className={`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE}`}>
                                <ReadDot isRead />
                                <span className="text-meta">
                                    <span className="ghost-bar inline-block h-2.5 w-10 rounded-tag bg-skeleton align-middle" />
                                </span>
                            </span>
                            <div className={ROW_BODY_CELL}>
                                <div className={ROW_TEXT_COLUMN}>
                                    <span className="type-title flex h-[1lh] items-center">
                                        <span className={`${BAR} h-4 w-3/5`} />
                                    </span>
                                    {scope !== 'feed' && (
                                        <span data-byline className="mt-[calc(var(--density)*0.5rem)] flex min-h-[1lh] items-center gap-x-4">
                                            <span className="flex items-center gap-2">
                                                <span className={`${BAR} size-[1.5em]`} />
                                                <span className={`${BAR} h-2.5 w-32`} />
                                            </span>
                                            {scope === 'all' && <span className={`${BAR} h-2.5 w-20`} />}
                                        </span>
                                    )}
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
