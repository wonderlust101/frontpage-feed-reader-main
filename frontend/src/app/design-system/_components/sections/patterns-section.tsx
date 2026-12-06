import { ArticleView } from '@/features/items/components/article-view';
import { BRAND_FIELD } from '@/features/categories/fields';
import { SAMPLE_ITEMS, getCategory } from '../../_data/sample-data';
import { AppShellDemo } from '../demos/app-shell-demo';
import { DocSection, Specimen } from './doc-section';
import { SampleFolders } from '../sample-item-row';

const FRONTEND_CATEGORY = getCategory('frontend');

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
            intro="The feed is a run of day folders, newest first, with the time leading each row and the feed's sticker in its byline. Change the density in the reader settings at the top of this page and watch the rows breathe."
        >
            <Specimen
                title="App shell"
                stage="frame"
                description="A header over a sidebar, one frame lighter toward what you read in. The header holds the sections once there are two (the current one in a paper box), the current category as its color tag, search (Ctrl or ⌘ + K) and the account, or a guest's Sign in and outlined Create account. The sidebar collapses away with its button or [, and a guest finds what an account adds at its foot. Category names wrap rather than being cut, and the selected category shows its color in its row, the header and the title. Signed in, + New beside the heading opens a form at the top of the sidebar (a name, a colour already picked), Uncategorized sits under All items with an inbox icon, and each row's ⋯ menu offers Rename (in place, or F2), Change color and Delete, which asks first and then offers Undo (or Ctrl or ⌘ + Z); a guest can recolor. Below lg it all moves into a drawer, and a toast moves into it too."
            >
                <AppShellDemo />
            </Specimen>

            <div className="grid gap-14 xl:grid-cols-2 xl:gap-x-10">
                <Specimen
                    title="Feed list"
                    stage="frame"
                    className="xl:col-span-2"
                    description="Day folders in the page colour (Lemon on All items): Today's tab solid, older days tinted. The title opens the original in a new tab, and the whole row is its target; hover or keyboard focus underlines it in ink and shows Open. A row with no link to the original shows its whole excerpt instead. Sample data: titles are illustrative."
                >
                    <SampleFolders items={SAMPLE_ITEMS} color={BRAND_FIELD.color} />
                </Specimen>

                <Specimen
                    title="Article view"
                    stage="frame"
                    description="The reading column: one face, the measure capped at 66 characters, everything else out of the way."
                >
                    <ArticleView
                        id="article"
                        titleAs="h4"
                        title="Container queries in practice: three real layouts"
                        category={FRONTEND_CATEGORY}
                        source="CSS-Tricks"
                        meta="Today, 09:15 · 6 min read"
                        summary="Three layouts that respond to their own width instead of the viewport, with the CSS for each and the cases where media queries still win."
                    >
                        <p>
                            For years a card had to guess how wide it would be from the size of the window. Container queries let it ask its own container
                            instead, so the same component can sit in a sidebar and in a full-width grid without a single breakpoint override.
                        </p>
                        <p>The pattern is short. Mark the parent as a container, then write the rule against the container&apos;s width:</p>
                        <pre className="overflow-x-auto rounded-panel bg-ground-2 px-5 py-4 font-mono text-small leading-[1.6]">
                            <code>{CODE_SAMPLE}</code>
                        </pre>
                        <p>
                            Start with the components that appear in more than one place: cards, media objects, navigation. Those are where viewport breakpoints
                            have been lying to you the longest.
                        </p>
                    </ArticleView>
                    <p className="mt-6 text-meta text-muted">Sample article written for this page.</p>
                </Specimen>
            </div>
        </DocSection>
    );
}
