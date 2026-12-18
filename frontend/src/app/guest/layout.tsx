// The app shell for guests. It reads nothing per request, so guest pages stay static.

import type { Metadata } from 'next';
import type { ShellView } from '@/components/app-shell/nav-entries';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import { ACCOUNT_FEATURE_VIEWS } from '@/features/auth/account-features';
import { GuestActions } from '@/features/auth/components/guest-actions';
import { GuestRow } from '@/features/auth/components/guest-row';
import { GUEST_CATEGORIES } from '@/features/categories/guest-categories';
import { guestCategoryHref } from '@/lib/routes';
import { GuestShell } from './_components/guest-shell';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const GUEST_SECTIONS = [{ href: '/guest', label: 'Feed', icon: 'all-items' }] satisfies ShellView[];

const GUEST_SOURCES = GUEST_CATEGORIES.flatMap((category) => {
    const href = guestCategoryHref(category.id);

    return category.sources.map((source) => ({ href, name: source, detail: category.name, categoryHref: href }));
}) satisfies SearchSource[];

export default function GuestLayout({ children }: LayoutProps<'/guest'>) {
    return (
        <GuestShell sections={GUEST_SECTIONS} previews={ACCOUNT_FEATURE_VIEWS} sources={GUEST_SOURCES} account={<GuestRow />} headerEnd={<GuestActions />}>
            {children}
        </GuestShell>
    );
}
