// A busy button (aria-busy) keeps full contrast, because its "…ing" label is the status the reader needs.
// Destructive buttons are never filled, and callers keep them apart from other actions.

import type { ComponentProps } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive';

// "compact" (36px) is for actions inside a dense row, such as an inline rename's Save; everything else is 44px.
// 'grow': at least the regular height, growing when its label wraps (long text, large text sizes).
type ButtonSize = 'regular' | 'compact' | 'grow';

type ButtonProps = ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize };

const BASE_CLASSES =
    'inline-flex items-center gap-2 font-semibold text-ui transition-colors duration-200 disabled:cursor-not-allowed disabled:not-aria-busy:opacity-40 aria-busy:cursor-progress';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: 'rounded-control border-[1.5px] border-transparent bg-ink text-ground hover:bg-ink-2',
    secondary: 'rounded-control border-[1.5px] border-control-edge text-ink hover:border-ink hover:bg-ground-2',
    quiet: 'text-ink underline decoration-1 underline-offset-4 hover:decoration-2',
    destructive: 'rounded-control border-[1.5px] border-error text-error hover:bg-ground-2',
};

// `type` defaults to "button" so it never submits a form by accident.
export function Button({ variant = 'primary', size = 'regular', className = '', type = 'button', ...props }: ButtonProps) {
    return <button type={type} className={buttonClassName(variant, className, size)} {...props} />;
}

// For a link that should look like a button.
export function buttonClassName(variant: ButtonVariant, extra = '', size: ButtonSize = 'regular'): string {
    const height = size === 'compact' ? 'h-9' : size === 'grow' ? 'min-h-11 py-2.5' : 'h-11';
    // A quiet button is underlined text: it takes no side padding.
    const padding = variant === 'quiet' ? '' : size === 'compact' ? 'px-3' : 'px-5';

    return `${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${height} ${padding} ${extra}`;
}
