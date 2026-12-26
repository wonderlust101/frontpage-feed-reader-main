// Row 5: a list with the app's focus ring on its first article, a search found with two keys, and what a screen reader
// says for that article.

import { ResultList } from '@/components/app-shell/search/result-list';
import type { ResultGroup } from '@/components/app-shell/search/search-results';
import { Icon } from '@/components/ui/icon';
import { feedInitial } from '@/components/ui/feed-tile';
import { READER_HOME } from '@/lib/routes';
import { ALL_UNREAD, SAMPLE_FIELDS, sampleArticles, type SampleArticle } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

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

export function KeyboardPicture() {
    return (
        <div className="landing-ways">
            <LabelledCard tag={{ label: 'Keyboard', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3 }} className="landing-app landing-focused">
                <ListToolbar layout="list" unread={ALL_UNREAD} />
                <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                    <ListPicture articles={ARTICLES} unread={ALL_UNREAD} byline="feed-and-category" />
                </DayPicture>
            </LabelledCard>
            <LabelledCard tag={{ label: 'Ctrl K', icon: 'search', field: 'var(--color-field-leaf)', tilt: 2 }} className="landing-search">
                <p>
                    <Icon name="search" />
                    <span>{QUERY}</span>
                </p>
                <ul>
                    <ResultList group={FOUND} listId="landing-search" query={QUERY} activeIndex={0} onOpen={doNothing} onActivate={doNothing} />
                </ul>
            </LabelledCard>
            <LabelledCard tag={{ label: 'Screen reader', icon: 'sound', field: 'var(--color-field-rose)', tilt: 2 }} className="landing-spoken">
                <p>
                    &ldquo;
                    {SPOKEN.map(({ words, isLink }, index) => (
                        <span key={words}>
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
