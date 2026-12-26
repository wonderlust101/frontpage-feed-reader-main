// Settings' home: a tile per section, as rows, or two across from 36em of room once there are two or more; one outlined
// link that rises onto the slab under a pointer, with a fixed description and a reserved line for the section's live status.

import type { ComponentType, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { ACCOUNT_PAGE, READING_PAGE, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import type { SettingsSection } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';
import { ReadingStatus } from './reading-status';
import { SubscriptionsStatus } from './subscriptions-status';

interface SectionTilesProps {
    sections: readonly SettingsSection[];
    // The Account tile's line, which needs the session: the page reads it.
    accountStatus?: ReactNode;
}

const STATUS: Partial<Record<string, ComponentType>> = { [SUBSCRIPTIONS_PAGE]: SubscriptionsStatus, [READING_PAGE]: ReadingStatus };

// Two across from 36em, below the room a 1024px screen leaves beside the open sidebar, so a tile keeps one shape whether
// the sidebar is open or closed there.
// One track no wider than the column, so a tile's long line wraps instead of widening the page.
const GRID = 'grid grid-cols-[minmax(0,1fr)] gap-4 @min-[36em]:grid-cols-2';

export function SectionTiles({ sections, accountStatus }: SectionTilesProps) {
    // One section is a row at every width: a lone card in a two-across grid would read as unfinished.
    const isGrid = sections.length > 1;

    return (
        <div className="@container">
            <ul className={isGrid ? GRID : 'grid grid-cols-[minmax(0,1fr)] gap-4'}>
                {sections.map((section) => {
                    const Status = STATUS[section.href];
                    // Ids from the path's last part, which never holds a space (aria-labelledby splits on them).
                    const id = section.href.slice(section.href.lastIndexOf('/') + 1);

                    return (
                        <li key={section.href}>
                            <HeadingLink
                                href={section.href}
                                aria-labelledby={`${id}-name`}
                                aria-describedby={`${id}-note ${id}-line`}
                                className="flex h-full items-start gap-4 rounded-panel border-[1.5px] border-control-edge bg-workspace px-5 py-4 transition-[translate,box-shadow,border-color] duration-150 ease-out pointer-fine:hover:-translate-x-px pointer-fine:hover:-translate-y-px pointer-fine:hover:border-ink pointer-fine:hover:shadow-slab pointer-fine:active:translate-0 pointer-fine:active:shadow-none motion-reduce:pointer-fine:hover:translate-0"
                            >
                                <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control border-[1.5px] border-control-edge bg-ground-2 text-ink shadow-slab">
                                    <Icon name={section.icon} />
                                </span>
                                <span className="flex min-w-0 flex-col">
                                    <span id={`${id}-name`} className="font-display text-title leading-tight font-bold">
                                        {section.label}
                                    </span>
                                    <span id={`${id}-note`} className="mt-1 text-ui text-ink-2">
                                        {section.description}
                                    </span>
                                    {/* Reserved even while empty, so the tile never changes height when the status lands: two lines
                                        where a tile is narrow enough for the status to wrap (three on the narrowest phones), one on a
                                        lone wide tile. */}
                                    <span
                                        id={`${id}-line`}
                                        data-tile-line
                                        className={`mt-1.5 block min-h-[2lh] text-meta text-muted [@container(width<=20rem)]:min-h-[3lh] ${isGrid ? '' : '@min-[36em]:min-h-lh'}`}
                                    >
                                        {Status && <Status />}
                                        {section.href === ACCOUNT_PAGE && accountStatus}
                                    </span>
                                </span>
                                <Icon name="next" className="ml-auto flex-none self-center text-ink-2" />
                            </HeadingLink>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
