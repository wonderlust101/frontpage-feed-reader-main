'use client';

// Settings takes over the sidebar (and the drawer): the way back to the page the reader came from, then Settings (its
// home) and its pages as rows. The header, toast and the reader's data stay as they are, so nothing reloads on the way.

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/icon';
import { FieldDot, NavRow } from '../nav-row';

interface SettingsNavProps {
    // The reader page to go back to; `color` draws its category's dot (none for All Items and Uncategorized).
    back: { href: Route; label: string; color: string | null };
    homeHref: Route;
    pages: readonly { href: Route; label: string; icon: IconName }[];
}

export function SettingsNav({ back, homeHref, pages }: SettingsNavProps) {
    const pathname = usePathname();

    return (
        <nav aria-label="Settings pages" className="flex flex-col">
            {/* A long name is cut with "…"; the tooltip keeps it whole (the Whole Name Rule). */}
            <Link href={back.href} title={`Back to ${back.label}`} className="flex min-h-11 w-fit max-w-full items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6 lg:min-h-10">
                <Icon name="back" size="inline" />
                {back.color && <FieldDot color={back.color} />}
                <span className="min-w-0 truncate">Back to {back.label}</span>
            </Link>
            {/* A link to the home, underlined faintly at rest so it reads as one; on the home, the current place, a Lemon
                underline marks it, as the Lemon wash marks a current row. */}
            <h2 className="px-3 py-0.5 font-display text-title leading-none font-bold tracking-[-0.02em]">
                <Link
                    href={homeHref}
                    aria-current={pathname === homeHref ? 'page' : undefined}
                    className="-mx-1 inline-flex min-h-11 items-center rounded-toggle px-1 underline decoration-ink/25 decoration-1 underline-offset-4 hover:decoration-ink hover:decoration-2 aria-[current=page]:decoration-field-lemon aria-[current=page]:decoration-4 lg:min-h-10"
                >
                    Settings
                </Link>
            </h2>
            <ul className="flex flex-col gap-0.5">
                {pages.map((page) => (
                    <li key={page.href}>
                        <NavRow
                            href={page.href}
                            label={page.label}
                            lead={<Icon name={page.icon} size="text" />}
                            color="var(--color-field-lemon)"
                            isCurrent={pathname === page.href || pathname.startsWith(`${page.href}/`)}
                        />
                    </li>
                ))}
            </ul>
        </nav>
    );
}
