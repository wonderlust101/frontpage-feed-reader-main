// The line over the rows: in select mode the box that picks every row shown, then what the view lists, then (on Feeds)
// its sort and, on wider screens, Select; phones keep Select in the tools row.

import type { ReactNode } from 'react';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { SelectButton } from './manager-toolbar';

interface ListHeadProps {
    count: string;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    selectAll: { label: string; checked: boolean; mixed: boolean; onToggle: () => void };
    children?: ReactNode;
}

export function ListHead({ count, isSelecting, onSelecting, selectAll, children }: ListHeadProps) {
    return (
        <div data-list-head className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 sm:pl-2.5">
            {/* In select mode the count is the box's label too, so the box is as easy to hit as a row. */}
            {isSelecting ? (
                <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-3 text-ui text-ink-2">
                    <SelectCheckbox label={selectAll.label} data-select-all checked={selectAll.checked} mixed={selectAll.mixed} onChange={selectAll.onToggle} />
                    {count}
                </label>
            ) : (
                <p className="mr-auto text-ui text-ink-2">{count}</p>
            )}
            {children}
            <SelectButton isSelecting={isSelecting} onSelecting={onSelecting} className="max-sm:hidden" />
        </div>
    );
}
