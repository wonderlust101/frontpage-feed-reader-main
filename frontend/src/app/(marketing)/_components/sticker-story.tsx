'use client';

// The sample section and the stickers that become it: held in one box, so they stay together while the page holds still.
// The box is only that; the story itself comes in after the first paint (use-sticker-story.ts).

import type { ReactNode } from 'react';
import { useStickerStory } from '../_hooks/use-sticker-story';

export function StickerStory({ desk, children }: { desk: ReactNode; children: ReactNode }) {
    const ref = useStickerStory<HTMLDivElement>();

    return (
        <div ref={ref} className="landing-pin">
            <div className="landing-stage">
                {desk}
                {children}
            </div>
        </div>
    );
}
