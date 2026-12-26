// The reading preview: a short article set in the article's own tokens, so every change shows at once. The panel is
// often narrower than the longer measures, so a line under it names the length in characters.

import { choiceLabel, type ReadingValues } from '@/features/preferences/reading-settings';

interface SampleArticleProps {
    length: ReadingValues['length'];
}

// About how many characters each measure holds in Onest at body size, measured in the browser.
const CHARACTERS: Record<ReadingValues['length'], number> = { narrow: 58, auto: 69, wide: 82 };

export function SampleArticle({ length }: SampleArticleProps) {
    return (
        <figure className="reading-preview">
            <figcaption className="mb-2 text-meta font-semibold text-ink-2">Reading Preview</figcaption>
            <div className="reading-preview-panel">
                <p className="sample-article-title">Why your stock tastes flat, and the one-hour fix</p>
                <p className="sample-article-byline">Sunday Skillet · 6 min read</p>
                <div className="sample-article-body">
                    <p>
                        Roast the bones until they are properly brown, keep the pot just below a simmer, and hold the salt until the very end. We tried four
                        methods side by side, and the slow, quiet one won every time.
                    </p>
                    <p>Skimming matters less than you would think. What matters is patience: gentle heat pulls the flavour out without clouding the broth.</p>
                </div>
            </div>
            <p className="mt-2 text-meta text-ink-2">
                Line length: {choiceLabel('length', length)}, about {CHARACTERS[length]} characters a line.
            </p>
        </figure>
    );
}
