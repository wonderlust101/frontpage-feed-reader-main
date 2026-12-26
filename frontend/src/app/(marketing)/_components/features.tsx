// Six features, each beside a picture made of the shipped parts that do it. The pictures are hidden from assistive tech
// and can't be reached: the heading and line carry the meaning.

import type { ReactNode } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { SAMPLE_FIELDS, sampleArticles } from '../_data/sample-front-page';
import AddFeedPicture from './pictures/add-feed-picture';
import { CategoryPicture } from './pictures/category-picture';
import { EyesPicture } from './pictures/eyes-picture';
import { KeyboardPicture } from './pictures/keyboard-picture';
import { LayoutsPicture } from './pictures/layouts-picture';
import { DayPicture, ListPicture } from './pictures/list-picture';
import { PagePicture } from './pictures/page-picture';
import ReadingPicture from './pictures/reading-picture';

const FOUND_ARTICLES = sampleArticles(['stock', 'pan', 'beans', 'soup', 'knife', 'rice']);
const FOUND_UNREAD = 3;

export function Features() {
    return (
        <section className="landing-features" aria-labelledby="features-title">
            <h2 id="features-title" className="landing-section-title">
                Make Yourself at Home.
            </h2>
            <div className="landing-feature-rows">
                <Feature title="Every Feed in Its Place" line="Sort your feeds into color-coded categories, like Cooking or Football, and the number next to each one tells you how much is new. Recipes and match reports never have to share a shelf.">
                    <CategoryPicture />
                </Feature>
                <Feature title="List Person or Card Person?" line="Show any page as a quick list, a list with pictures, or big cards. Each page remembers your pick, so News can stay a tidy list while Cooking shows off its photos.">
                    <LayoutsPicture />
                </Feature>
                <Feature title="Get Comfy and Read" line="Open any story in a calm, clean reader, then fuss with it until it feels like your favorite book. You can change the text size, typeface, line spacing and line length.">
                    <ReadingPicture />
                </Feature>
                <Feature title="Kind to Your Eyes at 2 AM" line="Frontpage follows your device, so when your phone goes dark for the night, your page does too. It also follows your high contrast and reduced motion settings.">
                    <EyesPicture />
                </Feature>
                <Feature title="Mouse Optional" line="Get around with just your keyboard, or with a screen reader. A clear outline always shows where you are, so it’s hard to get lost.">
                    <KeyboardPicture />
                </Feature>
                <Feature title="Just Toss Us a Link" line="Paste a site’s address and we’ll fetch its feed, which is the list of new stories the site publishes. You’ll never have to hunt for an RSS link yourself. Newsletters work too, as long as they have a feed.">
                    <AddFeedPicture feedPage={<FoundFeed />} />
                </Feature>
            </div>
        </section>
    );
}

// The row sits in a cell of its own, so it can be held in place while the cell scrolls by.
function Feature({ title, line, children }: { title: string; line: string; children: ReactNode }) {
    return (
        <div className="landing-feature-cell">
            <div className="landing-feature">
                <div className="landing-feature-text">
                    <h3 className="landing-feature-title">{title}</h3>
                    <p className="text-ink-2">{line}</p>
                </div>
                <div className="landing-picture" aria-hidden="true" inert>
                    {children}
                </div>
            </div>
        </div>
    );
}

function FoundFeed() {
    return (
        <PagePicture sticker={<FeedSticker feedId="Slow Kitchen" title="Slow Kitchen" size="header" />} name="Slow Kitchen" unread={FOUND_UNREAD} total={48}>
            <DayPicture field={SAMPLE_FIELDS.Cooking} unread={FOUND_UNREAD}>
                <ListPicture articles={FOUND_ARTICLES} unread={FOUND_UNREAD} byline="none" />
            </DayPicture>
        </PagePicture>
    );
}
