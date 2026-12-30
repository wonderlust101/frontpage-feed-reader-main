import { EmptyPage } from '@/components/feedback/empty-page';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/status-pill';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { ListAllRead } from '@/features/items/components/list-all-read';
import { HOME_NAME } from '@/lib/home-name';
import { DocSection, Specimen } from './doc-section';
import { ConfirmDemo, ErrorToastDemo, ToastDemo } from '../demos/feedback-demo';
import { DeviceStickersDemo, LoadErrorDemo, QuietBarsDemo, StateArtDemo, StateLabelsDemo } from '../demos/failure-states-demo';
import { QuietFeedDemo, SignedOutToastDemo } from '../demos/guest-states-demo';
import { NewArticlesDemo } from '../demos/new-articles-demo';
import { OrganisedPanelDemo } from '../demos/organised-panel-demo';
import { PanelStatesDemo } from '../demos/panel-states-demo';

export function StatesSection() {
    return (
        <DocSection
            id="states"
            title="States"
            intro="A list is rarely just full. It is empty because you caught up, waiting on the network, or missing a feed that broke. Each state says which, in plain words, and offers one next step. Anything that can be undone happens at once with Undo; what cannot be undone asks first, and so does deleting a category, which then still offers Undo."
        >
            <div className="grid gap-14 xl:grid-cols-2 xl:gap-x-10">
                <Specimen
                    title="Empty"
                    stage="frame"
                    description="Caught up is a good outcome, so it reads like one. No results says what was searched and how to widen it."
                >
                    <ListAllRead name="Design" />
                    <div className="mt-6 border-t border-rule-soft">
                        <EmptyPage title="Nothing Matches “kubernetes”" line="Check the spelling, or clear the search to see all your feeds." icon="search" color="sky" squareColor="lilac">
                            <Button variant="secondary">Clear Search</Button>
                        </EmptyPage>
                    </div>
                </Specimen>

                <Specimen
                    title="Loading"
                    stage="frame"
                    description="A folder of sticker ghosts while the first page loads, in the page’s layout: rows keep their shape (List’s, or Media’s with its picture) and cards theirs (a picture, or a text feed’s band), so nothing jumps when they arrive. Soft bars, no shimmer."
                >
                    <div className="flex flex-col gap-6">
                        <ArticleListSkeleton layout="list" />
                        <ArticleListSkeleton layout="media" />
                        <ArticleListSkeleton layout="cards" />
                        <ArticleListSkeleton scope="feed" layout="cards" variant="band" />
                    </div>
                </Specimen>

                <Specimen
                    title="Category Panel"
                    description={`The signed-in panel while categories load (${HOME_NAME} works at once), before the reader has any, and when the list couldn’t load: the headline says it failed, so it never reads as having none. Organised, it holds pins above the categories, the ⇅ sort, and categories that unfold to their feeds; any row can be dragged (a grip shows on hover; on a touch screen, press and hold; categories in Your order), and a feed dropped on a category row lights it in its field with an ink ring.`}
                    className="xl:col-span-2"
                >
                    <div className="flex flex-wrap gap-4">
                        <PanelStatesDemo />
                        <OrganisedPanelDemo />
                    </div>
                </Specimen>

                <Specimen
                    title="Labels"
                    stage="frame"
                    description="The word on a state, tilted 4°. Red when something failed, amber words with no fill when it may pass or isn’t there, green once it works again, paper when all is well."
                >
                    <StateLabelsDemo />
                </Specimen>

                <Specimen
                    title="Quiet Bars"
                    stage="frame"
                    description="Something small is missing and the rest works, so the bar says both, with one thing to do. Amber, or red where the same problem is red elsewhere."
                >
                    <QuietBarsDemo />
                </Specimen>

                <Specimen
                    title="A List That Failed"
                    stage="frame"
                    description="What didn’t show up, that it’s on us, and Try Again. The rows are broken, never grey: grey bars mean loading, hollow ones mean not here yet."
                >
                    <LoadErrorDemo />
                </Specimen>

                <Specimen
                    title="What Isn’t There"
                    stage="frame"
                    description="The drawing beside a full page: an article, a category, a feed or a web page. Red when it failed to load, grey when it’s missing."
                >
                    <StateArtDemo />
                </Specimen>

                <Specimen
                    title="Signed-In Devices"
                    stage="frame"
                    description="Sky for a computer, Coral for a phone, no color for a browser we don’t know. Signed out, the sticker peels off and leaves its dashed slot. When the list doesn’t show up it is snapped in two: red, like the broken rows."
                >
                    <DeviceStickersDemo />
                </Specimen>

                <Specimen
                    title="Status Pills"
                    stage="frame"
                    description="One outlined pill, tilted 2°, for a small success or a wait: a copied link (over the ⋯ for two seconds), a setting saved or not. The words are always beside it for a screen reader."
                >
                    <div className="flex flex-wrap items-center gap-4 py-2">
                        <StatusPill icon="mark-read" disc="var(--color-field-lemon)">
                            Copied
                        </StatusPill>
                        <StatusPill>Not saved</StatusPill>
                    </div>
                </Specimen>

                <Specimen
                    title="New Articles"
                    stage="none"
                    className="xl:col-span-2"
                    description="Articles that arrived while a list was open, with a × for later: one Lemon piece on the first day’s line, or at the foot of the screen on a phone and where large text leaves no room beside the day. It never moves the list. 8px between the two buttons does nothing, and neither does a near miss around them on a touch screen."
                >
                    <NewArticlesDemo />
                </Specimen>

                <Specimen
                    title="Toast with Undo"
                    description="For actions that can be taken back: outlined, on the slab at the foot of the workspace, a round Lemon sticker, a bold lead, Undo, and a Lemon line running down the time (paused on hover and focus, still under reduced motion)."
                >
                    <ToastDemo />
                </Specimen>

                <Specimen
                    title="Error Toast"
                    description="The mirror image, for a save that failed and was put back: the same message with a red error sticker, Try Again, and no timer. It waits for the reader."
                >
                    <ErrorToastDemo />
                </Specimen>

                <Specimen
                    title="Signed-Out Toast"
                    description="Shown once on a guest page after a session ended, so the catalogue doesn’t read as lost feeds: the Toast’s sky sticker (this isn’t a success), Sign in back to this page, Dismiss and the ten-second line."
                >
                    <SignedOutToastDemo />
                </Specimen>

                <Specimen
                    title="Quiet Feed (Guest)"
                    description="A guest’s feed with nothing in the last 30 days, as far back as guest pages go: the calm state with a Quiet lately pill, why, and a link to the site."
                >
                    <QuietFeedDemo />
                </Specimen>

                <Specimen title="Confirm" description="For destructive actions: what cannot be undone, and deleting a category, which still offers Undo after. The safe choice has focus; Escape cancels.">
                    <ConfirmDemo />
                </Specimen>
            </div>
        </DocSection>
    );
}
