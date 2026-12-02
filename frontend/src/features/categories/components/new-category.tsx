'use client';

// "+" beside the Categories label (named "New category"), or a labelled "New category" where the panel has no
// categories yet, and the form it opens under that label: only a name is needed, since the suggested colour
// (`suggestedField`, the least-used) is already picked until the reader picks another.

import type { CategoryColor } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import type { FieldId } from '../fields';
import { CategoryColorButton } from './category-color-button';
import { CategoryForm, type FormProblem } from './category-form';

export type CreateResult = { error: FormProblem } | { href: string };

// The labelled one is tinted like a row's "⋯" button, the "+" quiet like the ⇅ sort beside it; both are outlined in high
// contrast (components.css) and ringed while the form is open.
const ICON_CLASSES =
    'new-category grid size-8 place-items-center rounded-toggle border-[1.5px] border-transparent text-ink-2 hover:bg-ink/6 hover:text-ink aria-expanded:text-ink aria-expanded:shadow-[inset_0_0_0_1.5px_var(--color-ink)] pointer-coarse:size-11';

const BUTTON_CLASSES =
    'new-category flex h-11 items-center gap-1 rounded-control border-[1.5px] border-transparent bg-ink/8 pr-2.5 pl-2 text-ui font-semibold text-ink hover:bg-ink/12 aria-expanded:shadow-[inset_0_0_0_1.5px_var(--color-ink)] disabled:cursor-progress disabled:opacity-40 lg:h-8 pointer-coarse:h-11';

type NewCategoryButtonProps = {
    expanded?: boolean;
    onClick?: () => void;
    // Drawn, inert, where it shows before something has loaded.
    disabled?: boolean;
    variant?: 'icon' | 'labelled';
};

export function NewCategoryButton({ expanded = false, onClick, disabled = false, variant = 'icon' }: NewCategoryButtonProps) {
    const isIcon = variant === 'icon';

    return (
        <button
            type="button"
            aria-expanded={disabled ? undefined : expanded}
            aria-label={isIcon ? 'New category' : undefined}
            title={isIcon ? 'New category' : undefined}
            onClick={onClick}
            disabled={disabled}
            data-new-category
            className={isIcon ? ICON_CLASSES : BUTTON_CLASSES}
        >
            <Icon name="add-feed" size="inline" />
            {!isIcon && 'New category'}
        </button>
    );
}

// What has been typed and picked so far, held by the caller so the panel's and the drawer's copies of the form agree.
export type CreateDraft = { name: string; pickedField: FieldId | null };

type CreateCategoryFormProps = {
    suggestedField: FieldId;
    draft: CreateDraft;
    onDraftChange: (draft: CreateDraft) => void;
    // Resolves to the new row's href, or why it wasn't created; the caller closes the form on success.
    onCreate: (name: string, color: CategoryColor | null) => Promise<CreateResult>;
    onCancel: () => void;
};

export function CreateCategoryForm({ suggestedField, draft, onDraftChange, onCreate, onCancel }: CreateCategoryFormProps) {
    // pickedField is null until the reader picks, so the suggestion follows the list.
    const fieldId = draft.pickedField ?? suggestedField;

    async function create(name: string) {
        const result = await onCreate(name, fieldId === 'none' ? null : fieldId);

        return 'error' in result ? result.error : undefined;
    }

    return (
        <CategoryForm
            label="Name"
            lead={{ label: 'Color', control: <CategoryColorButton value={fieldId} onChange={(pickedField) => onDraftChange({ ...draft, pickedField })} /> }}
            name={draft.name}
            onNameChange={(name) => onDraftChange({ ...draft, name })}
            submitLabel="Create"
            busyLabel="Creating…"
            onSubmit={create}
            onCancel={onCancel}
        />
    );
}
