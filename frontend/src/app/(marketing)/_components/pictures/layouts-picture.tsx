// Row 2: All Items in Cards, picked in the page's own switcher. Its scene tries List and Media first.

import type { PageLayout } from '@frontpage/shared';
import { PHONE, useScene } from '../../_hooks/use-scene';
import { arrivalAt } from '../../_lib/arrival';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { ALL_UNREAD, sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { CardsPicture, DayPicture, ListPicture, MediaPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

const ARTICLES = sampleArticles(['library', 'tuesday', 'pan', 'bread', 'keeper', 'ferry', 'beans', 'clock', 'soup', 'knife']);
// As many as the box could show of the taller rows.
const FIRST_ARTICLES = ARTICLES.slice(0, 6);

// The layout from each step on. On a phone, Media rows without a photo look like List's, so it goes straight to Cards.
const LAYOUTS: PageLayout[] = ['list', 'list', 'media', 'cards'];
const CUES = [0, 600, 1550, 2350];
const PHONE_LAYOUTS: PageLayout[] = ['list', 'list', 'cards'];
const PHONE_CUES = [0, 800, 1600];

export function LayoutsPicture() {
    const isPhone = useMediaQuery(PHONE, false);
    const layouts = isPhone ? PHONE_LAYOUTS : LAYOUTS;
    const { ref, step } = useScene<HTMLDivElement>(isPhone ? PHONE_CUES : CUES);
    const layout = layouts[step ?? layouts.length - 1] ?? 'cards';

    return (
        <div ref={ref} data-scene={step === null ? undefined : layout}>
            <LabelledCard tag={{ label: 'Your layout', icon: 'layout-cards', field: 'var(--color-field-rose)', tilt: -4, arrival: arrivalAt(step, layouts.indexOf('cards')) }} className="landing-app">
                <ListToolbar layout={layout} unread={ALL_UNREAD} />
                <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                    <div className="landing-layouts">
                        {step !== null && (
                            <>
                                <div data-shown={layout === 'list' || undefined}>
                                    <ListPicture articles={FIRST_ARTICLES} unread={ALL_UNREAD} byline="feed-and-category" />
                                </div>
                                <div data-shown={layout === 'media' || undefined}>
                                    <MediaPicture articles={FIRST_ARTICLES} unread={ALL_UNREAD} />
                                </div>
                            </>
                        )}
                        <div key="cards" data-shown={layout === 'cards' || undefined}>
                            <CardsPicture articles={ARTICLES} unread={ALL_UNREAD} />
                        </div>
                    </div>
                </DayPicture>
            </LabelledCard>
        </div>
    );
}
