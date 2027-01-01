// A list or page with nothing in it: why, what to do, and a sticker; under them, rows to come as hollow outlines (grey bars mean
// loading). On a narrow page the sticker sits on those rows, or over the headline when there are none.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { Decal, field } from './decal';

interface EmptyPageProps {
    title: string;
    line: ReactNode;
    icon: IconName;
    // The round sticker's colour, by its field's name, and the small square one's.
    color: string;
    squareColor?: string;
    // The page's own colour as CSS: no sticker wears it, so none can pass for the category.
    pageColor?: string;
    // Whether rows will come here: draws their outline.
    hasRows?: boolean;
    // On a page of its own: its title is the page's.
    isAlone?: boolean;
    // What to do about it.
    children?: ReactNode;
}

// Stands in for a sticker that would wear the page's colour.
const SPARE = field('rose');

const ROUND = 'rounded-full [--sticker-edge-color:light-dark(var(--color-on-field),var(--color-paper))]';
const DRIFT: [string, string] = ['-6px', '4px'];

// Each row's two bars, as wide as a failed row's, fainter down the list.
const ROWS = [
    { title: '78%', line: '46%', opacity: 1 },
    { title: '62%', line: '34%', opacity: 0.6 },
    { title: '70%', line: '40%', opacity: 0.28 },
];

const HOLLOW = 'rounded-tag border-[1.5px] border-dashed border-muted';

export function EmptyPage({ title, line, icon, color, squareColor = 'sky', pageColor, hasRows = false, isAlone = false, children }: EmptyPageProps) {
    const Heading = isAlone ? 'h1' : 'h2';
    const paint = (name: string) => (field(name) === pageColor ? SPARE : field(name));

    return (
        <div className="@container/empty">
            <div className="sticker-field pt-5.5 pb-2.5 @min-[38em]/empty:pt-7.5">
                <div className="relative @min-[38em]/empty:flex @min-[38em]/empty:items-start @min-[38em]/empty:gap-10">
                    <div className="min-w-0 @min-[38em]/empty:max-w-[34rem]">
                        {!hasRows && <Decal field={paint(color)} icon={icon} tilt={8} drift={DRIFT} className={`${ROUND} relative! mb-3.5 ml-0.5 size-18 border-[2.5px] @min-[38em]/empty:hidden`} />}
                        <Heading tabIndex={isAlone ? -1 : undefined} className="type-state-page text-balance wrap-anywhere">{title}</Heading>
                        <p className="mt-2 text-ui text-balance text-ink-2">{line}</p>
                        {children && <div className="mt-4.5 flex flex-wrap items-center gap-x-3 gap-y-2.5">{children}</div>}
                    </div>
                    <div aria-hidden="true" className="relative ml-auto h-32 w-57.5 flex-none @max-[38em]/empty:hidden">
                        <Decal field={paint(color)} icon={icon} tilt={8} drift={DRIFT} className={`${ROUND} top-0 right-1.5 size-29 border-3`} />
                        <Decal
                            field={paint(squareColor)}
                            icon="article"
                            tilt={-9}
                            drift={['5px', '-4px']}
                            className="top-11 right-35.5 size-16.5 rounded-[20%] border-[2.5px] [--sticker-edge-color:light-dark(var(--color-on-field),var(--color-paper))]"
                        />
                    </div>
                </div>
                {hasRows && (
                    <div aria-hidden="true" className="relative mt-6.5 @min-[38em]/empty:mt-7.5">
                        <Decal field={paint(color)} icon={icon} tilt={8} drift={DRIFT} className={`${ROUND} top-5 right-0.5 z-1 size-18 border-[2.5px] @min-[38em]/empty:hidden`} />
                        {ROWS.map((row) => (
                            <div key={row.title} className="flex items-center gap-3.5 border-t-[1.5px] border-dashed border-muted py-4 @min-[36em]/empty:gap-5" style={{ opacity: row.opacity }}>
                                <span className="grid size-9.5 flex-none place-items-center rounded-full border-2 border-dashed border-muted text-muted">
                                    <Icon name="feed" className="size-4.75" />
                                </span>
                                <span className="grid flex-1 gap-2.5">
                                    <span className={`${HOLLOW} h-4`} style={{ width: row.title }} />
                                    <span className={`${HOLLOW} h-2.75`} style={{ width: row.line }} />
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
