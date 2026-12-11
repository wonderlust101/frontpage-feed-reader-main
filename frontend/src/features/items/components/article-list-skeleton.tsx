// "Sticker ghosts": a date heading over three rows of soft bars in the real row's shape, while the first page loads.

import type { ItemScope } from '../items-query';
import { ROW_BODY_CELL, ROW_BODY_GRID, ROW_BYLINE_COLUMN, ROW_BYLINE_PLACE, ROW_GRID, ROW_ACTIONS_CLEARANCE, ROW_TIME_CELL } from './article-row';

const GHOST_ROWS = [0, 1, 2];

// Soft bars, no shimmer; `ghost-bar` outlines them in forced colors, which drop fills.
const BAR = 'ghost-bar block rounded-tag bg-skeleton';

// A feed's page has no byline, a category's has the feed line only, and All items adds the category line.
export function ArticleListSkeleton({ scope = 'all' }: { scope?: ItemScope['kind'] }) {
    return (
        <div role="status">
            <span className="sr-only">Loading articles</span>
            <div aria-hidden="true">
                <div className="flex h-(--date-heading-h) items-end border-b-[3px] border-fill-edge px-3 pb-2">
                    <span className="ghost-bar block h-5 w-40 rounded-tag bg-skeleton opacity-70" />
                </div>
                <div className="@container">
                    {GHOST_ROWS.map((row) => (
                        <div key={row} className={`${ROW_GRID} ${ROW_BYLINE_COLUMN} border-b border-rule-soft last:border-b-0`}>
                            {/* Each bar sits in a box as tall as the real line (the feed line grows to its sticker), so a ghost row matches
                                a real one at any density and text size. */}
                            <span className={`${ROW_TIME_CELL} ${ROW_ACTIONS_CLEARANCE}`}>
                                <span className="flex h-[1lh] items-center text-meta">
                                    <span className={`${BAR} h-2.5 w-10`} />
                                </span>
                            </span>
                            <div className={`${ROW_BODY_CELL} ${ROW_BODY_GRID}`}>
                                <span className="col-start-1 type-title flex h-[1lh] items-center">
                                    <span className={`${BAR} h-4 w-3/5`} />
                                </span>
                                {scope !== 'feed' && (
                                    <span data-byline className={`mt-[calc(var(--density)*0.5rem)] flex flex-col gap-y-1 ${ROW_BYLINE_PLACE}`}>
                                        <span className="flex min-h-[1lh] items-center gap-2 text-meta">
                                            <span className={`${BAR} size-[1.5em]`} />
                                            <span className={`${BAR} h-2.5 w-3/5`} />
                                        </span>
                                        {scope === 'all' && (
                                            <span className="flex h-[1lh] items-center text-meta">
                                                <span className={`${BAR} h-2.5 w-1/3`} />
                                            </span>
                                        )}
                                    </span>
                                )}
                                <span className="col-start-1 mt-[calc(var(--density)*0.625rem)] flex h-[2lh] flex-col justify-evenly text-meta leading-[1.55] in-data-[density=compact]:hidden">
                                    <span className={`${BAR} h-2.5 w-11/12 max-w-measure`} />
                                    <span className={`${BAR} h-2.5 w-2/3 max-w-[26em]`} />
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
