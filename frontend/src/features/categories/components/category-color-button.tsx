'use client';

// A category's colour button (Settings' new-category form, the sidebar's row editor), opening the colour grid with focus
// on the picked colour. A colour is always picked; picking closes the grid, and Escape closes just the grid.

import { useId, useRef, useState } from 'react';
import { PopoverMenu } from '@/components/ui/popover-menu';
import { Icon } from '@/components/ui/icon';
import { fieldOrNone, type FieldId } from '../fields';
import { FieldPicker } from './field-picker';

interface CategoryColorButtonProps {
    value: FieldId;
    onChange: (fieldId: FieldId) => void;
    // Whose colour it is, for screen readers ("Color for Design").
    legend?: string;
    // In place of the field-like button (the row editor's dot and chevron).
    className?: string;
}

const FIELD_BUTTON =
    'flex h-11 flex-none items-center gap-1 rounded-control border-[1.5px] border-control-edge bg-control-fill px-2.5 text-ink hover:border-ink lg:h-10 pointer-coarse:h-11';

export function CategoryColorButton({ value, onChange, legend = 'the new category', className = FIELD_BUTTON }: CategoryColorButtonProps) {
    const id = useId();
    const gridRef = useRef<HTMLDivElement>(null);
    // The grid stays drawn while closed, so a choice moved to but not saved (Escape) is dropped by drawing it afresh.
    const [closings, setClosings] = useState(0);
    const field = fieldOrNone(value);

    function pick(fieldId: FieldId) {
        onChange(fieldId);
        gridRef.current?.closest<HTMLElement>('[popover]')?.hidePopover();
    }

    return (
        <PopoverMenu
            label="Color"
            placement="field"
            onOpenChange={(open) => {
                if (open)
                    gridRef.current?.querySelector<HTMLElement>('input:checked')?.focus();
                else
                    setClosings((count) => count + 1);
            }}
            trigger={
                <>
                    <span aria-hidden="true" className="field-dot fill-edge size-4 flex-none rounded-full" style={{ background: field.color }} />
                    <Icon name="expand" size="inline" />
                    <span className="sr-only">Color: {field.name}</span>
                </>
            }
            triggerClassName={className}
        >
            <div ref={gridRef}>
                {/* The current colour is the checked swatch, so the heading doesn't name it. */}
                <p className="px-2 pt-1.5 pb-2.5 text-ui font-bold">Color</p>
                <FieldPicker key={closings} name={`${id}-field`} legend={legend} value={value} onChange={pick} />
            </div>
        </PopoverMenu>
    );
}
