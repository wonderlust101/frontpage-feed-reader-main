// Six features, each beside a picture made of the shipped parts that do it. The pictures are hidden from assistive tech
// and can't be reached (the heading and line carry the meaning), but for the second's layout switcher.

import type { ReactNode } from 'react';
import { FeatureRows } from './feature-rows';
import { AddFeedPicture, CategoryPicture, EyesPicture, KeyboardPicture, LayoutsPicture, ReadingPicture } from './pictures/near-pictures';

// `addFeedLink` lies over the last picture.
export function Features({ addFeedLink }: { addFeedLink?: ReactNode }) {
    return (
        <section className="landing-features" aria-labelledby="features-title">
            <h2 id="features-title" className="landing-section-title">
                Make Yourself at Home.
            </h2>
            <FeatureRows>
                <Feature
                    title="Every Feed in Its Place"
                    line={
                        <>
                            A feed is just a site’s list of new stories. With an account, you can put yours into <span className="landing-unbroken">color-coded</span>{' '}
                            categories like Cooking or Football and see how much is new in each. Recipes and match reports never have to share a shelf.
                        </>
                    }
                >
                    <CategoryPicture />
                </Feature>
                <Feature isLive title="List Person or Card Person?" line="Show any page as a quick list, a list with pictures, or big cards. Each page remembers your pick, so News can stay a tidy list while Cooking spreads out in cards.">
                    <LayoutsPicture />
                </Feature>
                <Feature title="Get Comfy and Read" line="Open any story in a calm, clean reader, then fuss with it until it feels like your favorite book. You can change the text size, typeface, line spacing and line length.">
                    <ReadingPicture />
                </Feature>
                <Feature isNight title="Kind to Your Eyes at 2 AM" line="Frontpage follows your device, so when your phone goes dark for the night, your page does too. It also follows your high contrast and reduced motion settings.">
                    <EyesPicture />
                </Feature>
                <Feature title="Mouse Optional" line="Get around with just your keyboard, or with a screen reader. A clear outline always shows where you are, so it’s hard to get lost.">
                    <KeyboardPicture />
                </Feature>
                <Feature over={addFeedLink} title="Just Toss Us a Link" line="With an account, paste a site’s address and we’ll go find its feed. You’ll never have to hunt for an RSS link yourself. Newsletters work too, as long as they have a feed.">
                    <AddFeedPicture />
                </Feature>
            </FeatureRows>
        </section>
    );
}

interface FeatureProps {
    title: string;
    line: ReactNode;
    // In the dark, from edge to edge, whatever the page's theme.
    isNight?: boolean;
    // Its picture has something to use in it, and hides the rest itself.
    isLive?: boolean;
    // On top of the picture, which can't be reached itself.
    over?: ReactNode;
    children: ReactNode;
}

// The row sits in a cell of its own, so it can be held in place while the cell scrolls by (use-row-catch.ts).
function Feature({ title, line, isNight, isLive, over, children }: FeatureProps) {
    return (
        <div className="landing-feature-cell" data-theme-scope={isNight ? 'dark' : undefined}>
            <div className="landing-feature">
                <div className="landing-feature-text">
                    <h3 className="landing-feature-title">{title}</h3>
                    <p className="text-ink-2">{line}</p>
                </div>
                <div className="landing-picture-box">
                    <div className="landing-picture" aria-hidden={isLive ? undefined : true} inert={!isLive}>
                        {children}
                    </div>
                    {over}
                </div>
            </div>
        </div>
    );
}
