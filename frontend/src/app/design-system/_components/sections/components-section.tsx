import { AiSummary } from '@/features/items/components/ai-summary';
import { Button } from '@/components/ui/button';
import { FormNotice } from '@/components/ui/form-notice';
import { HealthMark } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';
import { PasswordField } from '@/components/ui/password-field';
import { CategoryTag, NewTag } from '@/components/ui/tags';
import { TextField } from '@/components/ui/text-field';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { CATEGORIES } from '../../_data/sample-data';
import { AddFeedDemo } from '../demos/add-feed-demo';
import { AccountOfferDemo } from '../demos/guest-states-demo';
import { CategoryFilterDemo } from '../demos/category-filter-demo';
import { DocSection, Specimen } from './doc-section';
import { FormControlsDemo } from '../demos/form-controls-demo';
import { HintBubbleDemo } from '../demos/hint-bubble-demo';

export function ComponentsSection() {
    return (
        <DocSection
            id="components"
            title="Components"
            intro="Controls are softly rounded ink outlines; color appears only for categories and for Frontpage’s own Lemon. Each component below is the one the app uses, in its real states."
        >
            <div className="grid gap-14 2xl:grid-cols-2 2xl:gap-x-10">
                <Specimen
                    title="Buttons"
                    description="One Lemon primary per action context, a solid block: a 2px ink edge on a 3px side, ink in light and its own colour in shadow in dark. Under a pointer it lifts 1px, and pressing sinks it flat. Disabled, it gives up its Lemon. The red destructive fill is only a destructive dialog’s confirm, never beside a Lemon button."
                >
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-6">
                        <Button>Add Feed</Button>
                        <Button variant="secondary">Import OPML</Button>
                        <Button variant="quiet">View All Sources</Button>
                        <Button disabled aria-busy>
                            <Icon name="loading" size="action" className="motion-safe:animate-spin" />
                            Saving…
                        </Button>
                        <Button size="large">Try It Now</Button>
                        <span className="ml-auto pl-12">
                            <Button variant="destructive">Unsubscribe</Button>
                        </span>
                    </div>
                </Specimen>

                <Specimen
                    title="Capsules"
                    description="Category filters. Fully rounded, smaller than buttons. Off, an outlined chip with a dot in the category color. On, filled with the category field and a check mark, so the state never rests on color alone."
                >
                    <CategoryFilterDemo />
                </Specimen>

                <Specimen title="Text Field" description="Errors name the problem and the fix in red, with an icon and a heavier border.">
                    <div className="grid max-w-3xl gap-8 md:grid-cols-2">
                        <TextField id="feed-url" label="Site or feed address" hint="Paste a blog, newsletter or any site. We’ll find its feed." placeholder="nngroup.com" />
                        <TextField id="feed-url-error" label="Site or feed address" defaultValue="example.com" error="example.com has no feed." />
                    </div>
                </Specimen>

                <Specimen
                    title="Password Field"
                    description="The text field with a show/hide toggle inside its edge. The toggle is a pressed button with one name, so screen readers hear whether the password is showing."
                >
                    <div className="grid max-w-3xl gap-8 md:grid-cols-2">
                        <PasswordField id="demo-password" label="Password" hint="At least 8 characters." autoComplete="off" />
                        <PasswordField id="demo-password-error" label="Password" defaultValue="short" autoComplete="off" error="Use at least 8 characters." />
                    </div>
                </Specimen>

                <Specimen
                    title="Add a Feed"
                    description="One dialog for every way in (the header, the phone header’s +, the drawer, Ctrl K, empty states). Nothing moves between the form’s states: each button is as wide as its longest label, and two lines stay reserved under the address. Three things grow from the bottom: New category…, the no-feed help, and the card, which fits what it says."
                >
                    <AddFeedDemo />
                </Specimen>

                <Specimen
                    title="Account Offer"
                    description="Ends a guest’s list and article: the sidebar’s locked-preview panel with what an account adds, Create an account and Sign in as plain links, so the header’s Create account stays the one Lemon primary."
                >
                    <AccountOfferDemo />
                </Specimen>

                <Specimen
                    title="Confirm-Email Notice"
                    description="Above the home’s title until the reader verifies or dismisses it: a Lemon mail tile, then an outlined link, since Add feed is the Lemon action. Stacked under 32em of its own text, on one row from there."
                >
                    {/* Inert: Dismiss here would write the real cookie, over a reader's own. */}
                    <div inert className="max-w-3xl">
                        <VerifyEmailNotice userId="sample-reader" />
                    </div>
                </Specimen>

                <Specimen
                    title="Tour Step and Tip"
                    stage="frame"
                    description="One bubble for both: ink in light and paper in dark, with a Lemon sticker and a Lemon ring round the control it is about. It never covers that control, a story’s headline or what the keyboard is on, leaves when the control scrolls out of sight, and waits while a menu is open. A step takes the focus; a tip never does."
                >
                    <HintBubbleDemo />
                </Specimen>

                <Specimen
                    title="Form Notice"
                    description="A message at the top of a form, in the fields' language: a field’s edge (red and heavier for errors), the icon lined up with the text inside the fields, and the lead on its own line. One brought in by a step takes focus; an error offers the way out."
                >
                    <div className="grid max-w-3xl gap-8 md:grid-cols-2">
                        <FormNotice icon="newsletter" lead="Sent to ada@example.com">
                            If that address has an account, the link is waiting there now.
                        </FormNotice>
                        <FormNotice tone="error" icon="error" lead="Couldn’t sign you in.">
                            That email and password don’t match. Check both and try again.
                        </FormNotice>
                    </div>
                </Specimen>

                <Specimen
                    title="Choices and Fields"
                    description="Checkboxes for settings saved together, a switch for one that applies at once, a native select for a short list, and search with a clear button. All share the 1.5px ink edge."
                >
                    <FormControlsDemo />
                </Specimen>

                <Specimen
                    title="Tags"
                    description="Category tags are flat labels: filled with the category color, no outline, square-ish corners, because they are not clickable. The solid New tag pairs with a bolder title."
                >
                    <div className="flex flex-wrap items-center gap-2">
                        {CATEGORIES.map((category) => (
                            <CategoryTag key={category.id} name={category.name} field={category.field} />
                        ))}
                        <span className="mx-2 h-6 w-px bg-rule-soft" aria-hidden="true" />
                        <NewTag />
                    </div>
                </Specimen>

                <Specimen
                    title="Feed Health"
                    description="Healthy stays neutral because it needs nothing from you. Stale turns amber, failing turns red, and each keeps its own icon and label, so it reads in grayscale too."
                >
                    <div className="flex flex-wrap gap-x-10 gap-y-4">
                        <HealthMark health="healthy" />
                        <HealthMark health="stale" />
                        <HealthMark health="failing" />
                        <HealthMark health="dead" />
                    </div>
                </Specimen>

                <Specimen
                    title="AI Summary"
                    stage="none"
                    description="Generated text is never set like the author’s words: its own panel, a drawn mark and a plain warning."
                >
                    <div className="max-w-xl">
                        <AiSummary>
                            A month of using a small local model as a first reviewer: good at style and naming, unreliable on logic, and fast enough to run on
                            every commit.
                        </AiSummary>
                    </div>
                </Specimen>
            </div>
        </DocSection>
    );
}
