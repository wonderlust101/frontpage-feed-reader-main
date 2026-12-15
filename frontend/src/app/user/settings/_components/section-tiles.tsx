// Settings' home: a tile per section, as rows, or two across from 36em of room once there are two or more; one outlined
// link that rises onto the slab under a pointer. Its line is the section's live status where it has one, else its description.

import type { ComponentType } from 'react';
import { Icon } from '@/components/ui/icon';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import type { SettingsSection } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';
import { SubscriptionsStatus } from './subscriptions-status';

const STATUS: Partial<Record<string, ComponentType<{ description: string }>>> = { [SUBSCRIPTIONS_PAGE]: SubscriptionsStatus };

// Two across from 36em, below the room a 1024px screen leaves beside the open sidebar, so a tile keeps one shape whether
// the sidebar is open or closed there.
const GRID = 'grid gap-4 @min-[36em]:grid-cols-2';
const CARD = '@min-[36em]:flex-col @min-[36em]:items-start @min-[36em]:gap-2.5 @min-[36em]:p-5';

export function SectionTiles({ sections }: { sections: readonly SettingsSection[] }) {
    // One section is a row at every width: a lone card in a two-across grid would read as unfinished.
    const isGrid = sections.length > 1;

    return (
        <div className="@container mt-8 max-w-3xl">
            <ul className={isGrid ? GRID : 'grid gap-4'}>
                {sections.map((section) => {
                    const Status = STATUS[section.href];
                    // Ids from the path's last part, which never holds a space (aria-labelledby splits on them).
                    const id = section.href.slice(section.href.lastIndexOf('/') + 1);

                    return (
                        <li key={section.href}>
                            <HeadingLink
                                href={section.href}
                                aria-labelledby={`${id}-name`}
                                aria-describedby={`${id}-note`}
                                className={`flex h-full items-center gap-4 rounded-panel border-[1.5px] border-control-edge bg-workspace p-4 transition-[translate,box-shadow,border-color] duration-150 ease-out ${isGrid ? CARD : ''} pointer-fine:hover:-translate-x-px pointer-fine:hover:-translate-y-px pointer-fine:hover:border-ink pointer-fine:hover:shadow-slab pointer-fine:active:translate-0 pointer-fine:active:shadow-none motion-reduce:pointer-fine:hover:translate-0`}
                            >
                                <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-ground-2">
                                    <Icon name={section.icon} />
                                </span>
                                <span className="flex min-w-0 flex-col gap-1">
                                    <span id={`${id}-name`} className="font-display text-title leading-tight font-bold">
                                        {section.label}
                                    </span>
                                    <span id={`${id}-note`} className="text-ui text-muted">
                                        {Status ? <Status description={section.description} /> : section.description}
                                    </span>
                                </span>
                            </HeadingLink>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
