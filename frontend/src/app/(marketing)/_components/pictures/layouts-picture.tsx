// Row 2: All Items in Cards, picked in the page's own switcher.

import { ALL_UNREAD, sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { CardsPicture, DayPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

const ARTICLES = sampleArticles(['library', 'tuesday', 'pan', 'bread', 'keeper', 'ferry', 'beans', 'clock', 'soup', 'knife']);

export function LayoutsPicture() {
    return (
        <LabelledCard tag={{ label: 'Your layout', icon: 'layout-cards', field: 'var(--color-field-rose)', tilt: -4 }} className="landing-app">
            <ListToolbar layout="cards" unread={ALL_UNREAD} />
            <DayPicture field="var(--color-field-lemon)" unread={ALL_UNREAD}>
                <div className="landing-layouts">
                    <CardsPicture articles={ARTICLES} unread={ALL_UNREAD} />
                </div>
            </DayPicture>
        </LabelledCard>
    );
}
