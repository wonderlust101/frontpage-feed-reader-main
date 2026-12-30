// Row 2: All Items in Cards, picked in the page's own switcher, which works: it is the reader's. The scene tries List and
// Media first. The rest is a picture, so what a pick does is said as well.

import type { PageLayout } from '@frontpage/shared';
import { useRef, useState } from 'react';
import { LayoutSegments } from '@/features/items/components/layout-segments';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { ALL_UNREAD, sampleArticles } from '../../_data/sample-front-page';
import { useScene } from '../../_hooks/use-scene';
import { PHONE } from '../../_lib/phone';
import { arrivalAt } from '../../_lib/arrival';
import { LabelledCard } from './labelled-card';
import { CardsPicture, DayPicture, ListPicture, MediaPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

const ARTICLES = sampleArticles(['library', 'tuesday', 'bread', 'pan', 'keeper', 'ferry', 'beans', 'clock', 'soup', 'knife']);
// As many as the box could show of the taller rows.
const FIRST_ARTICLES = ARTICLES.slice(0, 6);

// The layout from each step on. On a phone, Media rows without a photo look like List's, so it goes straight to Cards.
const LAYOUTS: PageLayout[] = ['list', 'list', 'media', 'cards'];
const CUES = [0, 600, 1550, 2350];
const PHONE_LAYOUTS: PageLayout[] = ['list', 'list', 'cards'];
const PHONE_CUES = [0, 800, 1600];

const SHOWN_AS: Record<PageLayout, string> = { list: 'Shown as a quick list.', media: 'Shown as a list with pictures.', cards: 'Shown as big cards.' };

export function LayoutsPicture() {
    const isPhone = useMediaQuery(PHONE, false);
    const layouts = isPhone ? PHONE_LAYOUTS : LAYOUTS;
    const { ref, step } = useScene<HTMLDivElement>(isPhone ? PHONE_CUES : CUES);
    // From the first pick on it is the visitor's, also in the middle of the scene.
    const [picked, setPicked] = useState<PageLayout | null>(null);
    const layout = picked ?? layouts[step ?? layouts.length - 1] ?? 'cards';
    const groupRef = useRef<HTMLDivElement>(null);

    return (
        <div ref={ref} data-scene={step === null ? undefined : layout} data-picked={picked ?? undefined}>
            <LabelledCard tag={{ label: 'Your layout', icon: 'layout-cards', field: 'var(--color-field-rose)', tilt: -4, arrival: arrivalAt(step, layouts.indexOf('cards')) }} className="landing-app">
                <ListToolbar unread={ALL_UNREAD}>
                    <LayoutSegments layout={layout} onChoose={setPicked} label="Try a layout" groupRef={groupRef} />
                </ListToolbar>
                <div aria-hidden="true" inert>
                    <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                        <div className="landing-layouts">
                            {(step !== null || picked) && (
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
                </div>
                <p className="sr-only" aria-live="polite">
                    {picked && SHOWN_AS[picked]}
                </p>
            </LabelledCard>
        </div>
    );
}
