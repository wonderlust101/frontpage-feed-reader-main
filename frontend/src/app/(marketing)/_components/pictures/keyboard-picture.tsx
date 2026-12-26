// Row 5: a list with the app's focus ring on its first article, and the words a screen reader gets for the list.

import { sampleArticles, type SampleArticle } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

interface SpokenPart {
    role: 'Text' | 'Heading, link' | 'Link' | 'Button';
    words: string;
}

const UNREAD = 3;
const ARTICLES = sampleArticles(['stock', 'midfielder', 'library', 'tuesday']);
// The first article in full, then the start of the next: enough to see it carries on.
const SPOKEN = ARTICLES.flatMap(spokenParts).slice(0, 10);

export default function KeyboardPicture() {
    return (
        <div className="landing-ways">
            <LabelledCard tag={{ label: 'Keyboard', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3 }} className="landing-app landing-focused">
                <ListToolbar layout="list" unread={UNREAD} />
                <DayPicture field="var(--color-field-lemon)" unread={UNREAD}>
                    <ListPicture articles={ARTICLES} unread={UNREAD} byline="feed-and-category" />
                </DayPicture>
            </LabelledCard>
            <LabelledCard tag={{ label: 'Screen reader', icon: 'sound', field: 'var(--color-field-rose)', tilt: 2 }} className="landing-spoken">
                <ul>
                    {SPOKEN.map(({ role, words }, index) => (
                        <li key={index}>
                            <span>{role}</span>
                            <b>{words}</b>
                        </li>
                    ))}
                </ul>
            </LabelledCard>
        </div>
    );
}

// What the reader's row gives a screen reader for one unread article, in order. A test reads it off the shipped row.
export function spokenParts({ title, summary, source, category, time }: SampleArticle): SpokenPart[] {
    return [
        { role: 'Text', words: time },
        { role: 'Heading, link', words: `Unread, ${title}` },
        { role: 'Link', words: source },
        { role: 'Link', words: category },
        // The first sentence stands for the summary, which is read in full.
        { role: 'Text', words: `${summary.split('. ')[0]}…` },
        { role: 'Button', words: `Actions for ${title}` },
    ];
}
