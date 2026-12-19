'use client';

// A client component because the row menu is a function; the page and the guest's links still render on the server.

import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { ShellCategoryList } from '@/components/app-shell/category-list/category-list';
import type { ShellCategory, ShellPreview, ShellView } from '@/components/app-shell/nav-entries';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { GUEST_CATEGORIES, guestCategoryColor } from '@/features/categories/guest-categories';
import { NO_FIELD } from '@/features/categories/fields';
import { useGuestCategoryFields } from '@/features/categories/hooks/use-guest-category-fields';
import { READER_HOME, readerCategoryHref } from '@/lib/routes';

interface GuestShellProps {
    sections: ShellView[];
    previews: ShellPreview[];
    sources: SearchSource[];
    account: ReactNode;
    headerEnd: ReactNode;
    children: ReactNode;
}

// The colors are CSS properties the guest's choices override, so this list never changes.
const SHELL_CATEGORIES = GUEST_CATEGORIES.map((category) => ({
    href: readerCategoryHref(category.id),
    name: category.name,
    color: guestCategoryColor(category),
})) satisfies ShellCategory[];

export function GuestShell({ sections, previews, sources, account, headerEnd, children }: GuestShellProps) {
    const [fields, choose] = useGuestCategoryFields();

    function rowMenu(shellCategory: ShellCategory) {
        const category = GUEST_CATEGORIES.find((entry) => readerCategoryHref(entry.id) === shellCategory.href);

        if (!category)
            return null;

        const fieldId = (fields[category.id] ?? NO_FIELD).id;

        return <CategoryRowMenu category={{ name: category.name, fieldId }} onRecolor={(chosen) => choose(category.id, chosen)} />;
    }

    return (
        <AppShell
            homeHref={READER_HOME}
            sections={sections}
            previews={previews}
            categories={SHELL_CATEGORIES}
            sources={sources}
            account={account}
            headerEnd={headerEnd}
            nav={<ShellCategoryList rowMenu={rowMenu} />}
        >
            {children}
        </AppShell>
    );
}
