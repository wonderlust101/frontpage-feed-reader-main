// Primary is Lemon, one per action context; destructive fills red only as a destructive dialog's confirm, kept apart from
// other actions. A busy button (aria-busy) keeps full contrast: its "…ing" label is the status the reader needs.

import type { ComponentProps } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive';

// "compact" (36px) is for actions inside a dense row, such as an inline rename's Save; everything else is 44px.
// 'grow': at least the regular height, growing when its label wraps (long text, large text sizes). 'icon': a 32px square
// for an icon alone, inside a row (the sidebar's row editor's check). 'large' (56px) is the landing page's calls to action.
type ButtonSize = 'regular' | 'compact' | 'grow' | 'icon' | 'large';

type ButtonProps = ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize };

const BASE_CLASSES =
    'inline-flex items-center gap-2 font-semibold text-ui disabled:cursor-not-allowed disabled:not-aria-busy:opacity-40 aria-busy:cursor-progress';

// Flat at rest; under a pointer a button rises 1px onto the 2px slab, and pressed it sinks back into it and shrinks a touch
// (150ms). Under reduced motion the slab still shows but nothing moves. A disabled or aria-disabled button never rises.
const SLAB_HOVER =
    'transition-[translate,box-shadow,scale,background-color,border-color,color] duration-150 ease-out not-disabled:not-aria-disabled:hover:-translate-px not-disabled:not-aria-disabled:hover:shadow-slab not-disabled:not-aria-disabled:active:translate-0 not-disabled:not-aria-disabled:active:shadow-none not-disabled:not-aria-disabled:active:scale-97 motion-reduce:not-disabled:not-aria-disabled:hover:translate-0 motion-reduce:not-disabled:not-aria-disabled:active:scale-100';

// A filled button's fill also darkens a touch under a pointer. A disabled or aria-disabled one never keeps its fill: a
// disabled control never keeps its Lemon.
const FILLED_PRESS =
    `${SLAB_HOVER} not-disabled:not-aria-disabled:hover:bg-[oklch(from_var(--block-field)_calc(l_-_0.05)_c_h)] disabled:not-aria-busy:border-control-edge disabled:not-aria-busy:bg-ground-2 disabled:not-aria-busy:text-ink aria-disabled:not-aria-busy:border-control-edge aria-disabled:not-aria-busy:bg-ground-2 aria-disabled:not-aria-busy:text-ink`;

// Red on a dark dialog is too close to it for a near-black edge, so that one takes the outlined button's.
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: `rounded-control border-2 border-on-field bg-field-lemon text-on-field [--block-field:var(--color-field-lemon)] ${FILLED_PRESS}`,
    secondary: `rounded-control border-[1.5px] border-control-edge text-ink hover:border-ink hover:bg-ground-2 ${SLAB_HOVER}`,
    quiet: 'text-ink transition-colors duration-200 underline decoration-1 underline-offset-4 hover:decoration-2',
    destructive: `rounded-control border-2 border-control-edge bg-destructive text-on-ink [--block-field:var(--color-destructive)] ${FILLED_PRESS}`,
};

// `type` defaults to "button" so it never submits a form by accident.
export function Button({ variant = 'primary', size = 'regular', className = '', type = 'button', ...props }: ButtonProps) {
    return <button type={type} className={buttonClassName(variant, className, size)} {...props} />;
}

// For a link that should look like a button.
export function buttonClassName(variant: ButtonVariant, extra = '', size: ButtonSize = 'regular'): string {
    const height = { regular: 'h-11', compact: 'h-9', grow: 'min-h-11 py-2.5', icon: 'size-8 justify-center', large: 'h-14' }[size];
    // A quiet button is underlined text: it takes no side padding.
    const padding = variant === 'quiet' ? '' : { regular: 'px-5', compact: 'px-3', grow: 'px-5', icon: '', large: 'px-7' }[size];

    return `${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${height} ${padding} ${extra}`;
}
