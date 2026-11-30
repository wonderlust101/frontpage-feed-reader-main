'use client';

// Deleting is undoable (its feeds move to Uncategorized), so the caller offers Undo rather than asking first. After a
// delete focus moves to the neighboring row, so a keyboard user keeps their place. A rename waits for the server, so a
// taken name shows here; the button says "Renaming…" meanwhile, faded but the same shape.

import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import type { FieldId } from '../fields';
import { FieldPicker } from './field-picker';

type CategoryRowMenuProps = {
    category: { name: string; fieldId: FieldId };
    onRecolor: (fieldId: FieldId) => void;
    onRename?: (name: string) => Promise<string | undefined>;
    onDelete?: () => void;
};

// `onRename` resolves to why the name wasn't saved, or nothing when it was.
export function CategoryRowMenu({ category, onRecolor, onRename, onDelete }: CategoryRowMenuProps) {
    const id = useId();
    const [error, setError] = useState<string | undefined>();
    const [isRenaming, setIsRenaming] = useState(false);
    const nameRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        // Shows a name changed elsewhere (an Undo), leaving the field alone while it is being edited.
        if (nameRef.current && document.activeElement !== nameRef.current)
            nameRef.current.value = category.name;
    }, [category.name]);

    async function handleRename(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const name = String(new FormData(event.currentTarget).get('name') ?? '');

        setIsRenaming(true);
        setError(await onRename?.(name));
        setIsRenaming(false);
    }

    function handleDelete(event: MouseEvent<HTMLButtonElement>) {
        const row = event.currentTarget.closest('li');
        const neighbor = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('a');

        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
        onDelete?.();
        requestAnimationFrame(() => neighbor?.focus());
    }

    const menuKind = onRename ? 'Actions' : 'Color';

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
            <p className="truncate font-display text-title leading-tight font-bold tracking-[-0.02em]">{category.name}</p>
            {onRename && (
                <form onSubmit={handleRename} noValidate className="mt-4 flex flex-col items-start gap-3">
                    <TextField
                        ref={nameRef}
                        id={`${id}-name`}
                        name="name"
                        label="Name"
                        defaultValue={category.name}
                        error={error}
                        onInput={() => setError(undefined)}
                        readOnly={isRenaming}
                        className="w-full"
                    />
                    <Button
                        type="submit"
                        variant="secondary"
                        disabled={isRenaming}
                        aria-busy={isRenaming || undefined}
                        className="min-w-36 justify-center aria-busy:opacity-55"
                    >
                        {isRenaming && <Icon name="loading" className="animate-spin" />}
                        {isRenaming ? 'Renaming…' : 'Rename'}
                    </Button>
                </form>
            )}
            <div className="mt-5">
                <p className="mb-2 text-ui font-semibold">Color</p>
                <FieldPicker name={`${id}-field`} legend={category.name} value={category.fieldId} onChange={onRecolor} disabled={isRenaming} />
                {!onRename && <p className="mt-2 text-meta text-ink-2">Saved on this device.</p>}
            </div>
            {onDelete && (
                <div className="mt-6 border-t border-edge pt-3">
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="flex min-h-11 w-full flex-wrap items-center gap-x-2 rounded-toggle px-3 text-left text-ui font-semibold whitespace-nowrap text-error hover:bg-ink/6 lg:min-h-10"
                    >
                        <Icon name="delete" />
                        Delete category
                        <span className="ml-auto text-meta font-medium text-ink-2">Feeds stay</span>
                    </button>
                </div>
            )}
        </ShellMenu>
    );
}
