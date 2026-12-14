// Settings' home: one tile per section, two across where there is room (from ~40em) and rows below that. Each tile is
// one link, outlined because it can be pressed, rising onto the slab under a pointer and sinking back when pressed.

import { Icon } from '@/components/ui/icon';
import type { SettingsSection } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';

export function SectionTiles({ sections }: { sections: readonly SettingsSection[] }) {
    return (
        <div className="@container mt-8 max-w-3xl">
            <ul className="grid gap-4 @min-[40em]:grid-cols-2">
                {sections.map((section) => (
                    <li key={section.href}>
                        <HeadingLink
                            href={section.href}
                            aria-labelledby={`${section.label}-name`}
                            aria-describedby={`${section.label}-note`}
                            className="flex h-full items-center gap-4 rounded-panel border-[1.5px] border-control-edge bg-workspace p-4 transition-[translate,box-shadow] duration-150 @min-[40em]:flex-col @min-[40em]:items-start @min-[40em]:gap-2.5 @min-[40em]:p-5 pointer-fine:hover:-translate-x-px pointer-fine:hover:-translate-y-px pointer-fine:hover:shadow-slab pointer-fine:active:translate-0 pointer-fine:active:shadow-none motion-reduce:translate-0"
                        >
                            <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-ground-2">
                                <Icon name={section.icon} />
                            </span>
                            <span className="flex min-w-0 flex-col gap-1">
                                <span id={`${section.label}-name`} className="font-display text-title leading-tight font-bold">
                                    {section.label}
                                </span>
                                <span id={`${section.label}-note`} className="text-ui text-muted">
                                    {section.description}
                                </span>
                            </span>
                        </HeadingLink>
                    </li>
                ))}
            </ul>
        </div>
    );
}
