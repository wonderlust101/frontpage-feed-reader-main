// The line over the rows: in select mode the box that picks every row shown, then what the view lists, then its sort and,
// on wider screens, Select (phones keep both in the tools row); under it, over a list of rows, what their columns are.

import type { ReactNode } from 'react';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { SelectButton } from './manager-toolbar';

interface ListHeadProps {
    count: string;
    // A search or filter narrows the list, so the count says how far ("2 of 5 feeds").
    isNarrowed: boolean;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    selectAll: { label: string; checked: boolean; mixed: boolean; onToggle: () => void };
    // The list below has rows, whose columns the head names.
    hasRows: boolean;
    children?: ReactNode;
}

export function ListHead({ count, isNarrowed, isSelecting, onSelecting, selectAll, hasRows, children }: ListHeadProps) {
    return (
        <div data-list-head>
            <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 sm:pl-2.5">
                {/* In select mode the count is the box's label too, so the box is as easy to hit as a row. */}
                {isSelecting ? (
                    <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-3 text-ui text-ink-2">
                        <SelectCheckbox
                            // The words beside it first: voice control goes by them.
                            label={`${count}, ${selectAll.label}`}
                            data-select-all
                            checked={selectAll.checked}
                            mixed={selectAll.mixed}
                            onChange={selectAll.onToggle}
                        />
                        {count}
                    </label>
                ) : (
                    // The whole library's count is the header's (and the tabs') already, so it shows here only when it says
                    // something they don't: how far a search or filter narrows the list.
                    <p className={`mr-auto text-ui text-ink-2 ${isNarrowed ? '' : 'invisible'}`}>{count}</p>
                )}
                {children}
                <SelectButton isSelecting={isSelecting} onSelecting={onSelecting} className="max-sm:hidden" />
            </div>
            {/* For the eye: each row says "14 unread" and "List layout" to a screen reader. A list of its own (`.lib`), so
                the columns line up with the rows' at every width, and go with them on phones; outside the line above, so
                the empty box a phone keeps never adds its gap. */}
            {hasRows && (
                <div aria-hidden="true" className="lib">
                    <div className="lib-columns">
                        <span />
                        <span>Unread</span>
                        <span>Layout</span>
                    </div>
                </div>
            )}
        </div>
    );
}
