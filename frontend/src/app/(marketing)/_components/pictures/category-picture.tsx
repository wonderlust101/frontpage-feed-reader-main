// Row 1: Cooking's page beside its sidebar, and on the widest screens Football's. In its scene loose feeds lie where the
// page will be, fly to their categories, and Cooking opens.

import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { FieldDot, NavRow } from '@/components/app-shell/nav-row';
import { CategorySticker } from '@/components/ui/category-sticker';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { READER_HOME } from '@/lib/routes';
import { ALL_UNREAD, SAMPLE_CATEGORY_ROWS, SAMPLE_FIELDS, sampleArticles, UNREAD, type SampleArticle, type SampleArticleId, type SampleCategory } from '../../_data/sample-front-page';
import { useScene } from '../../_hooks/use-scene';
import { arrivalAt } from '../../_lib/arrival';
import { FeedTab } from '../feed-tab';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

interface LooseFeed {
    name: string;
    category: SampleCategory;
    unread: number;
    // Where it lies, as a share of the page's width and height, and how it leans.
    x: number;
    y: number;
    tilt: number;
    // When it sets off, in ms from the scene's start.
    leavesAt: number;
}

const COOKING: SampleArticleId[] = ['pan', 'bread', 'beans', 'soup', 'knife'];

// In the order they land.
export const LOOSE_FEEDS: LooseFeed[] = [
    { name: 'Sunday Skillet', category: 'Cooking', unread: 1, x: 0.3, y: 0.2, tilt: -6, leavesAt: 300 },
    { name: 'Nearby Ledger', category: 'News', unread: UNREAD.News, x: 0.68, y: 0.34, tilt: 5, leavesAt: 470 },
    { name: 'Half Time', category: 'Football', unread: 1, x: 0.34, y: 0.5, tilt: 4, leavesAt: 610 },
    { name: 'Tap-In and Tea', category: 'Football', unread: 1, x: 0.7, y: 0.66, tilt: -5, leavesAt: 730 },
    { name: 'Cranky Loaf', category: 'Cooking', unread: 1, x: 0.38, y: 0.82, tilt: 7, leavesAt: 840 },
];

// How long after setting off a feed reaches its category (landing-fly-home in landing.css takes 460).
const LANDS_AFTER = 420;
const OPENS_AT = 1480;
const CUES = [0, ...LOOSE_FEEDS.map((feed) => feed.leavesAt + LANDS_AFTER), OPENS_AT, 2250];
const OPEN_STEP = CUES.length - 1;

export function CategoryPicture() {
    const { ref, step } = useScene<HTMLDivElement>(CUES);
    const isOpen = step === null || step >= OPEN_STEP;

    return (
        <div ref={ref} className="landing-pages" data-scene={step === null ? undefined : isOpen ? 'open' : 'sorting'}>
            <LabelledCard tag={{ label: `${UNREAD.Cooking} unread`, icon: 'empty-inbox', field: 'var(--color-field-sky)', tilt: -4, arrival: arrivalAt(step, OPEN_STEP) }} className="landing-library">
                <div className="landing-sidebar">
                    <p className="landing-sidebar-title">Categories</p>
                    <CategoryRows step={step} isOpen={isOpen} />
                </div>
                <CategoryPage category="Cooking" articles={COOKING} />
                {!isOpen && <LooseFeeds isLeaving={step >= 1} />}
            </LabelledCard>
            <LabelledCard from="widest" tag={{ label: 'Its own color', icon: 'empty-inbox', field: 'var(--color-field-leaf)', tilt: 3 }}>
                <CategoryPage category="Football" articles={['midfielder', 'tuesday', 'keeper', 'away']} />
            </LabelledCard>
        </div>
    );
}

// The sidebar's counts at a step: a feed's articles count once it has landed (the step after the start's is the first's).
export function unreadAt(step: number | null): Record<SampleCategory | 'All Items', number> {
    if (step === null)
        return { 'All Items': ALL_UNREAD, ...UNREAD };

    const landed = LOOSE_FEEDS.slice(0, Math.max(0, step - 1));
    const inCategory = (category: SampleCategory) => sum(landed.filter((feed) => feed.category === category));

    return { 'All Items': sum(landed), News: inCategory('News'), Cooking: inCategory('Cooking'), Football: inCategory('Football') };
}

function sum(feeds: LooseFeed[]): number {
    return feeds.reduce((total, feed) => total + feed.unread, 0);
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
function CategoryRows({ step, isOpen }: { step: number | null; isOpen: boolean }) {
    const unread = unreadAt(step);
    const landedIn = step === null ? undefined : LOOSE_FEEDS[step - 2]?.category;

    return (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {SAMPLE_CATEGORY_ROWS.map((row) => (
                <li key={row.name} data-category={row.name} data-landed={landedIn === row.name || undefined}>
                    <NavRow
                        href={READER_HOME}
                        label={row.name}
                        lead={row.name === 'All Items' ? <Icon name="all-items" /> : <FieldDot color={row.field} />}
                        color={row.field}
                        isCurrent={isOpen && row.name === 'Cooking'}
                        count={unread[row.name]}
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
        <ul className="landing-feed-rows mt-0.5 grid grid-cols-[minmax(0,1fr)] gap-0.5">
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

// Each feed is told how far its category's dot is, so CSS can fly it there.
function LooseFeeds({ isLeaving }: { isLeaving: boolean }) {
    const ref = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const library = ref.current?.parentElement;

        for (const [index, tab] of [...(ref.current?.children ?? [])].entries()) {
            const dot = library?.querySelector(`[data-category='${LOOSE_FEEDS[index]?.category}'] .field-dot`);

            if (!dot || !(tab instanceof HTMLElement))
                continue;

            const [from, to] = [tab.getBoundingClientRect(), dot.getBoundingClientRect()];

            tab.style.setProperty('--dx', `${to.left + to.width / 2 - from.left - from.width / 2}px`);
            tab.style.setProperty('--dy', `${to.top + to.height / 2 - from.top - from.height / 2}px`);
        }
    }, []);

    return (
        <div ref={ref} className="landing-loose" data-leaving={isLeaving || undefined}>
            {LOOSE_FEEDS.map((feed) => (
                <span key={feed.name} style={{ left: `${feed.x * 100}%`, top: `${feed.y * 100}%`, '--tilt': `${feed.tilt}deg`, animationDelay: `${feed.leavesAt}ms, ${feed.leavesAt + 370}ms` } as CSSProperties}>
                    <FeedTab name={feed.name} />
                </span>
            ))}
        </div>
    );
}
