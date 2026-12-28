'use client';

// The header's tabs on a page below lg, where the header has no room for them: the same places, side by side. Nothing for
// a visitor with one section.

import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { showsSectionTabs } from './nav-entries';
import { useShell } from './shell-context';

export function SectionSwitch({ className = '' }: { className?: string }) {
    const { sections, place } = useShell();

    if (!showsSectionTabs(sections))
        return null;

    return (
        <nav aria-label="Sections" className={`flex flex-wrap gap-1 rounded-control border border-edge bg-panel p-1 lg:hidden ${className}`}>
            {sections.map((section) => {
                const isCurrent = section.href === place.section;
                const stateClasses = isCurrent
                    ? 'bg-workspace font-bold text-ink shadow-[inset_0_0_0_1px_var(--color-control-edge)] forced-colors:outline-1 forced-colors:outline-[CanvasText]'
                    : 'font-medium text-ink-2';

                return (
                    <Link
                        key={section.label}
                        href={section.href}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`relative flex min-h-11 flex-1 items-center justify-center gap-2 rounded-toggle text-ui ${stateClasses}`}
                    >
                        <Icon name={section.icon} size="inline" />
                        {section.label}
                        {section.sticker}
                    </Link>
                );
            })}
        </nav>
    );
}
