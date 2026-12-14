// Primary is Lemon, one per action context; destructive fills red only as a destructive dialog's confirm, kept apart from
// other actions. A busy button (aria-busy) keeps full contrast: its "…ing" label is the status the reader needs.

import type { ComponentProps } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive';

// "compact" (36px) is for actions inside a dense row, such as an inline rename's Save; everything else is 44px.
// 'grow': at least the regular height, growing when its label wraps (long text, large text sizes). 'icon': a 32px square
// for an icon alone, inside a row (the sidebar's row editor's check).
type ButtonSize = 'regular' | 'compact' | 'grow' | 'icon';

type ButtonProps = ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize };

const BASE_CLASSES =
    'inline-flex items-center gap-2 font-semibold text-ui disabled:cursor-not-allowed disabled:not-aria-busy:opacity-40 aria-busy:cursor-progress';

// A filled button is a solid block on a 3px side (links too, so not `enabled:`): under a pointer it lifts 1px onto 4px and
// sinks flat when pressed; the lift and the press glide with the side (150ms).
// A disabled or aria-disabled button neither lifts nor keeps its fill: a disabled control never keeps its Lemon.
const SLAB_PRESS =
    'transition-[translate,box-shadow,background-color,border-color,color] duration-150 ease-out shadow-block not-disabled:not-aria-disabled:hover:-translate-px not-disabled:not-aria-disabled:hover:shadow-block-hover not-disabled:not-aria-disabled:active:translate-0.75 not-disabled:not-aria-disabled:active:shadow-none disabled:not-aria-busy:border-control-edge disabled:not-aria-busy:bg-ground-2 disabled:not-aria-busy:text-ink disabled:not-aria-busy:shadow-none aria-disabled:not-aria-busy:border-control-edge aria-disabled:not-aria-busy:bg-ground-2 aria-disabled:not-aria-busy:text-ink aria-disabled:not-aria-busy:shadow-none';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: `rounded-control border-2 border-on-field bg-field-lemon text-on-field [--block-field:var(--color-field-lemon)] ${SLAB_PRESS}`,
    // An outlined button presses in: it shrinks a touch (150ms) rather than sinking, having no side to sink onto.
    secondary:
        'rounded-control border-[1.5px] border-control-edge text-ink transition-[scale,background-color,border-color,color] duration-150 ease-out hover:border-ink hover:bg-ground-2 not-disabled:not-aria-disabled:active:scale-97',
    quiet: 'text-ink transition-colors duration-200 underline decoration-1 underline-offset-4 hover:decoration-2',
    destructive: `rounded-control border-2 border-on-field bg-destructive text-on-ink [--block-field:var(--color-destructive)] ${SLAB_PRESS}`,
};

// `type` defaults to "button" so it never submits a form by accident.
export function Button({ variant = 'primary', size = 'regular', className = '', type = 'button', ...props }: ButtonProps) {
    return <button type={type} className={buttonClassName(variant, className, size)} {...props} />;
}

// For a link that should look like a button.
export function buttonClassName(variant: ButtonVariant, extra = '', size: ButtonSize = 'regular'): string {
    const height = { regular: 'h-11', compact: 'h-9', grow: 'min-h-11 py-2.5', icon: 'size-8 justify-center' }[size];
    // A quiet button is underlined text: it takes no side padding.
    const padding = variant === 'quiet' || size === 'icon' ? '' : size === 'compact' ? 'px-3' : 'px-5';

    return `${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${height} ${padding} ${extra}`;
}
