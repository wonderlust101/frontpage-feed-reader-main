// The sidebar's rename: a category's name or a feed's own title, in a field that takes the row's place. A refused one
// comes back to the field (useRefusedRename).

import { MAX_CUSTOM_TITLE_LENGTH, UNCATEGORIZED } from '@frontpage/shared';
import { rowKey, type RowGroup } from '@/components/app-shell/arrange/arrange-kit';
import type { ShellCategory } from '@/components/app-shell/nav-entries';
import type { ComponentProps } from 'react';
import { CategoryForm } from '@/features/categories/components/category-form';
import type { FormProblem } from '@/features/categories/reader-categories';
import { readerCategoryHref } from '@/lib/routes';
import { focusCategoryRow } from '../_lib/focus-category-row';
import { revealRow } from '../_lib/reveal-row';
import { isSidebarBusy, useSidebar, useSidebarStore } from '../_lib/sidebar-store';
import type { SidebarLookups } from '../_lib/sidebar-rows';
import type { ReaderLibrary } from './use-reader-library';
import { useRefusedRename } from './use-refused-rename';

interface SidebarRenameOptions {
    library: ReaderLibrary;
    lookups: SidebarLookups;
    // "Saved" on the row, said aloud, and focus back to it (`focusAt`: its key, where its href shows twice).
    showSaved: (href: string, message: string, focusAt?: string) => void;
}

export function useSidebarRename({ library, lookups, showSaved }: SidebarRenameOptions) {
    const store = library.categories;
    const sidebar = useSidebarStore();
    const { actions } = sidebar.getState();
    // Which row is being renamed: it changes only as a rename starts or ends, so typing in the field doesn't redraw the screen.
    const editingKey = useSidebar((state) => (state.rename ? rowKey(state.rename.group, state.rename.href) : null));
    const refuse = useRefusedRename(() => isSidebarBusy(sidebar.getState()));

    // A category's name, or a feed's own title for this reader (empty goes back to the feed's title).
    function renameForm(row: ShellCategory, group: RowGroup) {
        if (rowKey(group, row.href) !== editingKey)
            return null;

        const category = lookups.category(row);
        const feed = category ? undefined : lookups.feed(row);

        if (!category && !feed)
            return null;

        // Back to the row renamed, by its key: a pinned feed's copy under its category shares its href with the pin.
        function done(message?: string) {
            const key = rowKey(group, row.href);

            actions.endRename();

            if (message)
                showSaved(row.href, message, key);
            else
                focusCategoryRow(key, row.href);
        }

        async function save(name: string) {
            if (name === row.name) {
                done();

                return undefined;
            }

            // A name the server would refuse stays in the field; any other closes it and shows at once.
            if (category) {
                const problem = store.checkName(name, category.id);

                if (problem)
                    return problem;

                done(`Renamed to ${name}.`);
                void store.rename(category, name).then((refused) => refused && refuseRename(row, group, name, refused, category.name));

                return undefined;
            }

            if (!feed)
                return undefined;

            const problem = library.subscriptions.checkTitle(feed, name);

            if (problem)
                return { message: problem, onField: true };

            done(name ? `Renamed to ${name}.` : 'Back to its own title.');
            void library.subscriptions.rename(feed, name).then((refused) => {
                if (refused)
                    refuseRename(row, group, name, { message: refused, onField: true }, feed.title);
            });

            return undefined;
        }

        return (
            <RenameField
                label="Rename"
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={save}
                onCancel={() => done()}
                {...(feed ? { maxLength: MAX_CUSTOM_TITLE_LENGTH, placeholder: feed.feedTitle } : {})}
            />
        );
    }

    function startRename(row: ShellCategory, group: RowGroup) {
        actions.startRename(row.href, group, row.name);
    }

    // The row's "Saved" goes; its field reopens with what was typed and why, or a toast offers to.
    function refuseRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem, oldName: string) {
        actions.takeBackSaved(row.href);
        refuse(oldName, problem.message, () => reopenRename(row, group, typed, problem));
    }

    // A feed's row under a folded category comes back into view first.
    function reopenRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem) {
        const feed = lookups.feed(row);

        revealRow(() => {
            if (group === 'feeds' && feed)
                actions.expand(readerCategoryHref(feed.categoryId ?? UNCATEGORIZED));
        });
        actions.reopenRename({ href: row.href, group, draft: typed, problem });
    }

    return { renameForm, startRename, editingKey };
}

// The field's text, and why it was refused, live in the sidebar store, so the panel's and the drawer's copies agree. Only
// this field reads them, so typing redraws the field and nothing else.
function RenameField(props: Omit<ComponentProps<typeof CategoryForm>, 'name' | 'onNameChange' | 'initialProblem'>) {
    const draft = useSidebar((state) => state.rename?.draft ?? '');
    const problem = useSidebar((state) => state.rename?.problem);
    const { actions } = useSidebarStore().getState();

    return <CategoryForm {...props} name={draft} onNameChange={actions.setRenameDraft} initialProblem={problem} />;
}
