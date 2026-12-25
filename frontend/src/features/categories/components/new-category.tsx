'use client';

// New category: "+" at the end of the Categories heading (a labelled button while there are none) and what it opens, the
// sidebar's row editor or Settings' form. Only a name is needed: the suggested colour (the least used) is already picked.

import type { CategoryColor } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import type { FieldId } from '../fields';
import type { CreateDraft, CreateResult } from '../reader-categories';
import { CategoryColorButton } from './category-color-button';
import { CategoryForm } from './category-form';
import { CategoryRowEditor } from './category-row-editor';

// The labelled one is tinted like a row's "⋯" button, the "+" a 32px tool icon like the ⇅ sort beside it; both are
// outlined in high contrast (components.css) and ringed while the editor is open.
const ICON_CLASSES =
    'new-category grid size-8 place-items-center rounded-toggle border-[1.5px] border-transparent text-ink-2 hover:bg-ink/8 hover:text-ink aria-expanded:text-ink aria-expanded:shadow-[inset_0_0_0_1.5px_var(--color-ink)] pointer-coarse:size-11';

const BUTTON_CLASSES =
    'new-category flex h-11 items-center gap-1 rounded-control border-[1.5px] border-transparent bg-ink/8 pr-2.5 pl-2 text-ui font-semibold text-ink hover:bg-ink/12 aria-expanded:shadow-[inset_0_0_0_1.5px_var(--color-ink)] disabled:cursor-progress disabled:opacity-40 lg:h-8 pointer-coarse:h-11';

interface NewCategoryButtonProps {
    expanded?: boolean;
    onClick?: () => void;
    // Drawn, inert, where it shows before something has loaded.
    disabled?: boolean;
    variant?: 'icon' | 'labelled';
}

export function NewCategoryButton({ expanded = false, onClick, disabled = false, variant = 'icon' }: NewCategoryButtonProps) {
    const isIcon = variant === 'icon';

    return (
        <button
            type="button"
            aria-expanded={disabled ? undefined : expanded}
            aria-label={isIcon ? 'New Category' : undefined}
            title={isIcon ? 'New Category' : undefined}
            onClick={onClick}
            disabled={disabled}
            data-new-category
            className={isIcon ? ICON_CLASSES : BUTTON_CLASSES}
        >
            <Icon name="add-feed" size="inline" />
            {!isIcon && 'New Category'}
        </button>
    );
}

interface CreateCategoryFormProps {
    suggestedField: FieldId;
    draft: CreateDraft;
    onDraftChange: (draft: CreateDraft) => void;
    // Resolves to the new row's href, or why it wasn't created; the caller closes the form on success.
    onCreate: (name: string, color: CategoryColor | null) => Promise<CreateResult>;
    onCancel: () => void;
    // The sidebar's row editor, in place of the form.
    isRow?: boolean;
}

export function CreateCategoryForm({ suggestedField, draft, onDraftChange, onCreate, onCancel, isRow = false }: CreateCategoryFormProps) {
    // pickedField is null until the reader picks, so the suggestion follows the list.
    const fieldId = draft.pickedField ?? suggestedField;

    async function create(name: string) {
        const result = await onCreate(name, fieldId === 'none' ? null : fieldId);

        return 'error' in result ? result.error : undefined;
    }

    const pick = (pickedField: FieldId) => onDraftChange({ ...draft, pickedField });

    if (isRow) {
        return (
            <CategoryRowEditor
                label="New Category"
                emptyPrompt="Category name"
                name={draft.name}
                onNameChange={(name) => onDraftChange({ ...draft, name })}
                color={{ value: fieldId, onChange: pick }}
                submitLabel="Create"
                busyLabel="Creating…"
                onSubmit={create}
                onCancel={onCancel}
            />
        );
    }

    return (
        <CategoryForm
            label="Name"
            lead={{ label: 'Color', control: <CategoryColorButton value={fieldId} onChange={pick} /> }}
            name={draft.name}
            onNameChange={(name) => onDraftChange({ ...draft, name })}
            submitLabel="Create"
            busyLabel="Creating…"
            onSubmit={create}
            onCancel={onCancel}
        />
    );
}
