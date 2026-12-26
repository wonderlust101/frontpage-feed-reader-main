// Row 1: Cooking's page beside the sidebar it is picked in, and on the widest screens Football's, in its own colour.

import { FieldDot, NavRow } from '@/components/app-shell/nav-row';
import { CategorySticker } from '@/components/ui/category-sticker';
import { Icon } from '@/components/ui/icon';
import { READER_HOME } from '@/lib/routes';
import { SAMPLE_CATEGORY_ROWS, SAMPLE_FIELDS, sampleArticles, type SampleArticleId, type SampleCategory } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

const UNREAD = 2;

export default function CategoryPicture() {
    return (
        <div className="landing-pages">
            <LabelledCard tag={{ label: `${UNREAD} unread`, icon: 'empty-inbox', field: 'var(--color-field-sky)', tilt: -4 }} className="landing-library">
                <div className="landing-sidebar">
                    <p className="landing-sidebar-title">Categories</p>
                    <CategoryRows current="Cooking" />
                </div>
                <CategoryPage category="Cooking" articles={['stock', 'pan', 'bread', 'beans', 'knife']} />
            </LabelledCard>
            <LabelledCard from="widest" tag={{ label: 'Its own color', icon: 'empty-inbox', field: 'var(--color-field-leaf)', tilt: 3 }}>
                <CategoryPage category="Football" articles={['midfielder', 'tuesday', 'keeper', 'away']} />
            </LabelledCard>
        </div>
    );
}

function CategoryPage({ category, articles }: { category: SampleCategory; articles: SampleArticleId[] }) {
    return (
        <PagePicture sticker={<CategorySticker color={SAMPLE_FIELDS[category]} />} name={category} unread={UNREAD} total={articles.length}>
            <DayPicture field={SAMPLE_FIELDS[category]} unread={UNREAD}>
                <ListPicture articles={sampleArticles(articles)} unread={UNREAD} byline="feed" />
            </DayPicture>
        </PagePicture>
    );
}

// The sidebar's category list as shipped. Not a size container: the rows keep their wide layout (the count beside the
// name) in a column narrower than the sidebar, which may shrink below their content, so large text shortens the names.
function CategoryRows({ current }: { current: SampleCategory }) {
    return (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {SAMPLE_CATEGORY_ROWS.map((row) => (
                <li key={row.name}>
                    <NavRow
                        href={READER_HOME}
                        label={row.name}
                        lead={row.name === 'All Items' ? <Icon name="all-items" /> : <FieldDot color={row.field} />}
                        color={row.field}
                        isCurrent={row.name === current}
                        count={row.unread}
                    />
                </li>
            ))}
        </ul>
    );
}
