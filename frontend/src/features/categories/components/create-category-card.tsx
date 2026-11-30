'use client';

// "+ New" beside the Categories heading opens a card to name and color a category. Creating waits for the server, so a
// taken name shows in the card; on success the card closes and focus moves to the new row. The footer previews the
// row as the sidebar will draw it (decoration only, so screen readers skip it).

import type { CategoryColor } from '@frontpage/shared';
import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import { fieldOrNone, type FieldId } from '../fields';
import { focusCategoryRow } from '../focus-category-row';
import { FieldPicker } from './field-picker';

export type CreateResult = { error: string } | { href: string };

type CreateCategoryCardProps = {
    onCreate: (name: string, color: CategoryColor | null) => Promise<CreateResult>;
};

// Tinted like a row's "⋯" button; outlined in high contrast (components.css); ringed while its card is open.
const TRIGGER_CLASSES =
    'new-category flex h-11 items-center gap-1 rounded-control border-[1.5px] border-transparent bg-ink/8 pr-2.5 pl-2 text-ui font-semibold text-ink hover:bg-ink/12 disabled:cursor-progress lg:h-8 pointer-coarse:h-11 [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)]';

const TRIGGER = (
    <>
        <Icon name="add-feed" size="inline" />
        New
        <span className="sr-only"> category</span>
    </>
);

export function CreateCategoryCard({ onCreate }: CreateCategoryCardProps) {
    const id = useId();
    const [name, setName] = useState('');
    const [fieldId, setFieldId] = useState<FieldId>('none');
    const [error, setError] = useState<string | undefined>();
    const [isCreating, setIsCreating] = useState(false);
    const nameRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        // The card opens to type a name, so focus goes there rather than to the close button that comes first.
        const card = nameRef.current?.closest<HTMLElement>('[popover]');

        function focusName(event: ToggleEvent) {
            if (event.newState === 'open')
                nameRef.current?.focus();
        }

        card?.addEventListener('toggle', focusName);

        return () => card?.removeEventListener('toggle', focusName);
    }, []);

    async function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const card = event.currentTarget.closest<HTMLElement>('[popover]');

        if (!name.trim()) {
            setError('Give it a name.');

            return;
        }

        setIsCreating(true);

        const result = await onCreate(name, fieldId === 'none' ? null : fieldId);

        setIsCreating(false);

        if ('error' in result) {
            setError(result.error);

            return;
        }

        setName('');
        setFieldId('none');
        card?.hidePopover();
        focusCategoryRow(result.href);
    }

    function close(event: MouseEvent<HTMLButtonElement>) {
        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
    }

    return (
        <ShellMenu label="New category" placement="card" trigger={TRIGGER} triggerClassName={TRIGGER_CLASSES}>
            <form onSubmit={create} noValidate>
                <div className="flex items-center justify-between border-b border-edge py-3 pr-3 pl-5">
                    <p className="font-display text-title leading-tight font-bold tracking-[-0.02em]">New category</p>
                    <button type="button" onClick={close} className="grid size-9 place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink">
                        <Icon name="close" label="Close" />
                    </button>
                </div>
                <div className="flex flex-col gap-4 px-5 py-4">
                    <TextField
                        ref={nameRef}
                        id={`${id}-name`}
                        label="Name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        onInput={() => setError(undefined)}
                        maxLength={MAX_CATEGORY_NAME_LENGTH}
                        autoComplete="off"
                        readOnly={isCreating}
                        error={error}
                    />
                    <div>
                        <p className="mb-2 text-ui font-semibold">Color</p>
                        <FieldPicker name={`${id}-field`} legend="the new category" value={fieldId} onChange={setFieldId} compact disabled={isCreating} />
                    </div>
                </div>
                <div className="flex items-center gap-3 border-t border-edge py-2.5 pr-3 pl-4">
                    <span aria-hidden="true" className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-toggle bg-panel px-2.5 text-ui font-semibold">
                        <FieldDot color={fieldOrNone(fieldId).color} />
                        <span className={`truncate ${name.trim() ? '' : 'text-muted'}`}>{name.trim() || 'New category'}</span>
                    </span>
                    <Button type="submit" disabled={isCreating} aria-busy={isCreating || undefined} className="min-w-32 justify-center aria-busy:opacity-55">
                        {isCreating && <Icon name="loading" className="motion-safe:animate-spin motion-reduce:animate-pulse" />}
                        {isCreating ? 'Creating…' : 'Create'}
                    </Button>
                </div>
            </form>
        </ShellMenu>
    );
}

// The same button, inert, for the moment before the reader's categories have loaded, so the heading doesn't shift.
export function CreateCategoryButtonPlaceholder() {
    return (
        <button type="button" disabled className={TRIGGER_CLASSES}>
            {TRIGGER}
        </button>
    );
}
