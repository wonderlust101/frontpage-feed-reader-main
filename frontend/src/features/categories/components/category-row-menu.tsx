'use client';

// A row's "⋯" menu, laid out like the "+ New" card. Every change saves on its own: a color when picked, a name on
// Enter or when leaving the field (Escape cancels it), and a delete at once, which the caller offers to undo, so
// nothing waits on a button. A taken name shows under the field; if the menu was closed by then, `onRenameError` says
// so instead. After a delete focus moves to the neighboring row, so a keyboard user keeps their place.

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import type { FieldId } from '../fields';
import { CategoryCard } from './category-card';
import { FieldPicker } from './field-picker';

type CategoryRowMenuProps = {
    category: { name: string; fieldId: FieldId };
    onRecolor: (fieldId: FieldId) => void;
    onRename?: (name: string) => Promise<string | undefined>;
    onRenameError?: (problem: string) => void;
    onDelete?: () => void;
};

// `onRename` resolves to why the name wasn't saved, or nothing when it was.
export function CategoryRowMenu({ category, onRecolor, onRename, onRenameError, onDelete }: CategoryRowMenuProps) {
    const id = useId();
    const [error, setError] = useState<string | undefined>();
    const [isSaving, setIsSaving] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const nameRef = useRef<HTMLInputElement>(null);
    // The name being saved, so Enter followed by leaving the field sends it once.
    const savingName = useRef<string | null>(null);

    useEffect(() => {
        // Shows a name changed elsewhere (an Undo, another tab), leaving the field alone while it is being edited.
        if (nameRef.current && document.activeElement !== nameRef.current)
            nameRef.current.value = category.name;
    }, [category.name]);

    useEffect(() => {
        // Closing the menu drops an unsaved name and its error, so reopening shows the category as it is.
        const card = nameRef.current?.closest<HTMLElement>('[popover]');

        function resetOnClose(event: ToggleEvent) {
            if (event.newState !== 'closed' || !nameRef.current)
                return;

            nameRef.current.value = category.name;
            setError(undefined);
        }

        card?.addEventListener('toggle', resetOnClose);

        return () => card?.removeEventListener('toggle', resetOnClose);
    }, [category.name]);

    async function saveName() {
        const input = nameRef.current;
        const name = input?.value.trim() ?? '';

        if (!input || !onRename || name === category.name || name === savingName.current)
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

        if (!problem) {
            setAnnouncement(`Renamed to ${name}.`);

            return;
        }

        const isMenuOpen = input.closest('[popover]')?.matches(':popover-open') ?? false;

        if (isMenuOpen) {
            showProblem(problem);

            return;
        }

        input.value = category.name;
        onRenameError?.(problem);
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
        if (event.key === 'Escape')
            event.currentTarget.value = category.name;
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
            label={`${category.name}: ${menuKind.toLowerCase()}`}
            placement="row"
            trigger={
                <>
                    <Icon name="more" />
                    <span className="sr-only">
                        {menuKind} for {category.name}
                    </span>
                </>
            }
            triggerClassName="grid size-11 place-items-center rounded-control text-ink-2 hover:bg-ink/8 hover:text-ink lg:size-8 pointer-coarse:size-11"
        >
            <CategoryCard title={onRename ? 'Edit category' : category.name} footer={footer}>
                {onRename && (
                    <form onSubmit={submitName} noValidate>
                        <TextField
                            ref={nameRef}
                            id={`${id}-name`}
                            name="name"
                            label="Name"
                            defaultValue={category.name}
                            hint={isSaving ? 'Saving…' : 'Press Enter or leave the field to save.'}
                            error={error}
                            onInput={() => setError(undefined)}
                            onBlur={() => void saveName()}
                            onKeyDown={cancelOnEscape}
                            readOnly={isSaving}
                            autoComplete="off"
                        />
                    </form>
                )}
                <div>
                    <p className="mb-2 text-ui font-semibold">Color</p>
                    <FieldPicker name={`${id}-field`} legend={category.name} value={category.fieldId} onChange={onRecolor} compact />
                </div>
                <p role="status" className="sr-only">
                    {announcement}
                </p>
            </CategoryCard>
        </ShellMenu>
    );
}
