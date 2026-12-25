// The add-feed dialog's fields for a category made with the feed: its name and its color.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import type { RefObject } from 'react';
import { TextField } from '@/components/ui/text-field';
import { FieldPicker } from '@/features/categories/components/field-picker';
import type { FieldId } from '@/features/categories/fields';

interface NewCategoryFieldsProps {
    id: string;
    nameRef: RefObject<HTMLInputElement | null>;
    name: string;
    onNameChange: (name: string) => void;
    // Why the name can't be used.
    problem: string | null;
    field: FieldId;
    onFieldChange: (field: FieldId) => void;
    // While a search runs.
    isLocked: boolean;
}

export function NewCategoryFields({ id, nameRef, name, onNameChange, problem, field, onFieldChange, isLocked }: NewCategoryFieldsProps) {
    return (
        <div className="mt-5 flex flex-col gap-5">
            <TextField
                ref={nameRef}
                id={`${id}-new-category`}
                label="Category name"
                autoComplete="off"
                maxLength={MAX_CATEGORY_NAME_LENGTH}
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                readOnly={isLocked}
                error={problem ?? undefined}
            />
            <div className="flex flex-col gap-2">
                {/* Seen only: the swatches' fieldset names itself for a screen reader. */}
                <p aria-hidden="true" className="text-ui font-semibold">
                    Color
                </p>
                <FieldPicker saves="on-change" layout="wrap" name={`${id}-color`} legend={name.trim() || 'the new category'} value={field} onChange={onFieldChange} disabled={isLocked} />
            </div>
        </div>
    );
}
