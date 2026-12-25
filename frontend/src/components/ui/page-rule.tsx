// The 3px rule in the page's colour under a list page's header. A feed's health ends it in the status pill: red dashes
// for broken, amber dots for quiet. Forced colours turn the lines into borders (solid, dashed or dotted).

import { StatusPill } from './status-pill';

interface PageRuleProps {
    color: string;
    status?: { tone: 'broken' | 'quiet'; pill: string };
}

const SOLID = 'h-[3px] rounded-full [forced-color-adjust:none] forced-colors:border-t-[3px] forced-colors:border-[CanvasText]';
// "No color" (NO_FIELD in features/categories/fields.ts): its pale fill read like an empty bar, so it draws the 1.5px ink
// rule instead, in the same 3px box, so nothing moves when a category's colour arrives.
const NO_COLOR = 'var(--color-field-none)';

// All Items and a category draw the ink rule too: their colour is on the day stripes just below, and two coloured rules
// that close together framed nothing. A feed's rule keeps its colour, where it carries the feed's health.
export const RULE_INK = NO_COLOR;

// The colour to pass while a page's category is still unknown: the soft placeholder fill, never the firm ink rule, which
// would read as "No color" and then flip to the real colour.
export const RULE_PENDING = 'var(--color-skeleton)';
const INK_RULE = 'h-[3px] border-t-[1.5px] border-rule forced-colors:border-[CanvasText]';

export function PageRule({ color, status }: PageRuleProps) {
    const solid = color === NO_COLOR ? { className: INK_RULE } : { className: SOLID, style: { background: color } };

    if (!status)
        return <div aria-hidden="true" {...solid} />;

    const broken = status.tone === 'broken';

    // The pill repeats the words the chip or the stale line carries, so the whole rule stays out of the reader's way.
    // The solid line gives way first; the pill only truncates when it alone outgrows the row less the dashes and gaps.
    return (
        <div aria-hidden="true" className="flex items-center gap-2">
            <div {...solid} className={`${solid.className} min-w-0 ${broken ? 'basis-[60%]' : 'basis-[80%]'}`} />
            <div
                className={`min-w-10 flex-1 border-t-[3px] forced-colors:border-[CanvasText] ${broken ? 'border-dashed border-error forced-colors:border-dashed' : 'border-dotted border-warning forced-colors:border-dotted'}`}
            />
            <StatusPill icon={broken ? 'error' : 'quiet'} disc="var(--color-paper)" className="max-w-[calc(100%-3.5rem)] shrink-0">
                {status.pill}
            </StatusPill>
        </div>
    );
}
