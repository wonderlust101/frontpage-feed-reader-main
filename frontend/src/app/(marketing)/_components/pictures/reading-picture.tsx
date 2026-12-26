// Row 3: an open article beside the reader's own Text Settings, as large and as loose as they say (landing.css), and on
// the widest screens the same article in Lexend.

import { ArticleView, ArticleViewByline } from '@/features/items/components/article-view';
import { TextControls } from '@/features/preferences/components/text-controls';
import { READER_HOME } from '@/lib/routes';
import { LabelledCard } from './labelled-card';

const PARAGRAPHS = [
    'Most home stock is thin for one reason: it goes from cold bones to hard boil in ten minutes. The fat breaks up, the liquid turns cloudy, and the good part never leaves the bone.',
    'So we tried four ways of slowing down. Roasting first won every time, even with the cheapest chicken backs in the shop.',
    'Give it forty minutes in a hot oven, then an hour in water that barely moves. Salt at the very end, never before.',
    'The other surprise was the lid. Leaving it half off kept the water just under a simmer without anyone standing guard, and the flavor came out deeper for it.',
    'Strain it, cool it fast, and freeze what you won’t use this week. Next time you make soup, taste it before you reach for the salt.',
    'If you only change one thing, change the start. A cold pan, cold water and patient heat did more for the cheap bones than any herb we tried.',
];

export function ReadingPicture() {
    return (
        <div className="landing-reading">
            <LabelledCard className="landing-article">
                <Article />
            </LabelledCard>
            <LabelledCard from="widest" tag={{ label: 'Or in Lexend', icon: 'reading-face', field: 'var(--color-field-aqua)', tilt: 3 }} className="landing-article landing-lexend">
                <Article />
            </LabelledCard>
            <LabelledCard tag={{ label: 'Your size', icon: 'reading-face', field: 'var(--color-field-lilac)', tilt: -4 }} className="landing-settings">
                <p className="text-ui font-bold">Text Settings</p>
                <TextControls values={{ size: '125', face: 'auto', spacing: 'loose', length: 'auto' }} onChange={doNothing} />
            </LabelledCard>
        </div>
    );
}

function Article() {
    return (
        <ArticleView
            titleAs="h3"
            title="Why your stock tastes flat, and the one-hour fix"
            byline={<ArticleViewByline feed={{ id: 'Sunday Skillet', title: 'Sunday Skillet', iconUrl: null }} feedHref={READER_HOME} itemId="sample-stock" color="var(--color-field-lemon)" author="Ines Moreau" />}
        >
            <div className="article-body">
                {PARAGRAPHS.map((text) => (
                    <p key={text}>{text}</p>
                ))}
            </div>
        </ArticleView>
    );
}

// The picture is inert, so its controls can't be used.
function doNothing() {}
