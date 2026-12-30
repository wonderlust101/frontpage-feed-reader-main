// A native checkbox drawn as an ink square; the whole label is the hit area. Forced colours drop the ink, so the ticked box
// takes their own highlight.

import type { ComponentProps } from 'react';
import { CheckMark } from './check-mark';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'id'> & {
    id: string;
    label: string;
    hint?: string;
};

export function Checkbox({ id, label, hint, className = '', ...inputProps }: CheckboxProps) {
    const hintId = hint ? `${id}-hint` : undefined;
    // The hint is in the <label>, so a press on it counts; the name is the label's own words, or it would be read twice.
    const labelId = hint ? `${id}-label` : undefined;

    return (
        <label htmlFor={id} className={`grid cursor-pointer grid-cols-[1.25rem_1fr] items-start gap-x-3 gap-y-1 py-1 ${className}`}>
            <span className="relative mt-0.5 grid size-5 place-items-center">
                <input
                    id={id}
                    type="checkbox"
                    aria-labelledby={labelId}
                    aria-describedby={hintId}
                    className="peer size-5 cursor-pointer appearance-none rounded-tag border-[1.5px] border-control-edge bg-control-fill checked:border-ink checked:bg-ink disabled:cursor-not-allowed disabled:opacity-40 forced-colors:checked:bg-[Highlight]"
                    {...inputProps}
                />
                <CheckMark aria-hidden="true" className="pointer-events-none absolute size-3.5 text-ground opacity-0 peer-checked:opacity-100 forced-colors:[color:HighlightText]" />
            </span>
            <span id={labelId} className="text-ui font-semibold">{label}</span>
            {hint && (
                <span id={hintId} className="col-start-2 text-meta text-ink-2">
                    {hint}
                </span>
            )}
        </label>
    );
}
