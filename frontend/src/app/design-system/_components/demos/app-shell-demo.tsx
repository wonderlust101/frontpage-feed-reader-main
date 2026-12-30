'use client';

// The app shell at specimen scale, built from the real shell's parts with sample data. The Feed section and one
// category link to this page, so the matcher marks them current.

import type { CategoryColor } from '@frontpage/shared';
import type { Route } from 'next';
import { useState } from 'react';
import { rowKey } from '@/components/app-shell/arrange/arrange-kit';
import type { ShellCategory, ShellView } from '@/components/app-shell/nav-entries';
import type { SearchResults } from '@/components/app-shell/search/search-results';
import { ShellCategoryList, type ShellCategoryListProps } from '@/components/app-shell/category-list/category-list';
import { ShellPathname, ShellProvider } from '@/components/app-shell/shell-context';
import { ShellDrawer } from '@/components/app-shell/sidebar/shell-drawer';
import { ShellHeader } from '@/components/app-shell/shell-header';
import { ShellNav } from '@/components/app-shell/sidebar/shell-nav';
import { ShellSidebar } from '@/components/app-shell/sidebar/shell-sidebar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { Toast } from '@/components/feedback/toast';
import { ACCOUNT_FEATURE_VIEWS } from '@/features/auth/account-features';
import { AccountMenu } from '@/features/auth/components/account-menu';
import { GuestActions } from '@/features/auth/components/guest-actions';
import { GuestRow } from '@/features/auth/components/guest-row';
import { categoryColor } from '@/features/categories/category-field-vars';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { CategoryRowEditor } from '@/features/categories/components/category-row-editor';
import { CreateCategoryForm, NewCategoryButton } from '@/features/categories/components/new-category';
import { isNameTaken, leastUsedField, type CreateDraft } from '@/features/categories/reader-categories';
import { BRAND_FIELD, categoryFieldById, fieldOrNone, NO_FIELD, type FieldId } from '@/features/categories/fields';
import { useGuestCategoryFields } from '@/features/categories/hooks/use-guest-category-fields';
import { HOME_KEYWORDS, HOME_NAME } from '@/lib/home-name';
import { deleteCategory, updateCategory, type Library, type LibraryCategory } from '../../_data/demo-library';
import { CATEGORIES, getCategory, READER_CATEGORIES, SAMPLE_ITEMS, SAMPLE_READER } from '../../_data/sample-data';
import { SampleFolders } from '../sample-item-row';

type DemoMode = 'reader' | 'guest';

interface DemoToast { icon: IconName; lead: string; name?: string; message: string; undo: Library }

// `as const` keeps the literal type in the objects below, where typedRoutes checks it.
const THIS_PAGE = '/design-system' as const;

const PANEL_ID = 'demo-categories';

const MODE_OPTIONS = [
    { value: 'reader', label: 'Signed in' },
    { value: 'guest', label: 'Guest' },
] as const satisfies readonly { value: DemoMode; label: string }[];

const UNREAD_COUNTS = [12, 8, 5, 3, 9, 0, 4, 2, 140];

const SECTIONS = [{ href: THIS_PAGE, label: HOME_NAME, icon: 'all-items', keywords: HOME_KEYWORDS }] satisfies ShellView[];

// The category the signed-in shell is open on.
const OPEN_SAMPLE = getCategory('programming');
const OPEN_CATEGORY = `category-${CATEGORIES.indexOf(OPEN_SAMPLE)}`;

// Drawn, and no more: the real one would sign out whoever is looking at this page.
const STILL_SIGN_OUT = (
    <Button variant="quiet">
        <Icon name="sign-out" />
        Sign Out
    </Button>
);

// Reader category i is named after sample category i and takes its feeds, so search can scope a reader row to it.
const READER_SAMPLES = READER_CATEGORIES.map((category, index) => ({ id: `category-${index}`, category, sample: CATEGORIES[index] }));

const START_LIBRARY: Library = {
    categories: READER_SAMPLES.map(({ id, category, sample }) => ({
        id,
        name: category.name,
        fieldId: category.field.id,
        feeds: [...(sample?.sources ?? [])],
    })),
    uncategorized: [],
};

const COUNT_BY_ID = new Map(START_LIBRARY.categories.map((category, index) => [category.id, UNREAD_COUNTS[index]]));

const SAMPLE_BY_HREF = new Map<string, string>([
    ...CATEGORIES.map((category): [string, string] => [sampleCategoryHref(category.id), category.id]),
    ...READER_SAMPLES.flatMap(({ id, sample }): [string, string][] => (sample ? [[readerCategoryHref(id), sample.id]] : [])),
]);

export function AppShellDemo() {
    const [mode, setMode] = useState<DemoMode>('reader');
    const { library, toast, applyEdit, undo, dismissToast } = useUndoableLibrary();
    const [guestFields, chooseGuestField] = useGuestCategoryFields();
    const [isCreating, setIsCreating] = useState(false);
    const [createDraft, setCreateDraft] = useState<CreateDraft>({ name: '', pickedField: null });
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    const [renameField, setRenameField] = useState<FieldId>('none');
    const [deleting, setDeleting] = useState<LibraryCategory | null>(null);
    const shell = demoShell(mode, library);

    function guestRowMenu(shellCategory: ShellCategory) {
        const category = CATEGORIES.find((entry) => sampleCategoryHref(entry.id) === shellCategory.href);

        if (!category)
            return null;

        return (
            <CategoryRowMenu
                category={{ name: category.name, fieldId: (guestFields[category.id] ?? NO_FIELD).id }}
                onRecolor={(fieldId) => chooseGuestField(category.id, fieldId)}
            />
        );
    }

    // Saved in place, as the signed-in shell does: the form closes and the row shows the new name.
    async function renameCategory(category: LibraryCategory, name: string) {
        const problem = renameProblem(library, category.id, name);

        // The sample library only refuses a name for the name's own sake (empty or taken).
        if (problem)
            return { message: problem, onField: true };

        applyEdit(updateCategory(library, category.id, { name, fieldId: renameField }));
        setRenamingId(null);

        return undefined;
    }

    function startRename(category: LibraryCategory) {
        setRenameDraft(category.name);
        setRenameField(category.fieldId);
        setRenamingId(category.id);
    }

    function closeCreate() {
        setIsCreating(false);
        setCreateDraft({ name: '', pickedField: null });
    }

    function renameForm(shellCategory: ShellCategory) {
        const category = library.categories.find((candidate) => candidate.id === renamingId && readerCategoryHref(candidate.id) === shellCategory.href);

        if (!category)
            return null;

        return (
            <CategoryRowEditor
                label={`Rename ${category.name}`}
                isInPlace
                name={renameDraft}
                onNameChange={setRenameDraft}
                color={{ value: renameField, onChange: setRenameField }}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={(name) => renameCategory(category, name)}
                onCancel={() => setRenamingId(null)}
            />
        );
    }

    function readerRowMenu(shellCategory: ShellCategory) {
        const category = library.categories.find((candidate) => readerCategoryHref(candidate.id) === shellCategory.href);

        if (!category)
            return null;

        return (
            <CategoryRowMenu
                category={category}
                onRecolor={(fieldId) =>
                    applyEdit(updateCategory(library, category.id, { fieldId }), {
                        icon: 'categories',
                        lead: 'Recolored',
                        message: `${category.name} is now ${categoryFieldById(fieldId)?.name}.`,
                    })
                }
                onRename={() => startRename(category)}
                onDelete={() => setDeleting(category)}
            />
        );
    }

    async function createCategory(name: string, color: CategoryColor | null) {
        const newName = name.trim();
        const problem = renameProblem(library, '', newName);

        if (problem)
            return { error: { message: problem, onField: true } };

        const id = `category-new-${library.categories.length}`;

        applyEdit({ ...library, categories: [...library.categories, { id, name: newName, fieldId: color ?? 'none', feeds: [] }] });
        closeCreate();

        return { href: readerCategoryHref(id), id };
    }

    const rowMenu = mode === 'reader' ? readerRowMenu : guestRowMenu;
    const suggestedField = leastUsedField(library.categories.map((category) => category.fieldId));
    const listSettings: ShellCategoryListProps | undefined =
        mode === 'reader'
            ? {
                    action: <NewCategoryButton expanded={isCreating} onClick={() => setIsCreating(!isCreating)} />,
                    form: isCreating && (
                        <CreateCategoryForm
                            isRow
                            suggestedField={suggestedField}
                            draft={createDraft}
                            onDraftChange={setCreateDraft}
                            onCreate={createCategory}
                            onCancel={closeCreate}
                        />
                    ),
                    rename: {
                        editingKey: renamingId ? rowKey('categories', readerCategoryHref(renamingId)) : null,
                        editor: renameForm,
                        onStart: (shellCategory: ShellCategory) => {
                            const category = library.categories.find((candidate) => readerCategoryHref(candidate.id) === shellCategory.href);

                            if (category)
                                startRename(category);
                        },
                    },
                }
            : undefined;

    function confirmDelete() {
        if (!deleting)
            return;

        applyEdit(deleteCategory(library, deleting.id), { icon: 'delete', lead: 'Deleted', name: deleting.name, message: 'Its feeds are in Uncategorized.' });
        setDeleting(null);
    }

    return (
        <div className="flex flex-col gap-4">
            <fieldset>
                <legend className="mb-1.5 text-meta font-semibold text-ink-2">Show the Shell</legend>
                <div className={`${SEGMENTS} w-fit`}>
                    {MODE_OPTIONS.map(({ value, label }) => (
                        <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className={`${SEGMENT} ${mode === value ? SEGMENT_ON : SEGMENT_OFF}`}>
                            {label}
                        </button>
                    ))}
                </div>
            </fieldset>
            <ShellPathname>
                <ShellProvider
                    homeHref={shell.homeHref}
                    sections={SECTIONS}
                    previews={shell.previews}
                    categories={shell.categories}
                    pinned={[]}
                    nav={<ShellCategoryList rowMenu={rowMenu} {...listSettings} />}
                >
                    <div className="relative flex h-[40rem] flex-col overflow-hidden rounded-panel border border-edge bg-workspace">
                        <ShellHeader
                            end={shell.headerEnd}
                            drawer={
                                <ShellDrawer>
                                    <ShellNav account={shell.account} />
                                </ShellDrawer>
                            }
                            search={searchSamples}
                        />
                        <div className="flex min-h-0 flex-1">
                            <ShellSidebar id={PANEL_ID} action={shell.sidebarAction} className="relative hidden lg:flex" />
                            <div className="min-w-0 flex-1 overflow-y-auto px-5 pt-8 pb-10 sm:px-8">
                                <p className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
                                    <span className="type-display">{shell.title}</span>
                                    <span className="text-ui font-semibold text-ink-2">{shell.summary}</span>
                                </p>
                                <div className="mt-6">
                                    <SampleFolders items={shell.items} color={shell.titleColor} />
                                </div>
                            </div>
                        </div>
                        <div role="status" className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center *:pointer-events-auto">
                            {toast && (
                                <Toast key={`${toast.name} ${toast.message}`} tone="done" icon={toast.icon} lead={toast.lead} name={toast.name} onUndo={() => undo(toast.undo)} onDismiss={dismissToast}>
                                    {toast.message}
                                </Toast>
                            )}
                        </div>
                    </div>
                </ShellProvider>
            </ShellPathname>
            <ConfirmDialog
                open={deleting !== null}
                title={`Delete ${deleting?.name ?? ''}?`}
                confirmLabel="Delete Category"
                onConfirm={confirmDelete}
                onCancel={() => setDeleting(null)}
            >
                Any feeds in it move to Uncategorized, and their articles stay.
            </ConfirmDialog>
        </div>
    );
}

// The sample library with one step of Undo: a toast after each edit (the toast also undoes on Ctrl/⌘ + Z).
function useUndoableLibrary() {
    const [library, setLibrary] = useState(START_LIBRARY);
    const [toast, setToast] = useState<DemoToast | null>(null);

    // Without a toast the edit is saved in place, like a rename.
    function applyEdit(next: Library, toast?: Omit<DemoToast, 'undo'>) {
        if (toast)
            setToast({ ...toast, undo: library });

        setLibrary(next);
    }

    function undo(previous: Library) {
        setLibrary(previous);
        setToast(null);
    }

    function dismissToast() {
        setToast(null);
    }

    return { library, toast, applyEdit, undo, dismissToast };
}

// Everything that differs between the signed-in and the guest specimen.
function demoShell(mode: DemoMode, library: Library) {
    if (mode === 'guest') {
        return {
            homeHref: THIS_PAGE,
            previews: ACCOUNT_FEATURE_VIEWS,
            categories: CATEGORIES.map((category, index) => ({
                href: sampleCategoryHref(category.id),
                name: category.name,
                color: categoryColor(category.id, category.field.color),
                count: UNREAD_COUNTS[index],
            })),
            account: <GuestRow />,
            headerEnd: <GuestActions />,
            sidebarAction: undefined,
            title: HOME_NAME,
            titleColor: BRAND_FIELD.color,
            summary: `${UNREAD_COUNTS.reduce((sum, count) => sum + count, 0)} unread · ${CATEGORIES.flatMap((category) => category.sources).length} feeds`,
            items: SAMPLE_ITEMS.slice(0, 4),
        };
    }

    const openCategory = library.categories.find((category) => category.id === OPEN_CATEGORY);

    return {
        homeHref: '#patterns' as const,
        previews: [],
        categories: [
            ...(library.uncategorized.length > 0 ? [{ href: '#uncategorized', name: 'Uncategorized', color: NO_FIELD.color, icon: 'empty-inbox' } as const] : []),
            ...library.categories.map((category) => ({
                href: readerCategoryHref(category.id),
                name: category.name,
                color: fieldOrNone(category.fieldId).color,
                count: COUNT_BY_ID.get(category.id),
            })),
        ],
        account: <AccountMenu user={SAMPLE_READER} settingsHref="#patterns" signOut={STILL_SIGN_OUT} />,
        headerEnd: (
            <div className="flex items-center max-lg:hidden">
                <AccountMenu user={SAMPLE_READER} settingsHref="#patterns" signOut={STILL_SIGN_OUT} />
            </div>
        ),
        // As the reader's shell draws it: Add feed beside the sidebar's toggle (the dialog is in the Components section).
        sidebarAction: (
            <Button className="flex-1 justify-center">
                <Icon name="add-feed" />
                Add Feed
            </Button>
        ),
        title: openCategory?.name ?? OPEN_SAMPLE.name,
        titleColor: fieldOrNone(openCategory?.fieldId).color,
        summary: `${COUNT_BY_ID.get(OPEN_CATEGORY)} unread · ${OPEN_SAMPLE.sources.length} feeds`,
        items: SAMPLE_ITEMS.filter((item) => item.category === OPEN_SAMPLE.id),
    };
}

function renameProblem(library: Library, categoryId: LibraryCategory['id'], newName: string): string | undefined {
    if (newName === '')
        return 'Give it a name.';

    if (isNameTaken(library, newName, categoryId))
        return `You already have a category called ${newName}.`;

    return undefined;
}

function sampleCategoryHref(id: string): Route {
    return `#category-${id}`;
}

// This page for the open category, so the matcher marks it current; an anchor for the rest.
function readerCategoryHref(id: string): Route {
    return id === OPEN_CATEGORY ? THIS_PAGE : `#${id}`;
}

function searchSamples(query: string, scopeHref: string | null): SearchResults {
    const needle = query.toLowerCase();
    const scopeId = scopeHref ? SAMPLE_BY_HREF.get(scopeHref) : undefined;

    function inScope(id: string) {
        return !scopeHref || id === scopeId;
    }

    return {
        articles: SAMPLE_ITEMS.filter((item) => inScope(item.category) && item.title.toLowerCase().includes(needle)).map((item) => ({
            href: '#patterns',
            title: item.title,
            source: item.source,
            time: item.time,
        })),
        sources: CATEGORIES.filter((category) => inScope(category.id)).flatMap((category) =>
            category.sources
                .filter((source) => source.toLowerCase().includes(needle))
                .map((source) => ({ href: '#patterns', name: source, detail: category.name, categoryHref: sampleCategoryHref(category.id) })),
        ),
    };
}
