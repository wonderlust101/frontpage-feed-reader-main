// The 3px rule in the page's colour under a page's header. Forced colours turn it into a border.

const SOLID = 'h-[3px] rounded-full [forced-color-adjust:none] forced-colors:border-t-[3px] forced-colors:border-[CanvasText]';
// "No color" (NO_FIELD in features/categories/fields.ts): its pale fill read like an empty bar, so it draws the 1.5px ink
// rule instead, in the same 3px box, so nothing moves when a category's colour arrives.
const NO_COLOR = 'var(--color-field-none)';

// A list page draws the ink rule too: its colour is on the day stripes just below, and two coloured rules that close
// together framed nothing.
export const RULE_INK = NO_COLOR;

// The colour to pass while a page's category is still unknown: the soft placeholder fill, never the firm ink rule, which
// would read as "No color" and then flip to the real colour.
export const RULE_PENDING = 'var(--color-skeleton)';
const INK_RULE = 'h-[3px] border-t-[1.5px] border-rule forced-colors:border-[CanvasText]';

export function PageRule({ color }: { color: string }) {
    const line = color === NO_COLOR ? { className: INK_RULE } : { className: SOLID, style: { background: color } };

    return <div aria-hidden="true" {...line} />;
}
