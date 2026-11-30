'use client';

// The signed-in shell. It waits for the reader's categories (streamed from the layout) and owns them from then on:
// the row menus, "+ New", the panel's states and the toast all go through one store.

import { UNCATEGORIZED, type CategoryListResponse } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { use, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import type { ShellCategory, ShellView } from '@/components/app-shell/nav-entries';
import { Toast } from '@/components/ui/toast';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';
import { CategoriesContext } from '@/features/categories/categories-context';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryLoadError } from '@/features/categories/components/category-load-error';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { CreateCategoryButtonPlaceholder, CreateCategoryCard } from '@/features/categories/components/create-category-card';
import { useReaderCategories } from '@/features/categories/hooks/use-reader-categories';
import { leastUsedField, readerCategoryHref, readerShellCategories } from '@/features/categories/reader-categories';

type ReaderShellProps = {
    // null when the API couldn't answer; the panel then offers a retry.
    categories: Promise<CategoryListResponse | null>;
    account: ReactNode;
    children: ReactNode;
};

// Kept here rather than in the layout: a server file can't read values exported from a client file.
const READER_VIEWS = [{ href: ACCOUNT_HOME, label: 'All items', icon: 'all-items' }] satisfies ShellView[];

export function ReaderShell({ categories, account, children }: ReaderShellProps) {
    const store = useReaderCategories(use(categories));
    const router = useRouter();
    const pathname = usePathname();
    const { state, toast } = store;
    // On Uncategorized's own page its row stays in the list even with no feeds, so the page is marked as the current
    // place instead of nothing.
    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const shellState = state.uncategorized || !isOnUncategorized ? state : { ...state, uncategorized: { unread: 0 } };

    function rowMenu(shellCategory: ShellCategory) {
        const category = state.categories.find((entry) => readerCategoryHref(entry.id) === shellCategory.href);

        // Uncategorized isn't a category the reader made, so it has no menu.
        if (!category)
            return null;

        return (
            <CategoryRowMenu
                category={{ name: category.name, fieldId: category.color ?? 'none' }}
                onRecolor={(fieldId) => void store.recolor(category, fieldId === 'none' ? null : fieldId)}
                onRename={(name) => store.rename(category, name)}
                onRenameError={(problem, name) => store.showRenameError(category, problem, name)}
                onDelete={() => {
                    // Its page would show a category that no longer exists; home still lists its feeds' items.
                    if (window.location.pathname === shellCategory.href)
                        router.push(ACCOUNT_HOME);

                    void store.remove(category);
                }}
            />
        );
    }

    function panelNotice() {
        if (state.status === 'error')
            return <CategoryLoadError onRetry={store.reload} />;

        if (state.categories.length > 0)
            return undefined;

        return <CategoriesEmpty />;
    }

    const suggestedField = leastUsedField(state.categories.map((category) => category.color));
    const createCard = <CreateCategoryCard suggestedField={suggestedField} onCreate={store.create} />;

    return (
        <CategoriesContext value={state.categories}>
            <AppShell
                homeHref={ACCOUNT_HOME}
                views={READER_VIEWS}
                categories={readerShellCategories(shellState)}
                account={account}
                rowMenu={rowMenu}
                panel={{ action: createCard, notice: panelNotice(), hasItems: state.itemTotal > 0 }}
                toast={
                    toast && (
                        <Toast
                            key={toast.id}
                            tone={toast.tone}
                            icon={toast.icon}
                            lead={toast.lead}
                            onUndo={toast.onUndo}
                            onRetry={toast.onRetry}
                            onDismiss={store.dismissToast}
                        >
                            {toast.message}
                        </Toast>
                    )
                }
            >
                {children}
            </AppShell>
        </CategoriesContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /user/c/[id].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <AppShell
            homeHref={ACCOUNT_HOME}
            views={READER_VIEWS}
            account={account}
            markPlace={false}
            panel={{ action: <CreateCategoryButtonPlaceholder />, notice: <CategoryRowsSkeleton /> }}
        >
            {null}
        </AppShell>
    );
}
