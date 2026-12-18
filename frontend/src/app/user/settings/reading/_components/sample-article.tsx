// The Text sample: a flat card set through the article's own tokens (reading face, --leading-body, --measure), so each
// change shows at once. In one column it pins under the section bar as a short strip while the tuner scrolls under it.

import { useRef } from 'react';
import { choiceLabel, type ReadingValues } from '@/features/preferences/reading-settings';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';

interface SampleArticleProps {
    length: ReadingValues['length'];
    isLengthOpen: boolean;
}

// About how many characters each measure holds in Onest at body size, measured in the browser.
const CHARACTERS: Record<ReadingValues['length'], number> = { narrow: 58, auto: 69, wide: 82 };

export function SampleArticle({ length, isLengthOpen }: SampleArticleProps) {
    const sampleRef = useRef<HTMLDivElement>(null);

    usePinnedHeight(sampleRef, '--sample-strip-h');

    return (
        <div ref={sampleRef} role="figure" aria-label="Sample article" className="sample-article">
            <p className="sample-article-title">Why your stock tastes flat, and the one-hour fix</p>
            <p className="sample-article-byline">Slow Kitchen · 6 min read</p>
            <div className="sample-article-body">
                <p>
                    Roast the bones until they are properly brown, keep the pot just below a simmer, and hold the salt until the very end. We tried four
                    methods side by side, and the slow, quiet one won every time.
                </p>
                <p>Skimming matters less than you would think. What matters is patience: gentle heat pulls the flavour out without clouding the broth.</p>
            </div>
            <p className="sample-article-measure">
                Line length: {choiceLabel('length', length)}, about {CHARACTERS[length]} characters a line.
                {!isLengthOpen && ' Open Length to see it at full width.'}
            </p>
        </div>
    );
}
