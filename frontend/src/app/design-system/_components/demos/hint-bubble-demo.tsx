'use client';

// The bubble beside real controls, once as a tour's step and once as a first-time tip. A button starts each, so the page
// opens without one.

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HintBubble, HintButton, HintLink } from '@/features/hints/components/hint-bubble';
import { ReadDot } from '@/features/items/components/read-dot';

export function HintBubbleDemo() {
    const [shown, setShown] = useState<'step' | 'tip' | null>(null);
    const startRef = useRef<HTMLButtonElement>(null);
    const close = () => setShown(null);

    // A story's dot can't take the focus, so the step hands it back to what started it.
    function endStep() {
        close();
        startRef.current?.focus({ preventScroll: true });
    }

    return (
        <div className="flex flex-col gap-8">
            {/* Far from what it is about, as in the app: Tab goes from Follow into it all the same. */}
            {shown === 'tip' && (
                <HintBubble
                    id="tip"
                    target="demo-follow"
                    title="Found Something Good?"
                    text="Press Follow and its new articles show up on your front page."
                    onEscape={close}
                >
                    <HintButton onClick={close}>Got It</HintButton>
                </HintBubble>
            )}
            <div className="flex flex-wrap gap-4">
                <Button ref={startRef} variant="secondary" onClick={() => setShown('step')}>Show a Step</Button>
                <Button variant="secondary" onClick={() => setShown('tip')}>Show a Tip</Button>
            </div>
            <article className="grid justify-items-start gap-3">
                <span data-tour="demo-story-dot" className="flex items-center text-meta text-muted">
                    <ReadDot isRead={false} />
                    18 min ago
                </span>
                <h4 className="type-title font-semibold">Notes on running small models locally for code review</h4>
            </article>
            {/* Right after what it is about, so Tab goes from its buttons on to what follows. */}
            {shown === 'step' && (
                <HintBubble
                    id="step"
                    target="demo-story-dot"
                    keepClear={(dot) => dot.closest('article')?.querySelector('h4')}
                    takesFocus
                    title="This Dot Means New"
                    text="Open the story and the dot goes away."
                    onEscape={endStep}
                >
                    <span className="mr-auto text-meta">1 of 3</span>
                    <HintLink onClick={endStep}>End Tour</HintLink>
                    <HintButton onClick={endStep}>Next</HintButton>
                </HintBubble>
            )}
            <Button variant="secondary" data-tour="demo-follow" className="self-start" onClick={close}>Follow</Button>
        </div>
    );
}
