'use client';

// Below lg, where the sidebar is a drawer: a bar under the header on each section's page with the way back to Settings'
// home and the section's name, held while the page scrolls. It lets go where the header does (large text, short screens).

import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { SETTINGS_HOME } from '@/lib/routes';
import { settingsSectionAt } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';

export function SectionBar() {
    const section = settingsSectionAt(usePathname());

    if (!section)
        return null;

    return (
        <div className="sticky top-(--shell-header-h) z-10 flex min-h-13 items-center justify-between gap-3 border-b border-edge bg-workspace px-gutter max-[20rem]:static lg:hidden [@media(max-height:24rem)]:static">
            <HeadingLink href={SETTINGS_HOME} className="-ml-3 flex min-h-11 flex-none items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6">
                <Icon name="back" size="inline" />
                Settings
            </HeadingLink>
            {/* The page's own heading names it for screen readers; this keeps the name in view once that scrolls away. */}
            <span aria-hidden="true" className="min-w-0 truncate text-meta text-muted">
                {section.label}
            </span>
        </div>
    );
}
