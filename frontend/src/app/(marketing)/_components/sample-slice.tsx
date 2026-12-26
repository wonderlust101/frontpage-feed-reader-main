// The product slice: a sample front page on a band that takes the colour of the view in front. The sheets are drawn
// here, from the shipped day heading, row and read dot, and handed to the deck, so none of them ships as script.

import type { ItemSummary } from '@frontpage/shared';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { ArticleRow } from '@/features/items/components/article-row';
import { DateHeading } from '@/features/items/components/date-heading';
import { ReadDot } from '@/features/items/components/read-dot';
import { READER_HOME } from '@/lib/routes';
import { SAMPLE_VIEWS, viewSummary, type SampleArticle, type SampleView } from '../_data/sample-front-page';
import { SampleDeck } from './sample-deck';
import { SessionSwap } from './session-swap';

export function SampleSlice() {
    return (
        <section className="landing-band" aria-labelledby="sample-title">
            <h2 id="sample-title" className="text-meta font-semibold">
                Here&rsquo;s What a Front Page Looks Like. Go On, Flip Through It.
            </h2>
            <SampleDeck
                views={SAMPLE_VIEWS.map((view) => ({ key: view.key, name: view.name, summary: viewSummary(view) }))}
                sheets={SAMPLE_VIEWS.map((view) => <SampleSheet key={view.key} view={view} />)}
            />
            <SessionSwap
                className="landing-band-note justify-items-center text-center"
                signedOut={
                    <p>
                        We made these feeds up, which is a shame, because we&rsquo;d read Slow Kitchen every day. Try It Now opens a ready-made page
                        of real ones.
                    </p>
                }
                signedIn={<p>We made these feeds up. Yours are real, and they&rsquo;re one click away.</p>}
            />
        </section>
    );
}

function SampleSheet({ view }: { view: SampleView }) {
    const unread = view.articles.length;

    return (
        <>
            <span className="landing-sheet-tab" style={{ background: view.field }}>
                <Icon name={view.icon} size="inline" />
                {view.name}
            </span>
            <div className="landing-card landing-sheet">
                <section className="day-group">
                    <DateHeading group={{ label: view.heading, range: 'Thursday, Dec 17' }} stripe={view.field} unread={unread} spokenCount={`${unread} articles`} />
                    <ul className="@container">
                        {view.articles.map((article) => (
                            <ArticleRow
                                key={article.id}
                                item={toSummary(article)}
                                time={{ label: article.time, dateTime: article.sortAt, full: article.time }}
                                target={{ kind: 'reader', href: READER_HOME }}
                                hasOriginal
                                status={<ReadDot isRead={false} />}
                            >
                                <span className="flex min-w-0 max-w-full items-start gap-2">
                                    <FeedSticker feedId={article.source} title={article.source} size="byline" />
                                    <span className="min-w-0 break-words text-ink">{article.source}</span>
                                </span>
                            </ArticleRow>
                        ))}
                    </ul>
                </section>
            </div>
        </>
    );
}

function toSummary(article: SampleArticle): ItemSummary {
    return {
        id: article.id,
        shortId: article.id,
        feed: { id: article.source, title: article.source, slug: article.source, iconUrl: null, categoryId: null, health: 'active' },
        title: article.title,
        url: null,
        author: null,
        summary: article.summary,
        imageUrl: null,
        publishedAt: article.sortAt,
        sortAt: article.sortAt,
        firstSeenAt: article.sortAt,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}
