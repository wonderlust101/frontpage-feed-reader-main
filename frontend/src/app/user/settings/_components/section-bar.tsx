'use client';

// Below lg, where the sidebar is a drawer: a bar under the header, held while the page scrolls. On Settings' home it
// holds the way back to reading ("← Back to Photos"); on a section's page, the way up to the home ("‹ Settings") and the
// section's name. It lets go where the header does (large text, short screens).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { use } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { Icon } from '@/components/ui/icon';
import { SETTINGS_HOME } from '@/lib/routes';
import { SettingsBackContext } from '../../_lib/settings-back';
import { settingsSectionAt } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';

const BAR_LINK = '-ml-3 flex min-h-11 min-w-0 items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6';

export function SectionBar() {
    const section = settingsSectionAt(usePathname());
    const back = use(SettingsBackContext);

    return (
        <div className="sticky top-(--shell-header-h) z-10 flex min-h-13 items-center justify-between gap-3 border-b border-edge bg-workspace px-gutter max-[20rem]:static lg:hidden [@media(max-height:24rem)]:static">
            {section ? (
                <>
                    <HeadingLink href={SETTINGS_HOME} className={`${BAR_LINK} flex-none`}>
                        <Icon name="parent" size="inline" />
                        Settings
                    </HeadingLink>
                    {/* The page's own heading names it for screen readers; this keeps the name in view once that scrolls away. */}
                    <span aria-hidden="true" className="min-w-0 truncate text-meta text-muted">
                        {section.label}
                    </span>
                </>
            ) : (
                // As the sidebar's: named and dotted like the page it returns to, a long name cut with "…" and whole in its tooltip.
                <Link href={back.href} title={`Back to ${back.label}`} className={BAR_LINK}>
                    <Icon name="back" size="inline" />
                    {back.color && <FieldDot color={back.color} />}
                    <span className="min-w-0 truncate">Back to {back.label}</span>
                </Link>
            )}
        </div>
    );
}
