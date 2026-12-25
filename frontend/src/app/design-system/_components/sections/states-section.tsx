import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { StatusPill } from '@/components/ui/status-pill';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { DocSection, Specimen } from './doc-section';
import { ConfirmDemo, ErrorToastDemo, ToastDemo } from '../demos/feedback-demo';
import { QuietFeedDemo, SignedOutToastDemo } from '../demos/guest-states-demo';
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
                    <EmptyState icon="caught-up" title="You're All Caught Up" action={<Button variant="quiet">Show Read Items</Button>}>
                        Nothing new since 09:42. Frontpage checks your feeds every 30 minutes.
                    </EmptyState>
                    <div className="border-t border-rule-soft">
                        <EmptyState icon="no-results" title="No items match “kubernetes”" action={<Button variant="quiet">Search All Categories</Button>}>
                            You searched Design and Frontend only.
                        </EmptyState>
                    </div>
                </Specimen>

                <Specimen
                    title="Loading"
                    stage="frame"
                    description="A folder of sticker ghosts while the first page loads, in the page's layout: rows keep their shape (List's, or Media's with its picture) and cards theirs (a picture, or a text feed's band), so nothing jumps when they arrive. Soft bars, no shimmer."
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
                    description="The signed-in panel while categories load (All Items works at once), before the reader has any, and when the list couldn't load: the headline says it failed, so it never reads as having none. Organised, it holds pins above the categories, the ⇅ sort, and categories that unfold to their feeds; any row can be dragged (a grip shows on hover; on a touch screen, press and hold; categories in Your order), and a feed dropped on a category row lights it in its field with an ink ring."
                    className="xl:col-span-2"
                >
                    <div className="flex flex-wrap gap-4">
                        <PanelStatesDemo />
                        <OrganisedPanelDemo />
                    </div>
                </Specimen>

                <Specimen
                    title="Notices"
                    stage="frame"
                    description="Inline, at the top of what they are about. Status color marks the icon and lead only; the sentence stays in ink."
                >
                    <div className="flex flex-col gap-6">
                        <Notice icon="offline" lead="You're offline.">
                            Showing items saved on this device. New items arrive when you reconnect.
                        </Notice>
                        <Notice
                            tone="error"
                            icon="failing"
                            lead="Netlify Blog hasn't loaded since Monday."
                            action={
                                <Button variant="secondary">
                                    <Icon name="refresh" size="action" />
                                    Try Again
                                </Button>
                            }
                        >
                            The address returns an error.
                        </Notice>
                    </div>
                </Specimen>

                <Specimen
                    title="Status Pills"
                    stage="frame"
                    description="One outlined pill, tilted 2°, for every status that is only seen: a calm list, a copied link (over the ⋯ for two seconds), a missing article, a feed that broke or went quiet. A disc carries the mark; the words are always beside it for a screen reader."
                >
                    <div className="flex flex-wrap items-center gap-4 py-2">
                        <StatusPill icon="caught-up" disc="var(--color-field-tangerine)">
                            All caught up
                        </StatusPill>
                        <StatusPill icon="mark-read" disc="var(--color-field-lemon)">
                            Copied
                        </StatusPill>
                        <StatusPill icon="search" disc="var(--color-field-sky)">
                            Missing
                        </StatusPill>
                        <StatusPill icon="error" disc="var(--color-paper)">
                            Stopped working
                        </StatusPill>
                        <StatusPill icon="quiet" disc="var(--color-paper)">
                            Quiet lately
                        </StatusPill>
                    </div>
                </Specimen>

                <Specimen
                    title="Toast with Undo"
                    description="For actions that can be taken back: solid ink on the slab at the foot of the workspace, a round Lemon sticker, a bold lead, Undo, and a Lemon line running down the time (paused on hover and focus, still under reduced motion)."
                >
                    <ToastDemo />
                </Specimen>

                <Specimen
                    title="Error Toast"
                    description="The mirror image, for a save that failed and was put back: a red edge, the red diamond and lead, Try again, and no timer. It waits for the reader."
                >
                    <ErrorToastDemo />
                </Specimen>

                <Specimen
                    title="Signed-Out Toast"
                    description="Shown once on a guest page after a session ended, so the catalogue doesn't read as lost feeds: the Toast's sky sticker (this isn't a success), Sign in back to this page, Dismiss and the ten-second line."
                >
                    <SignedOutToastDemo />
                </Specimen>

                <Specimen
                    title="Quiet Feed (Guest)"
                    description="A guest's feed with nothing in the last 30 days, as far back as guest pages go: the calm state with a Quiet lately pill, why, and a link to the site."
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
