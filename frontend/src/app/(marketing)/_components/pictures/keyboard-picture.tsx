// Row 5: the app's focus ring, a search found with two keys, and what a screen reader says. In its scene the ring steps
// over the toolbar to the article, whose words then light up one by one.

import { ResultList } from '@/components/app-shell/search/result-list';
import type { ResultGroup } from '@/components/app-shell/search/search-results';
import { Icon } from '@/components/ui/icon';
import { feedInitial } from '@/components/ui/feed-tile';
import { useIsApplePlatform } from '@/lib/hooks/use-is-apple-platform';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { READER_HOME } from '@/lib/routes';
import { ALL_UNREAD, SAMPLE_FIELDS, sampleArticles, type SampleArticle } from '../../_data/sample-front-page';
import { useScene } from '../../_hooks/use-scene';
import { PHONE } from '../../_lib/phone';
import { arrivalAt } from '../../_lib/arrival';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { LayoutsDrawing, ListToolbar, type ToolbarStop } from './list-toolbar';

interface SpokenPart {
    words: string;
    isLink: boolean;
}

const ARTICLES = sampleArticles(['tuesday', 'beans', 'clock', 'driver']);
const SPOKEN = spokenParts(ARTICLES[0]!);

const QUERY = 'skil';
const FOUND: ResultGroup = {
    label: 'Feeds',
    options: [{ index: 0, title: 'Sunday Skillet', detail: 'Cooking', href: READER_HOME, lead: { tile: feedInitial('Sunday Skillet'), color: SAMPLE_FIELDS.Cooking } }],
};

// Where the ring is at each step; from the fifth on it is on the article.
const STOPS: (ToolbarStop | null)[] = [null, null, 'unread', 'layout', 'mark-read'];
const FIRST_WORD_STEP = STOPS.length + 1;
// All said while the row is still held (row-catch.ts).
const TO_ARTICLE = 1020;
// Each part waits for the one before it, and the title is the longest to say.
const WORDS = [120, 260, 630, 770];
const CUES = [0, 270, 520, 770, TO_ARTICLE, ...WORDS.map((after) => TO_ARTICLE + after), 2100];
// A phone's list has no toolbar (landing.css), so it goes straight to the article.
const PHONE_CUES = CUES.map((at) => (at === 0 ? 0 : Math.max(270, at - 750)));

export function KeyboardPicture() {
    const isPhone = useMediaQuery(PHONE, false);
    const isMac = useIsApplePlatform();
    const { ref, step } = useScene<HTMLDivElement>(isPhone ? PHONE_CUES : CUES);
    const stop = step === null ? null : STOPS[step];
    const isOnArticle = step === null || step >= STOPS.length;

    return (
        <div ref={ref} className="landing-ways" data-scene={step === null ? undefined : isOnArticle ? 'article' : 'toolbar'}>
            <LabelledCard tag={{ label: 'Keyboard', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3 }} className="landing-app landing-focused">
                <ListToolbar unread={ALL_UNREAD} focused={stop}>
                    <LayoutsDrawing layout="list" isFocused={stop === 'layout'} />
                </ListToolbar>
                <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                    <ListPicture articles={ARTICLES} unread={ALL_UNREAD} byline="feed-and-category" />
                </DayPicture>
            </LabelledCard>
            <LabelledCard tag={{ label: isMac ? '⌘K' : 'Ctrl K', icon: 'search', field: 'var(--color-field-leaf)', tilt: 2 }} className="landing-search">
                <p>
                    <Icon name="search" />
                    <span>{QUERY}</span>
                </p>
                <ul>
                    <ResultList group={FOUND} listId="landing-search" query={QUERY} activeIndex={0} onOpen={doNothing} onActivate={doNothing} />
                </ul>
            </LabelledCard>
            <LabelledCard tag={{ label: 'Screen reader', icon: 'sound', field: 'var(--color-field-rose)', tilt: 2, arrival: arrivalAt(step, STOPS.length) }} className="landing-spoken">
                <p>
                    &ldquo;
                    {SPOKEN.map(({ words, isLink }, index) => (
                        <span key={words} data-unsaid={(step !== null && step < FIRST_WORD_STEP + index) || undefined}>
                            {words}
                            {isLink ? <em>, link.</em> : '.'}
                            {index < SPOKEN.length - 1 ? ' ' : '\u201d'}
                        </span>
                    ))}
                </p>
            </LabelledCard>
        </div>
    );
}

// What the reader's row gives a screen reader for one unread article, up to its summary. A test reads it off the shipped row.
export function spokenParts({ title, source, category, time }: SampleArticle): SpokenPart[] {
    return [
        { words: time, isLink: false },
        { words: `Unread, ${title}`, isLink: true },
        { words: source, isLink: true },
        { words: category, isLink: true },
    ];
}

// The picture is inert, so its search can't be used.
function doNothing() {}
