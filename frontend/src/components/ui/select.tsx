// A native <select> drawn like the text field, so phones keep their own picker. Disabled, it takes a tonal step rather
// than fading, so its value stays readable, and loses its chevron, so it doesn't look like it opens.

import type { ComponentProps } from 'react';
import { Icon } from './icon';

type SelectProps = Omit<ComponentProps<'select'>, 'id'> & {
    id: string;
    label: string;
};

export function Select({ id, label, className = '', children, ...selectProps }: SelectProps) {
    return (
        <div className={`flex flex-col gap-2 ${className}`}>
            <label htmlFor={id} className="text-ui font-semibold">
                {label}
            </label>
            <span className="relative flex items-center">
                <select
                    id={id}
                    className="peer h-12 w-full appearance-none rounded-control border-[1.5px] border-control-edge bg-control-fill pr-12 pl-5 text-field text-ink disabled:cursor-not-allowed disabled:bg-control-locked"
                    {...selectProps}
                >
                    {children}
                </select>
                <Icon name="expand" size="action" className="pointer-events-none absolute right-4 peer-disabled:hidden" />
            </span>
        </div>
    );
}
