// The line over the rows: what the view lists, then (on Feeds) its sort and, on wider screens, Select; phones keep
// Select in the tools row.

import type { ReactNode } from 'react';
import { SelectButton } from './manager-toolbar';

interface ListHeadProps {
    count: string;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    children?: ReactNode;
}

export function ListHead({ count, isSelecting, onSelecting, children }: ListHeadProps) {
    return (
        <div data-list-head className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
            <p className="mr-auto text-ui text-ink-2">{count}</p>
            {children}
            <SelectButton isSelecting={isSelecting} onSelecting={onSelecting} className="max-sm:hidden" />
        </div>
    );
}
