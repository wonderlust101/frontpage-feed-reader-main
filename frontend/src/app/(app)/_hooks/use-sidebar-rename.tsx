// The sidebar's rename: a category's name and colour, or a feed's own title, in the row editor that takes the row's place.
// A refused name comes back to the editor (useRefusedRename).

import { MAX_CUSTOM_TITLE_LENGTH, UNCATEGORIZED } from '@frontpage/shared';
import { rowKey, type RowGroup } from '@/components/app-shell/arrange/arrange-kit';
import { rowId, type ShellCategory } from '@/components/app-shell/nav-entries';
import type { ComponentProps } from 'react';
import { CategoryRowEditor } from '@/features/categories/components/category-row-editor';
import { fieldOrNone, type FieldId } from '@/features/categories/fields';
import type { FormProblem } from '@/features/categories/reader-categories';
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
    // `id`: the row's rowId; `focusAt`: the rows to focus, the first one on screen.
    showSaved: (id: string, message: string, ...focusAt: string[]) => void;
}

export function useSidebarRename({ library, lookups, showSaved }: SidebarRenameOptions) {
    const store = library.categories;
    const sidebar = useSidebarStore();
    const { actions } = sidebar.getState();
    // Which row is being renamed: it changes only as a rename starts or ends, so typing in the field doesn't redraw the screen.
    const editingKey = useSidebar((state) => (state.rename ? rowKey(state.rename.group, state.rename.id) : null));
    const refuse = useRefusedRename(() => isSidebarBusy(sidebar.getState()));

    // A category's name, or a feed's own title for this reader (empty goes back to the feed's title).
    function renameForm(row: ShellCategory, group: RowGroup) {
        if (rowKey(group, rowId(row)) !== editingKey)
            return null;

        const category = lookups.category(row);
        const feed = category ? undefined : lookups.feed(row);

        if (!category && !feed)
            return null;

        // Back to the row renamed, by its key: a pinned feed's copy under its category shares its href with the pin.
        function done(message?: string) {
            const key = rowKey(group, rowId(row));

            actions.endRename();

            if (message)
                showSaved(rowId(row), message, key, row.href);
            else
                focusCategoryRow(key, row.href);
        }

        async function save(name: string) {
            // A colour picked other than the category's own, read as it is now.
            const picked = sidebar.getState().rename?.field;
            const field = category && picked && picked !== fieldOrNone(category.color).id ? fieldOrNone(picked) : undefined;

            if (name === row.name && !field) {
                done();

                return undefined;
            }

            // A name the server would refuse stays in the field; any other closes it and shows at once, as does a colour.
            if (category) {
                const problem = name === row.name ? undefined : store.checkName(name, category.id);

                if (problem)
                    return problem;

                if (field)
                    void store.recolor(category, field.id === 'none' ? null : field.id);

                if (name === row.name) {
                    done(`${name} is now ${field?.name}.`);

                    return undefined;
                }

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
                label={`Rename ${row.name}`}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={save}
                onCancel={() => done()}
                ownField={category ? fieldOrNone(category.color).id : undefined}
                {...(feed ? { maxLength: MAX_CUSTOM_TITLE_LENGTH, placeholder: feed.feedTitle } : {})}
            />
        );
    }

    function startRename(row: ShellCategory, group: RowGroup) {
        actions.startRename(rowId(row), group, row.name);
    }

    // The row's "Saved" goes; its field reopens with what was typed and why, or a toast offers to.
    function refuseRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem, oldName: string) {
        actions.takeBackSaved(rowId(row));
        refuse(oldName, problem.message, () => reopenRename(row, group, typed, problem));
    }

    // A feed's row under a folded category comes back into view first.
    function reopenRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem) {
        const feed = lookups.feed(row);

        revealRow(() => {
            if (group === 'feeds' && feed)
                actions.expand(feed.categoryId ?? UNCATEGORIZED);
        });
        actions.reopenRename({ id: rowId(row), group, draft: typed, problem });
    }

    return { renameForm, startRename, editingKey };
}

type RenameFieldProps = Omit<ComponentProps<typeof CategoryRowEditor>, 'name' | 'onNameChange' | 'color' | 'initialProblem'> & {
    // A category's own colour, which the editor starts on; none for a feed, which has no colour.
    ownField?: FieldId;
};

// The editor's text and colour, and why it was refused, live in the sidebar store, so the panel's and the drawer's copies
// agree. Only this editor reads them, so typing redraws the editor and nothing else.
function RenameField({ ownField, ...props }: RenameFieldProps) {
    const draft = useSidebar((state) => state.rename?.draft ?? '');
    const field = useSidebar((state) => state.rename?.field) ?? ownField;
    const problem = useSidebar((state) => state.rename?.problem);
    const { actions } = useSidebarStore().getState();
    const color = field && { value: field, onChange: actions.setRenameField };

    return <CategoryRowEditor {...props} isInPlace name={draft} onNameChange={actions.setRenameDraft} color={color} initialProblem={problem} />;
}
