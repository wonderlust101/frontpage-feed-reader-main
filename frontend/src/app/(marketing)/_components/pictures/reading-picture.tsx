// Row 3: an open article beside the reader's own Text Settings, as large and as loose as they say, and on the widest
// screens the same in Lexend. In its scene the settings change and the article follows.

import type { CSSProperties } from 'react';
import { ArticleView, ArticleViewByline } from '@/features/items/components/article-view';
import { TextControls } from '@/features/preferences/components/text-controls';
import { READER_HOME } from '@/lib/routes';
import { useScene } from '../../_hooks/use-scene';
import { arrivalAt } from '../../_lib/arrival';
import { LabelledCard } from './labelled-card';

const PARAGRAPHS = [
    'Most home stock is thin for one reason: it goes from cold bones to hard boil in ten minutes. The fat breaks up, the liquid turns cloudy, and the good part never leaves the bone.',
    'So we tried four ways of slowing down. Roasting first won every time, even with the cheapest chicken backs in the shop.',
    'Give it forty minutes in a hot oven, then an hour in water that barely moves. Salt at the very end, never before.',
    'The other surprise was the lid. Leaving it half off kept the water just under a simmer without anyone standing guard, and the flavor came out deeper for it.',
    'Strain it, cool it fast, and freeze what you won’t use this week. Next time you make soup, taste it before you reach for the salt.',
    'If you only change one thing, change the start. A cold pan, cold water and patient heat did more for the cheap bones than any herb we tried.',
];

// The settings at each step: the text grows twice, then its lines get more room. By name, landing.css presses the button. The last is the still picture's.
const LOOKS = [
    { name: 'small', size: '90', scale: 0.9, spacing: 'auto', leading: 1.6 },
    { name: 'small', size: '90', scale: 0.9, spacing: 'auto', leading: 1.6 },
    { name: 'regular', size: 'auto', scale: 1, spacing: 'auto', leading: 1.6 },
    { name: 'large', size: '125', scale: 1.25, spacing: 'auto', leading: 1.6 },
    { name: 'loose', size: '125', scale: 1.25, spacing: 'loose', leading: 1.75 },
] as const;
const CUES = [0, 500, 1050, 1700, 2250];
const LARGE_STEP = 3;

export function ReadingPicture() {
    const { ref, step } = useScene<HTMLDivElement>(CUES);
    const look = LOOKS[step ?? LOOKS.length - 1]!;

    return (
        <div ref={ref} className="landing-reading" data-scene={step === null ? undefined : look.name}>
            <LabelledCard isMoving className="landing-article">
                <Article {...look} />
            </LabelledCard>
            <LabelledCard from="widest" tag={{ label: 'Or in Lexend', icon: 'reading-face', field: 'var(--color-field-aqua)', tilt: 3 }} className="landing-article landing-lexend">
                <Article {...look} />
            </LabelledCard>
            <LabelledCard tag={{ label: 'Your size', icon: 'reading-face', field: 'var(--color-field-lilac)', tilt: -4, arrival: arrivalAt(step, LARGE_STEP) }} className="landing-settings">
                <p className="text-ui font-bold">Text Settings</p>
                <TextControls values={{ size: look.size, face: 'auto', spacing: look.spacing, length: 'auto' }} onChange={doNothing} />
            </LabelledCard>
        </div>
    );
}

function Article({ scale, leading }: { scale: number; leading: number }) {
    return (
        <ArticleView
            titleAs="h3"
            title="Why your stock tastes flat, and the one-hour fix"
            byline={<ArticleViewByline feed={{ id: 'Sunday Skillet', title: 'Sunday Skillet', iconUrl: null }} feedHref={READER_HOME} itemId="sample-stock" color="var(--color-field-lemon)" author="Ines Moreau" />}
        >
            {/* A new box for each look, so each fades in (landing.css). */}
            <div key={`${scale} ${leading}`} className="article-body" style={{ '--sample-scale': scale, '--sample-leading': leading } as CSSProperties}>
                {PARAGRAPHS.map((text) => (
                    <p key={text}>{text}</p>
                ))}
            </div>
        </ArticleView>
    );
}

// The picture is inert, so its controls can't be used.
function doNothing() {}
