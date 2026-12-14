// Settings' home: one tile per section, two across where there is room (from ~40em) and rows below that. Each tile is
// one link, outlined because it can be pressed; under a pointer it fills with ground-2 and its edge turns ink, as an outlined button does.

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
                            className="flex h-full items-center gap-4 rounded-panel border-[1.5px] border-control-edge bg-workspace p-4 transition-[background-color,border-color] duration-150 @min-[40em]:flex-col @min-[40em]:items-start @min-[40em]:gap-2.5 @min-[40em]:p-5 pointer-fine:hover:border-ink pointer-fine:hover:bg-ground-2"
                        >
                            <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-ground-2">
                                <Icon name={section.icon} />
                            </span>
                            <span className="flex min-w-0 flex-col gap-1">
                                <span className="font-display text-title leading-tight font-bold">{section.label}</span>
                                <span className="text-ui text-muted">{section.description}</span>
                            </span>
                        </HeadingLink>
                    </li>
                ))}
            </ul>
        </div>
    );
}
