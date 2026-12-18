'use client';

// Aa (the Text tuner) and ⋯ (the article's menu) at the end of the reader's active bar or Back row, the tuner between
// them in the DOM so Tab goes Aa, the tuner, then ⋯. The other places hold a placeholder of the same size, so nothing moves.

import type { ItemSummary } from '@frontpage/shared';
import { useId, useRef, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useTextSize } from '@/features/preferences/hooks/use-reader-preferences';
import { choiceLabel } from '@/features/preferences/reading-settings';
import { ArticleMenu } from './article-menu';
import { ReaderTuner } from './reader-tuner';

interface ReaderTextControlsProps {
    item: ItemSummary;
    onToggleRead: () => void;
    isTunerOpen: boolean;
    onTunerOpenChange: (open: boolean) => void;
    // The tuner's foot before Done: the link to the Reading page for a reader, nothing for a guest.
    children?: ReactNode;
}

// "Text" and "More" step back below lg and in a cramped docked bar (by its width in em); they stay in the names.
const LABEL = 'max-lg:sr-only @max-[34em]/bar:sr-only';
// Inline content, not flex, so the space between its words stays in its name.
const MORE =
    'min-h-11 flex-none rounded-control px-2.5 text-ui font-bold whitespace-nowrap text-ink hover:bg-ink/6 [&:has(+:popover-open)]:shadow-[inset_0_0_0_1.5px_var(--color-ink)] [&>svg]:inline [&>svg]:align-[-0.2em]';
// Stretched to the bar's height, so the open Aa can reach its foot as the panel's folder tab.
const CONTROLS = 'ml-auto flex flex-none items-center gap-1.5 self-stretch';

export function ReaderTextControls({ item, onToggleRead, isTunerOpen, onTunerOpenChange, children }: ReaderTextControlsProps) {
    const tunerId = useId();
    const aaRef = useRef<HTMLButtonElement>(null);
    const [size] = useTextSize();
    const more = { content: <MoreFace title={item.title} />, className: MORE };

    return (
        <span data-reader-controls className={CONTROLS}>
            <button ref={aaRef} type="button" popoverTarget={tunerId} aria-haspopup="dialog" aria-expanded={isTunerOpen} className="reader-aa">
                <AaFace size={choiceLabel('size', size)} />
            </button>
            <ReaderTuner id={tunerId} aaRef={aaRef} onOpenChange={onTunerOpenChange}>
                {children}
            </ReaderTuner>
            <ArticleMenu item={item} onToggleRead={onToggleRead} trigger={more} />
        </span>
    );
}

// Where the controls aren't: the same boxes, unseen and out of reach.
export function ReaderControlsPlaceholder() {
    return (
        <span aria-hidden="true" inert className={`invisible ${CONTROLS}`}>
            <button type="button" tabIndex={-1} className="reader-aa">
                <AaFace size="100%" />
            </button>
            <button type="button" tabIndex={-1} className={MORE}>
                <MoreFace title="" />
            </button>
        </span>
    );
}

// "Aa Text 100%": its whole visible text is its name. The value keeps room for "200%", so a saved size arriving after
// hydration moves nothing.
function AaFace({ size }: { size: string }) {
    return (
        <>
            <span className="font-display font-extrabold">Aa</span>
            {' '}
            <span className={LABEL}>Text</span>
            {' '}
            <span className="reader-aa-value">{size}</span>
        </>
    );
}

function MoreFace({ title }: { title: string }) {
    return (
        <>
            <Icon name="more" size="text" />
            {' '}
            <span className={LABEL}>More</span>
            <span className="sr-only">{` actions for ${title}`}</span>
        </>
    );
}
