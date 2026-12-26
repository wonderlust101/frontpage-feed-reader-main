// Row 1: Cooking's page beside the sidebar it is picked in, and on the widest screens Football's, in its own colour.

import { FieldDot, NavRow } from '@/components/app-shell/nav-row';
import { CategorySticker } from '@/components/ui/category-sticker';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { READER_HOME } from '@/lib/routes';
import { SAMPLE_CATEGORY_ROWS, SAMPLE_FIELDS, sampleArticles, UNREAD, type SampleArticle, type SampleArticleId, type SampleCategory } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

const COOKING: SampleArticleId[] = ['pan', 'bread', 'beans', 'soup', 'knife'];

export function CategoryPicture() {
    return (
        <div className="landing-pages">
            <LabelledCard tag={{ label: `${UNREAD.Cooking} unread`, icon: 'empty-inbox', field: 'var(--color-field-sky)', tilt: -4 }} className="landing-library">
                <div className="landing-sidebar">
                    <p className="landing-sidebar-title">Categories</p>
                    <CategoryRows />
                </div>
                <CategoryPage category="Cooking" articles={COOKING} />
            </LabelledCard>
            <LabelledCard from="widest" tag={{ label: 'Its own color', icon: 'empty-inbox', field: 'var(--color-field-leaf)', tilt: 3 }}>
                <CategoryPage category="Football" articles={['midfielder', 'tuesday', 'keeper', 'away']} />
            </LabelledCard>
        </div>
    );
}

function CategoryPage({ category, articles }: { category: SampleCategory; articles: SampleArticleId[] }) {
    return (
        <PagePicture sticker={<CategorySticker color={SAMPLE_FIELDS[category]} />} name={category} unread={UNREAD[category]} total={articles.length}>
            <DayPicture field={SAMPLE_FIELDS[category]} unread={UNREAD[category]}>
                <ListPicture articles={sampleArticles(articles)} unread={UNREAD[category]} byline="feed" />
            </DayPicture>
        </PagePicture>
    );
}

// The sidebar's category list as shipped, with Cooking open on its two feeds.
function CategoryRows() {
    return (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {SAMPLE_CATEGORY_ROWS.map((row) => (
                <li key={row.name}>
                    <NavRow
                        href={READER_HOME}
                        label={row.name}
                        lead={row.name === 'All Items' ? <Icon name="all-items" /> : <FieldDot color={row.field} />}
                        color={row.field}
                        isCurrent={row.name === 'Cooking'}
                        count={row.unread}
                    />
                    {row.name === 'Cooking' && <FeedRows articles={sampleArticles(COOKING)} color={row.field} />}
                </li>
            ))}
        </ul>
    );
}

// The feeds these articles come from, each with its share of the unread ones on top.
function FeedRows({ articles, color }: { articles: SampleArticle[]; color: string }) {
    const feeds = [...new Set(articles.map((article) => article.source))];
    const unread = articles.slice(0, UNREAD.Cooking);

    return (
        <ul className="mt-0.5 grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {feeds.map((feed) => (
                <li key={feed}>
                    <NavRow
                        href={READER_HOME}
                        label={feed}
                        lead={<FeedTile initial={feedInitial(feed)} color={color} size="sm" />}
                        color={color}
                        isCurrent={false}
                        inset="folder"
                        count={unread.filter((article) => article.source === feed).length}
                    />
                </li>
            ))}
        </ul>
    );
}
