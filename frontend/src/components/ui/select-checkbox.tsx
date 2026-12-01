'use client';

// A row's selection box: Checkbox's ink square with its label kept for screen readers only, and a third, mixed state
// ("some of them", a dash) for a select-all box.

import { useEffect, useRef, type ComponentProps } from 'react';
import { CheckMark } from './check-mark';

type SelectCheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'aria-label'> & {
    label: string;
    mixed?: boolean;
};

export function SelectCheckbox({ label, mixed = false, className = '', ...inputProps }: SelectCheckboxProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    // The mixed state exists only as a DOM property, so it is set after render.
    useEffect(() => {
        if (inputRef.current)
            inputRef.current.indeterminate = mixed;
    }, [mixed]);

    return (
        <span className={`relative grid size-5 flex-none place-items-center ${className}`}>
            <input
                ref={inputRef}
                type="checkbox"
                aria-label={label}
                className="select-box peer size-5 cursor-pointer appearance-none rounded-tag border-[1.5px] border-control-edge bg-control-fill checked:border-ink checked:bg-ink indeterminate:border-ink indeterminate:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
                {...inputProps}
            />
            <CheckMark aria-hidden="true" className="select-mark pointer-events-none absolute size-3.5 text-ground opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-0" />
            <span aria-hidden="true" className="select-dash pointer-events-none absolute h-0.5 w-2.5 rounded-full bg-ground opacity-0 peer-indeterminate:opacity-100" />
        </span>
    );
}
