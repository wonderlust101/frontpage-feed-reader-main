// The product slice: a sample front page on a band that takes the colour of the view in front. The sheets are drawn
// here, from the shipped day heading, row and read dot, and handed to the deck, so none of them ships as script.

import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { ArticleRow } from '@/features/items/components/article-row';
import { DateHeading } from '@/features/items/components/date-heading';
import { ReadDot } from '@/features/items/components/read-dot';
import { READER_HOME } from '@/lib/routes';
import { REAL_FEEDS } from '../_data/real-feeds';
import { otherViewOf, SAMPLE_VIEWS, sampleRowTime, toSummary, viewSummary, type SampleView } from '../_data/sample-front-page';
import { SampleDeck } from './sample-deck';
import { SessionSwap } from './session-swap';
import { Today } from './today';

export function SampleSlice() {
    return (
        <section className="landing-band" aria-labelledby="sample-title">
            <h2 id="sample-title" className="landing-band-title">
                Here&rsquo;s What a Front Page Looks Like. Go On, Flip Through It.
            </h2>
            <SampleDeck
                views={SAMPLE_VIEWS.map((view) => ({ key: view.key, name: view.name, field: view.field, icon: <Icon name={view.icon} size="inline" />, summary: viewSummary(view), opens: view.articles.map((article) => otherViewOf(article, view)) }))}
                sheets={SAMPLE_VIEWS.map((view) => <SampleSheet key={view.key} view={view} />)}
            />
            <SessionSwap
                className="landing-band-note"
                signedOut={
                    <p>
                        We made these feeds up, which is a shame, because we&rsquo;d read Sunday Skillet every day. The ones in Try It Now are real,
                        all {REAL_FEEDS} of them.
                    </p>
                }
                signedIn={<p>We made these feeds up. Yours are real, and they&rsquo;re one click away.</p>}
            />
        </section>
    );
}

function SampleSheet({ view }: { view: SampleView }) {
    return (
        <>
            {/* On a phone; wider, the deck's own tabs stand here. */}
            <span className="landing-sheet-tab" style={{ background: view.field }}>
                <Icon name={view.icon} size="inline" />
                {view.name}
            </span>
            <div className="landing-card landing-sheet">
                <section className="day-group">
                    <DateHeading group={{ label: view.heading, range: <Today format="short" /> }} stripe={view.field} unread={view.unread} spokenCount={`${view.unread} unread`} />
                    <ul className="@container">
                        {view.articles.map((article, index) => (
                            <ArticleRow
                                key={article.id}
                                item={{ ...toSummary(article), isRead: index >= view.unread }}
                                time={sampleRowTime(article)}
                                target={{ kind: 'reader', href: READER_HOME }}
                                hasOriginal
                                status={<ReadDot isRead={index >= view.unread} />}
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
