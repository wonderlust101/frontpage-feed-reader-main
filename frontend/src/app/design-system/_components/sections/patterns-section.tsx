import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { ArticleEnd, ArticleFacts, ArticleView, ArticleViewByline } from '@/features/items/components/article-view';
import { BRAND_FIELD } from '@/features/categories/fields';
import { HOME_NAME } from '@/lib/home-name';
import { readerFeedHref } from '@/lib/routes';
import { SAMPLE_ITEMS, getCategory } from '../../_data/sample-data';
import { MediaCardDemo, PostmarkDemo } from '../demos/reader-pieces-demo';
import { AppShellDemo } from '../demos/app-shell-demo';
import { DocSection, Specimen } from './doc-section';
import { SampleFolders } from '../sample-item-row';

const FRONTEND_CATEGORY = getCategory('programming');
const SAMPLE_FEED = { id: 'sample-feed', title: 'CSS-Tricks', iconUrl: null };
const SAMPLE_URL = 'https://css-tricks.com/container-queries-in-practice';
const SAMPLE_FACTS = { publishedAt: '2026-12-04T09:15:00Z', sortAt: '2026-12-04T09:15:00Z', updatedAt: '2026-12-04T11:02:00Z', readingMinutes: 6 };

const CODE_SAMPLE = `.card-grid {
  container-type: inline-size;
}

@container (min-width: 36rem) {
  .card {
    grid-template-columns: 8rem 1fr;
  }
}`;

export function PatternsSection() {
    return (
        <DocSection
            id="patterns"
            title="Patterns"
            intro="The feed is a run of days under sticky date headings, newest first, with the time leading each row and the feed’s sticker, name and arrow in its byline. Change the density in the reader settings at the top of this page and watch the rows breathe."
        >
            <Specimen
                title="App Shell"
                stage="frame"
                description={`A header over a sidebar, one frame lighter toward what you read in. The header holds the sections once there are two (the current one in a paper box), the current category as its color tag, search (Ctrl or ⌘ + K) and the account, or a guest’s Sign in and outlined Create account. The sidebar collapses away with its button or [, and a guest finds what an account adds at its foot. Category names wrap rather than being cut, and the selected category shows its color in its row, the header and the title. Signed in, + New beside the heading opens a form at the top of the sidebar (a name, a colour already picked), Uncategorized sits under ${HOME_NAME} with an inbox icon, and each row’s ⋯ menu offers Rename (in place, or F2), Change color and Delete, which asks first and then offers Undo (or Ctrl or ⌘ + Z); a guest can recolor. Below lg it all moves into a drawer, and a toast moves into it too.`}
            >
                <AppShellDemo />
            </Specimen>

            <Specimen
                title="Welcome"
                description="What a new reader sees first: six moods to pick from, then the feeds those moods bring, and a small front page that fills up beside them. It is one design from a phone to a large screen, so it has a page of its own here. Made-up feeds and stories; Follow and Skip fail the first time, to show their message."
            >
                <Link href="/design-system/welcome" className={buttonClassName('secondary')}>
                    Open the Welcome
                </Link>
            </Specimen>

            <div className="grid gap-14 xl:grid-cols-2 xl:gap-x-10">
                <Specimen
                    title="Feed List"
                    stage="frame"
                    className="xl:col-span-2"
                    description={`Day folders in the page colour (Lemon on ${HOME_NAME}): Today’s tab solid, older days tinted. The title opens the original in a new tab, and the whole row is its target; hover or keyboard focus underlines it in ink and shows the Postmark. A row with no link to the original shows its whole excerpt instead. Sample data: titles are illustrative.`}
                >
                    <SampleFolders items={SAMPLE_ITEMS} color={BRAND_FIELD.color} />
                </Specimen>

                <Specimen
                    title="Article View"
                    stage="frame"
                    className="xl:col-span-2"
                    description="The reading column follows the reader settings (face, size, line height, measure). The byline links the feed to its page and ends with the Postmark; from a 55em container the facts sit in a 280px margin, and below it they fold into one line under the byline. A feed that sends only the opening ends with a note and the way to the rest."
                >
                    <ArticleView
                        titleAs="h4"
                        title="Container queries in practice: three real layouts"
                        byline={<ArticleViewByline feed={SAMPLE_FEED} feedHref={readerFeedHref(SAMPLE_FEED.id)} color={FRONTEND_CATEGORY.field.color} author="Jane Doe" facts={<ArticleFacts form="line" {...SAMPLE_FACTS} />} />}
                        facts={<ArticleFacts {...SAMPLE_FACTS} />}
                        end={<ArticleEnd feedTitle={SAMPLE_FEED.title} url={SAMPLE_URL} hasFullContent={false} />}
                    >
                        <div className="article-body">
                            <p>
                                For years a card had to guess how wide it would be from the size of the window. Container queries let it ask its own container
                                instead, so the same component can sit in a sidebar and in a full-width grid without a single breakpoint override.
                            </p>
                            <p>The pattern is short. Mark the parent as a container, then write the rule against the container’s width:</p>
                            <pre className="overflow-x-auto rounded-panel bg-ground-2 px-5 py-4 font-mono text-small leading-[1.6]">
                                <code>{CODE_SAMPLE}</code>
                            </pre>
                            <p>
                                Start with the components that appear in more than one place: cards, media objects, navigation. Those are where viewport
                                breakpoints have been lying to you the longest.
                            </p>
                        </div>
                    </ArticleView>
                    <p className="mt-6 text-meta text-muted">Sample article written for this page.</p>
                </Specimen>
                <PostmarkDemo />
                <MediaCardDemo />
            </div>
        </DocSection>
    );
}
