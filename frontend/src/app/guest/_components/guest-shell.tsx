'use client';

// A client component because the row menu is a function; the page and the guest's links still render on the server.

import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import type { ShellCategory, ShellPreview, ShellView } from '@/components/app-shell/nav-entries';
import type { SearchSource } from '@/components/app-shell/search-results';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { GUEST_CATEGORIES, guestCategoryColor, guestCategoryHref } from '@/features/categories/guest-categories';
import { useGuestCategoryFields } from '@/features/categories/hooks/use-guest-category-fields';

type GuestShellProps = {
    sections: ShellView[];
    previews: ShellPreview[];
    sources: SearchSource[];
    account: ReactNode;
    headerEnd: ReactNode;
    children: ReactNode;
};

// The colors are CSS properties the guest's choices override, so their values never change.
const SHELL_CATEGORIES = GUEST_CATEGORIES.map((category) => ({
    href: guestCategoryHref(category.id),
    name: category.name,
    color: guestCategoryColor(category),
})) satisfies ShellCategory[];

export function GuestShell({ sections, previews, sources, account, headerEnd, children }: GuestShellProps) {
    const [fields, choose] = useGuestCategoryFields();
    // Made afresh each render: the list keeps a row, and its menu, until the row itself changes, and the menus show the
    // chosen fields.
    const categories = SHELL_CATEGORIES.map((row) => ({ ...row }));

    function rowMenu(shellCategory: ShellCategory) {
        const category = GUEST_CATEGORIES.find((entry) => guestCategoryHref(entry.id) === shellCategory.href);

        if (!category)
            return null;

        return <CategoryRowMenu category={{ name: category.name, fieldId: fields[category.id].id }} onRecolor={(fieldId) => choose(category.id, fieldId)} />;
    }

    return (
        <AppShell
            homeHref="/guest"
            sections={sections}
            previews={previews}
            categories={categories}
            sources={sources}
            account={account}
            headerEnd={headerEnd}
            rowMenu={rowMenu}
        >
            {children}
        </AppShell>
    );
}
