'use client';

// The signed-in shell. It waits for the reader's categories (streamed from the layout) and owns them from then on.
// Managing them happens in the sidebar itself: "+ New" opens a form at the top of the panel, Rename turns its row into
// the same form, and Delete asks first in a dialog, then offers Undo. A saved name shows "Saved" in its row for a moment.

import { UNCATEGORIZED, type CategoryColor, type CategoryListResponse } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import type { ShellCategory, ShellView } from '@/components/app-shell/nav-entries';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Toast } from '@/components/ui/toast';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';
import { CategoriesContext } from '@/features/categories/categories-context';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryForm } from '@/features/categories/components/category-form';
import { CategoryLoadError } from '@/features/categories/components/category-load-error';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { CreateCategoryForm, NewCategoryButton, type CreateDraft } from '@/features/categories/components/new-category';
import { focusCategoryRow } from '@/features/categories/focus-category-row';
import { useReaderCategories } from '@/features/categories/hooks/use-reader-categories';
import { leastUsedField, readerCategoryHref, readerShellCategories, type ReaderCategory } from '@/features/categories/reader-categories';

type ReaderShellProps = {
    // null when the API couldn't answer; the panel then offers a retry.
    categories: Promise<CategoryListResponse | null>;
    account: ReactNode;
    children: ReactNode;
};

// Kept here rather than in the layout: a server file can't read values exported from a client file.
const READER_SECTIONS = [{ href: ACCOUNT_HOME, label: 'Feed', icon: 'all-items' }] satisfies ShellView[];

// How long a saved row says so.
const SAVED_MS = 2_000;

const EMPTY_DRAFT: CreateDraft = { name: '', pickedField: null };

export function ReaderShell({ categories, account, children }: ReaderShellProps) {
    const store = useReaderCategories(use(categories));
    const router = useRouter();
    const pathname = usePathname();
    const { state, toast } = store;
    const [isCreating, setIsCreating] = useState(false);
    // The forms' drafts live here: the panel and the phone drawer each draw the open form, and resizing across them
    // must carry over what was typed.
    const [createDraft, setCreateDraft] = useState<CreateDraft>(EMPTY_DRAFT);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    const [deleting, setDeleting] = useState<ReaderCategory | null>(null);
    const [saved, setSaved] = useState<{ href: string; message: string } | null>(null);
    const savedTimer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(savedTimer.current), []);

    // On Uncategorized's own page its row stays in the list even with no feeds, so the page is marked as the current
    // place instead of nothing.
    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const shellState = state.uncategorized || !isOnUncategorized ? state : { ...state, uncategorized: { unread: 0 } };
    const shellCategories = readerShellCategories(shellState).map((entry) => (entry.href === saved?.href ? { ...entry, saved: true } : entry));

    function readerCategory(shellCategory: ShellCategory) {
        return state.categories.find((entry) => readerCategoryHref(entry.id) === shellCategory.href);
    }

    function showSaved(href: string, message: string) {
        window.clearTimeout(savedTimer.current);
        setSaved({ href, message });
        savedTimer.current = window.setTimeout(() => setSaved(null), SAVED_MS);
        focusCategoryRow(href);
    }

    async function create(name: string, color: CategoryColor | null) {
        const result = await store.create(name, color);

        if ('href' in result) {
            setIsCreating(false);
            setCreateDraft(EMPTY_DRAFT);
            showSaved(result.href, `Created ${name}.`);
        }

        return result;
    }

    function cancelCreate() {
        setIsCreating(false);
        setCreateDraft(EMPTY_DRAFT);
        // Back to "+ New", in the panel or the drawer, whichever is on screen.
        requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLElement>('[data-new-category]')).find((button) => button.checkVisibility())?.focus());
    }

    function renameForm(shellCategory: ShellCategory) {
        const category = readerCategory(shellCategory);

        if (!category || category.id !== renamingId)
            return null;

        async function save(name: string) {
            if (name === category?.name) {
                setRenamingId(null);
                focusCategoryRow(shellCategory.href);

                return undefined;
            }

            const problem = category && (await store.rename(category, name));

            if (!problem) {
                setRenamingId(null);
                showSaved(shellCategory.href, `Renamed to ${name}.`);
            }

            return problem;
        }

        return (
            <CategoryForm
                label="Rename"
                name={renameDraft}
                onNameChange={setRenameDraft}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={save}
                onCancel={() => {
                    setRenamingId(null);
                    focusCategoryRow(shellCategory.href);
                }}
            />
        );
    }

    function startRename(category: ReaderCategory) {
        setRenameDraft(category.name);
        setRenamingId(category.id);
    }

    function rowMenu(shellCategory: ShellCategory) {
        const category = readerCategory(shellCategory);

        // Uncategorized isn't a category the reader made, so it has no menu.
        if (!category)
            return null;

        return (
            <CategoryRowMenu
                category={{ name: category.name, fieldId: category.color ?? 'none' }}
                onRecolor={(fieldId) => void store.recolor(category, fieldId === 'none' ? null : fieldId)}
                onRename={() => startRename(category)}
                onDelete={() => setDeleting(category)}
            />
        );
    }

    function confirmDelete() {
        if (!deleting)
            return;

        const href = readerCategoryHref(deleting.id);
        const index = state.categories.findIndex((entry) => entry.id === deleting.id);
        const neighbor = state.categories[index + 1] ?? state.categories[index - 1];

        setDeleting(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        if (window.location.pathname === href)
            router.push(ACCOUNT_HOME);

        void store.remove(deleting);
        focusCategoryRow(...(neighbor ? [readerCategoryHref(neighbor.id)] : []), ACCOUNT_HOME);
    }

    function panelNotice() {
        if (state.status === 'error')
            return <CategoryLoadError onRetry={store.reload} />;

        if (state.categories.length > 0)
            return undefined;

        return <CategoriesEmpty />;
    }

    const suggestedField = leastUsedField(state.categories.map((category) => category.color));

    const form = (
        <>
            {isCreating && (
                <CreateCategoryForm
                    suggestedField={suggestedField}
                    draft={createDraft}
                    onDraftChange={setCreateDraft}
                    onCreate={create}
                    onCancel={cancelCreate}
                />
            )}
            <p role="status" className="sr-only">
                {saved?.message}
            </p>
        </>
    );

    return (
        <CategoriesContext value={state.categories}>
            <AppShell
                homeHref={ACCOUNT_HOME}
                sections={READER_SECTIONS}
                categories={shellCategories}
                account={account}
                headerEnd={<HeaderAccount account={account} />}
                rowMenu={rowMenu}
                panel={{
                    action: <NewCategoryButton expanded={isCreating} onClick={() => (isCreating ? cancelCreate() : setIsCreating(true))} />,
                    form,
                    notice: panelNotice(),
                    rowEditor: renameForm,
                    onRowRename: (shellCategory) => {
                        const category = readerCategory(shellCategory);

                        if (category)
                            startRename(category);
                    },
                    hasItems: state.itemTotal > 0,
                }}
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
                            windowMs={toast.windowMs}
                        >
                            {toast.message}
                        </Toast>
                    )
                }
            >
                {children}
            </AppShell>
            <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.name ?? ''}?`} confirmLabel="Delete category" onConfirm={confirmDelete} onCancel={() => setDeleting(null)}>
                Any feeds in it move to Uncategorized, and their articles stay.
            </ConfirmDialog>
        </CategoriesContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /user/c/[id].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <AppShell
            homeHref={ACCOUNT_HOME}
            sections={READER_SECTIONS}
            account={account}
            headerEnd={<HeaderAccount account={account} />}
            markPlace={false}
            panel={{ action: <NewCategoryButton disabled />, notice: <CategoryRowsSkeleton /> }}
        >
            {null}
        </AppShell>
    );
}

// The account sits at the header's end from lg up; below it, only in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex max-lg:hidden">{account}</div>;
}
