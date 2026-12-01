'use client';

// Settings takes over the sidebar (and the drawer): a way back to reading, then the Settings pages as rows. The header,
// toast and the reader's data stay as they are, so nothing reloads on the way in or out.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { VIEW_COLOR } from './nav-entries';
import { NavRow } from './nav-row';

type SettingsNavProps = {
    backHref: string;
    pages: { href: string; label: string; icon: IconName }[];
    // What else will join the list, said once under it.
    note?: string;
};

export function SettingsNav({ backHref, pages, note }: SettingsNavProps) {
    const pathname = usePathname();
    const headingId = useId();

    return (
        <nav aria-labelledby={headingId} className="flex flex-col">
            <Link href={backHref} className="flex min-h-11 w-fit items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6 lg:min-h-10">
                <Icon name="back" size="inline" />
                Back to reading
            </Link>
            <h2 id={headingId} className="px-3 pt-3 pb-3 font-display text-title leading-none font-bold tracking-[-0.02em]">
                Settings
            </h2>
            <ul className="flex flex-col gap-0.5">
                {pages.map((page) => (
                    <li key={page.href}>
                        <NavRow
                            href={page.href}
                            label={page.label}
                            lead={<Icon name={page.icon} />}
                            color={VIEW_COLOR}
                            isCurrent={pathname === page.href || pathname.startsWith(`${page.href}/`)}
                        />
                    </li>
                ))}
            </ul>
            {note && <p className="mt-4 px-3 text-meta text-ink-2">{note}</p>}
        </nav>
    );
}
