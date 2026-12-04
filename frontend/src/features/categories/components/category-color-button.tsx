'use client';

// The new-category form's colour: a field-height button with the picked colour's dot, opening the colour grid under
// it with focus on the picked colour. A colour is always picked (the suggested one at first), so the button only ever
// changes it; picking closes it, and Escape closes just the grid.

import { useId, useRef, useState } from 'react';
import { ShellMenu } from '@/components/app-shell/shell-menu';
import { Icon } from '@/components/ui/icon';
import { fieldOrNone, type FieldId } from '../fields';
import { FieldPicker } from './field-picker';

interface CategoryColorButtonProps {
    value: FieldId;
    onChange: (fieldId: FieldId) => void;
}

export function CategoryColorButton({ value, onChange }: CategoryColorButtonProps) {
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
        <ShellMenu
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
            triggerClassName="flex h-11 flex-none items-center gap-1 rounded-control border-[1.5px] border-control-edge bg-control-fill px-2.5 text-ink hover:border-ink lg:h-10 pointer-coarse:h-11"
        >
            <div ref={gridRef}>
                {/* The current colour is the checked swatch, so the heading doesn't name it. */}
                <p className="px-2 pt-1.5 pb-2.5 text-ui font-bold">Color</p>
                <FieldPicker key={closings} name={`${id}-field`} legend="the new category" value={value} onChange={pick} />
            </div>
        </ShellMenu>
    );
}
