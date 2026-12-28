// An article's quiet pattern: seven soft shapes in its category's colour (the box's currentColor), or faint ink lines with no
// colour, so a grey band never reads as a loading skeleton. Decorative only.

import { quietShapes, type Shape } from '@/lib/quiet-pattern';

// Drawn on a box this wide (the mock's card) and sliced to fit the real one, so it scales like a picture would.
const WIDTH = 300;
// The sticker's corner on that box: its largest size, its 12px inset and 8px round it, on the narrowest picture.
const STICKER_CORNER = 90;

export function QuietPattern({ seed, height, isInk }: { seed: string; height: number; isInk: boolean }) {
    return (
        <svg aria-hidden="true" data-pattern={isInk ? 'ink' : 'field'} viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
            {quietShapes(seed, WIDTH, height, { x: WIDTH - STICKER_CORNER, y: height - STICKER_CORNER }).map((shape, index) => (
                // A seed always draws the same seven, in order, so their places are their keys.
                <ShapeMark key={index} shape={shape} isInk={isInk} />
            ))}
        </svg>
    );
}

// Ink lines (stone): fills at 0.09 and rings a 3-wide stroke at 0.55; a colour keeps the mock's own strengths. Fills carry
// data-fill for the dark theme's rule in components.css.
function ShapeMark({ shape, isInk }: { shape: Shape; isInk: boolean }) {
    const { cx, cy, r } = shape;
    const fillOpacity = isInk ? 0.09 : shape.opacity;

    if (shape.kind === 'ring')
        return <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth={isInk ? 3 : 4} opacity={isInk ? 0.55 : shape.opacity} />;

    if (shape.kind === 'circle')
        return <circle data-fill cx={cx} cy={cy} r={r} fill="currentColor" opacity={fillOpacity} />;

    // The turn sits on a group, so the dark rule's scale on the lozenge stays about its own centre.
    return (
        <g transform={`rotate(${shape.rotate} ${cx} ${cy})`}>
            <rect data-fill x={cx - r} y={cy - r / 2} width={r * 2} height={r} rx={r / 2} fill="currentColor" opacity={fillOpacity} />
        </g>
    );
}
