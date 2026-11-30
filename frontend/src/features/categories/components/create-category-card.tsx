'use client';

// "+ New" beside the Categories heading opens a card to name and color a category. It starts on `suggestedField` (the
// least-used color) until the reader picks one. Creating waits for the server, so a taken name shows in the card; on
// success the card closes and focus moves to the new row. The footer previews the row as the sidebar will draw it
// (decoration only, so screen readers skip it).

import type { CategoryColor } from '@frontpage/shared';
import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import { fieldOrNone, type FieldId } from '../fields';
import { focusCategoryRow } from '../focus-category-row';
import { CategoryCard, nameLengthHint } from './category-card';
import { FieldPicker } from './field-picker';

export type CreateResult = { error: string } | { href: string };

type CreateCategoryCardProps = {
    suggestedField: FieldId;
    onCreate: (name: string, color: CategoryColor | null) => Promise<CreateResult>;
};

// Tinted like a row's "⋯" button; outlined in high contrast (components.css); ringed while its card is open.
const TRIGGER_CLASSES =
    'new-category flex h-11 items-center gap-1 rounded-control border-[1.5px] border-transparent bg-ink/8 pr-2.5 pl-2 text-ui font-semibold text-ink hover:bg-ink/12 disabled:cursor-progress disabled:opacity-40 lg:h-8 pointer-coarse:h-11 [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)]';

const TRIGGER = (
    <>
        <Icon name="add-feed" size="inline" />
        New
        <span className="sr-only"> category</span>
    </>
);

export function CreateCategoryCard({ suggestedField, onCreate }: CreateCategoryCardProps) {
    const id = useId();
    const [name, setName] = useState('');
    // null until the reader picks, so the suggestion follows the list while the card is closed.
    const [pickedField, setPickedField] = useState<FieldId | null>(null);
    const fieldId = pickedField ?? suggestedField;
    const [error, setError] = useState<string | undefined>();
    const [isCreating, setIsCreating] = useState(false);
    const [announcement, setAnnouncement] = useState('');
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

        // Create stays focusable while it saves (aria-disabled), so a second press lands here and is ignored.
        if (isCreating)
            return;

        if (!name.trim()) {
            showProblem('Give it a name.');

            return;
        }

        setIsCreating(true);

        const result = await onCreate(name, fieldId === 'none' ? null : fieldId);

        setIsCreating(false);

        if ('error' in result) {
            showProblem(result.error);

            return;
        }

        setName('');
        setPickedField(null);
        card?.hidePopover();
        focusCategoryRow(result.href);
    }

    // From the Create button, focus moves to Name, whose error is then read with it; typing in Name already, the
    // error is announced instead.
    function showProblem(problem: string) {
        setError(problem);

        if (document.activeElement === nameRef.current) {
            setAnnouncement(problem);

            return;
        }

        requestAnimationFrame(() => nameRef.current?.focus());
    }

    return (
        <ShellMenu label="New category" placement="card" trigger={TRIGGER} triggerClassName={TRIGGER_CLASSES}>
            <form onSubmit={create} noValidate>
                <CategoryCard
                    title="New category"
                    footer={
                        <div className="flex items-center gap-3">
                            <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-3 px-1 text-ui font-medium text-ink-2">
                                <FieldDot color={fieldOrNone(fieldId).color} />
                                <span className={`truncate ${name.trim() ? '' : 'text-muted'}`}>{name.trim() || 'Untitled'}</span>
                            </span>
                            <Button
                                type="submit"
                                aria-disabled={isCreating || undefined}
                                aria-busy={isCreating || undefined}
                                className="min-w-32 justify-center aria-busy:opacity-55"
                            >
                                {isCreating && <Icon name="loading" className="motion-safe:animate-spin" />}
                                {isCreating ? 'Creating…' : 'Create'}
                            </Button>
                        </div>
                    }
                >
                    <TextField
                        ref={nameRef}
                        id={`${id}-name`}
                        label="Name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        onInput={() => {
                            setError(undefined);
                            setAnnouncement('');
                        }}
                        maxLength={MAX_CATEGORY_NAME_LENGTH}
                        hint={nameLengthHint(name.length)}
                        autoComplete="off"
                        readOnly={isCreating}
                        error={error}
                    />
                    <div>
                        <p className="mb-2 text-ui font-semibold">Color</p>
                        <FieldPicker name={`${id}-field`} legend="the new category" value={fieldId} onChange={setPickedField} compact disabled={isCreating} />
                    </div>
                    <p role="status" className="sr-only">
                        {announcement}
                    </p>
                </CategoryCard>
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
