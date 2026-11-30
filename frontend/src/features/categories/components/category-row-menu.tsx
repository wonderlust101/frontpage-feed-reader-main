'use client';

// A row's "⋯" menu, laid out like the "+ New" card; it opens on Name. Every change saves on its own: a color when
// picked, a name on Enter or when leaving the field, closing the card included (Escape cancels it), and a delete at
// once. The caller offers Undo for a rename or a delete, so nothing waits on a button. A taken name shows under the
// field; if the menu was closed by then, `onRenameError` says so instead. After a delete focus moves to the
// neighboring row, so a keyboard user keeps their place.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import { fieldOrNone, type FieldId } from '../fields';
import { CategoryCard, nameLengthHint } from './category-card';
import { FieldPicker } from './field-picker';

// Why a name wasn't saved, and whether sending it again could help (a server hiccup) or not (a taken name).
export type RenameProblem = { message: string; canRetry: boolean };

type CategoryRowMenuProps = {
    category: { name: string; fieldId: FieldId };
    onRecolor: (fieldId: FieldId) => void;
    onRename?: (name: string) => Promise<RenameProblem | undefined>;
    onRenameError?: (problem: RenameProblem, name: string) => void;
    onDelete?: () => void;
};

// `onRename` resolves to why the name wasn't saved, or nothing when it was.
export function CategoryRowMenu({ category, onRecolor, onRename, onRenameError, onDelete }: CategoryRowMenuProps) {
    const id = useId();
    const [error, setError] = useState<string | undefined>();
    const [isSaving, setIsSaving] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    // What the Name field holds, for the counter and to tell an edited name from the saved one.
    const [draft, setDraft] = useState(category.name);
    const nameRef = useRef<HTMLInputElement>(null);
    // The name being saved, so Enter followed by leaving the field sends it once.
    const savingName = useRef<string | null>(null);
    // A name refused for good (taken) under the field: leaving the field doesn't send it again, and closing the card
    // drops it. A name refused by a hiccup is sent again on Enter or on leaving.
    const refusedName = useRef<string | null>(null);
    // A refused name isn't saved on close, so it doesn't count.
    const isEdited = draft.trim() !== category.name && !error;

    function showName(name: string) {
        if (nameRef.current)
            nameRef.current.value = name;

        setDraft(name);
    }

    useEffect(() => {
        // Shows a name changed elsewhere (an Undo, another tab), leaving the field alone while it is being edited.
        if (nameRef.current && document.activeElement !== nameRef.current)
            showName(category.name);
    }, [category.name]);

    useEffect(() => {
        // Opens on Name, as the "+ New" card does. Leaving it has saved by the time the card closes, so closing only
        // clears a refused name and its error, and reopening shows the category as it is.
        const card = nameRef.current?.closest<HTMLElement>('[popover]');

        function onToggle(event: ToggleEvent) {
            const input = nameRef.current;

            if (!input)
                return;

            if (event.newState === 'open') {
                input.focus();

                return;
            }

            showName(category.name);
            setError(undefined);
            refusedName.current = null;
        }

        card?.addEventListener('toggle', onToggle);

        return () => card?.removeEventListener('toggle', onToggle);
    }, [category.name]);

    async function saveName() {
        const input = nameRef.current;
        const name = input?.value.trim() ?? '';

        if (!input || !onRename || name === category.name || name === savingName.current || name === refusedName.current)
            return;

        if (!name) {
            showProblem('Give it a name.');

            return;
        }

        savingName.current = name;
        setIsSaving(true);

        const problem = await onRename(name);

        setIsSaving(false);
        savingName.current = null;

        // A saved name is announced by the caller's toast.
        if (!problem)
            return;

        const isMenuOpen = input.closest('[popover]')?.matches(':popover-open') ?? false;

        if (isMenuOpen) {
            refusedName.current = problem.canRetry ? null : name;
            showProblem(problem.message);

            return;
        }

        showName(category.name);
        onRenameError?.(problem, name);
    }

    function showProblem(problem: string) {
        setError(problem);
        setAnnouncement(problem);
    }

    function submitName(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void saveName();
    }

    // Escape closes the menu; putting the name back first means leaving the field saves nothing.
    function cancelOnEscape(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== 'Escape')
            return;

        showName(category.name);
    }

    // How to save shows once there is something to save, as the "+ New" card shows nothing under its field at rest.
    function nameHint(): string | undefined {
        if (isSaving)
            return 'Saving…';

        return nameLengthHint(draft.length) ?? (isEdited ? 'Press Enter or leave the field to save.' : undefined);
    }

    function recolor(fieldId: FieldId) {
        onRecolor(fieldId);
        setAnnouncement(fieldId === 'none' ? `${category.name} now has no color.` : `${category.name} now uses ${fieldOrNone(fieldId).name}.`);
    }

    function handleDelete(event: MouseEvent<HTMLButtonElement>) {
        const row = event.currentTarget.closest('li');
        const neighbor = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('a');

        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
        onDelete?.();
        requestAnimationFrame(() => neighbor?.focus());
    }

    const menuKind = onRename ? 'Actions' : 'Color';

    const footer = onDelete ? (
        <button
            type="button"
            onClick={handleDelete}
            className="flex min-h-11 w-full items-center gap-3 rounded-toggle px-2 text-left text-ui font-semibold text-error hover:bg-ink/6 lg:min-h-10"
        >
            <Icon name="delete" />
            Delete category
        </button>
    ) : (
        <p className="px-1 py-1.5 text-meta text-ink-2">Saved on this device.</p>
    );

    return (
        <ShellMenu
            label={category.name}
            placement="row"
            triggerTitle={`${menuKind} (F2)`}
            trigger={
                <>
                    <Icon name="more" />
                    <span className="sr-only">
                        {menuKind} for {category.name}
                    </span>
                </>
            }
            triggerClassName="grid size-11 place-items-center rounded-control text-ink-2 hover:bg-ink/8 hover:text-ink lg:size-8 pointer-coarse:size-11 [&:has(+:popover-open)]:text-ink [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
        >
            <CategoryCard title={category.name} dot={fieldOrNone(category.fieldId).color} isEdited={isEdited} footer={footer}>
                {onRename && (
                    <form onSubmit={submitName} noValidate>
                        <TextField
                            ref={nameRef}
                            id={`${id}-name`}
                            name="name"
                            label="Name"
                            defaultValue={category.name}
                            hint={nameHint()}
                            error={error}
                            onInput={(event) => {
                                setError(undefined);
                                refusedName.current = null;
                                setDraft(event.currentTarget.value);
                            }}
                            maxLength={MAX_CATEGORY_NAME_LENGTH}
                            onBlur={() => void saveName()}
                            onKeyDown={cancelOnEscape}
                            readOnly={isSaving}
                            autoComplete="off"
                        />
                    </form>
                )}
                <div>
                    <p className="mb-2 text-ui font-semibold">Color</p>
                    <FieldPicker name={`${id}-field`} legend={category.name} value={category.fieldId} onChange={recolor} compact />
                </div>
                <p role="status" className="sr-only">
                    {announcement}
                </p>
            </CategoryCard>
        </ShellMenu>
    );
}
