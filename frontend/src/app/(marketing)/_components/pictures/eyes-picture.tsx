// Row 4: one page, half in light and half in dark, over two close-ups of the same story in dark, the second in the app's
// high contrast. Each box asks for its look with a scope (tokens.css), so it is the app's own, not a copy.

import { sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard, Tag } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';

const UNREAD = 3;
const ARTICLES = sampleArticles(['stock', 'midfielder', 'library', 'tuesday']);
const CLOSE_UP = sampleArticles(['midfielder']);

export default function EyesPicture() {
    return (
        <div className="landing-eyes">
            <div className="landing-part">
                <Tag label="Light" icon="theme-light" field="var(--color-field-sky)" tilt={-3} />
                <Tag label="Dark" icon="theme-dark" field="var(--color-field-lilac)" tilt={2} />
                <div className="landing-card landing-halves">
                    {(['light', 'dark'] as const).map((theme) => (
                        <div key={theme} data-theme-scope={theme}>
                            <DayPicture field="var(--color-field-lemon)" unread={UNREAD}>
                                <ListPicture articles={ARTICLES} unread={UNREAD} byline="feed-and-category" />
                            </DayPicture>
                        </div>
                    ))}
                </div>
            </div>
            <div className="landing-close-ups">
                <LabelledCard tag={{ label: 'Dark, standard', icon: 'theme-dark', field: 'var(--color-field-lilac)', tilt: -2 }} className="landing-close-up">
                    <div data-theme-scope="dark">
                        <CloseUp />
                    </div>
                </LabelledCard>
                <LabelledCard tag={{ label: 'Dark, high contrast', icon: 'contrast', field: 'var(--color-field-tangerine)', tilt: 2 }} className="landing-close-up">
                    <div data-theme-scope="dark" data-contrast-scope="more">
                        <CloseUp />
                    </div>
                </LabelledCard>
            </div>
        </div>
    );
}

function CloseUp() {
    return (
        <section className="day-group">
            <ListPicture articles={CLOSE_UP} unread={1} byline="feed-and-category" />
        </section>
    );
}
