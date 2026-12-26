// Row 4: a page half in light and half in dark, over close-ups in dark and in high contrast, each the app's own look by a
// scope (tokens.css). In its scene night falls across the page, then high contrast comes on.

import { ALL_UNREAD, sampleArticles } from '../../_data/sample-front-page';
import { useScene } from '../../_hooks/use-scene';
import { arrivalAt } from '../../_lib/arrival';
import { LabelledCard, Tag } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';

const ARTICLES = sampleArticles(['keeper', 'ferry', 'clock', 'boring']);
const CLOSE_UP = sampleArticles(['ferry']);

// Day, night falling, its sticker, high contrast.
const CUES = [0, 400, 900, 1600, 2350];
const SCENES = ['day', 'day', 'dusk', 'night', 'contrast'];

export function EyesPicture() {
    const { ref, step } = useScene<HTMLDivElement>(CUES);
    const hasContrast = step === null || step === SCENES.length - 1;

    return (
        <div ref={ref} className="landing-eyes" data-scene={step === null ? undefined : SCENES[step]}>
            <div className="landing-part">
                <Tag label="Light" icon="theme-light" field="var(--color-field-sky)" tilt={-3} />
                <Tag label="Dark" icon="theme-dark" field="var(--color-field-lilac)" tilt={2} arrival={arrivalAt(step, SCENES.indexOf('night'))} />
                <div className="landing-card landing-halves">
                    {(['light', 'dark'] as const).map((theme) => (
                        <div key={theme} data-theme-scope={theme}>
                            <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                                <ListPicture articles={ARTICLES} unread={ALL_UNREAD} byline="feed-and-category" />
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
                <LabelledCard tag={{ label: 'Dark, high contrast', icon: 'contrast', field: 'var(--color-field-tangerine)', tilt: 2, arrival: arrivalAt(step, SCENES.indexOf('contrast')) }} className="landing-close-up">
                    <div data-theme-scope="dark" data-contrast-scope={hasContrast ? 'more' : undefined}>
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
