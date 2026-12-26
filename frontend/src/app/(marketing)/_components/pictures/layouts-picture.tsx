// Row 2: All Items in Cards, picked in the page's own switcher.

import { sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { CardsPicture, DayPicture } from './list-picture';
import { ListToolbar } from './list-toolbar';

const UNREAD = 3;
const ARTICLES = sampleArticles(['stock', 'midfielder', 'library', 'tuesday', 'pan', 'bread', 'keeper', 'ferry', 'beans', 'clock']);

export default function LayoutsPicture() {
    return (
        <LabelledCard tag={{ label: 'Your layout', icon: 'layout-cards', field: 'var(--color-field-rose)', tilt: -4 }} className="landing-app">
            <ListToolbar layout="cards" unread={UNREAD} />
            <DayPicture field="var(--color-field-lemon)" unread={UNREAD}>
                <div className="landing-layouts">
                    <CardsPicture articles={ARTICLES} unread={UNREAD} />
                </div>
            </DayPicture>
        </LabelledCard>
    );
}
