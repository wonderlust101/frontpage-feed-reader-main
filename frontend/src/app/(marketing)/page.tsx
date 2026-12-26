// The landing page: what Frontpage is, a sample front page to flip through, six features, and the way on (try it as a
// guest, create an account, or sign in). Prerendered; only the signed-in swaps wait for the request's cookie.

import type { Metadata } from 'next';
import { SkipLink } from '@/components/ui/skip-link';
import { SITE_NAME } from '@/lib/site';
import { AccountPictureLink } from './_components/account-picture-link';
import { Closing } from './_components/closing';
import { Desk } from './_components/desk';
import { Features } from './_components/features';
import { Hero } from './_components/hero';
import { LandingFooter } from './_components/landing-footer';
import { LandingHeader } from './_components/landing-header';
import { SampleSlice } from './_components/sample-slice';
import { StickerStory } from './_components/sticker-story';
import './landing.css';

const TITLE = `${SITE_NAME}: All the News You Asked For`;
const DESCRIPTION =
    'An RSS feed reader that puts your favorite blogs, newsletters and news sites on one page. Sort them into color-coded categories, spot what’s new at a glance, and read without the clutter.';

export const metadata: Metadata = {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: '/' },
    openGraph: { type: 'website', url: '/', siteName: SITE_NAME, title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export default function Home() {
    return (
        <div className="landing-page flex flex-1 flex-col">
            <SkipLink href="#content" className="focus:top-3 focus:left-3">
                Skip to Content
            </SkipLink>
            <LandingHeader />
            <main className="landing-main flex flex-col">
                {/* Not <main> itself: a click anywhere in it would focus it, and the next Tab start over from the top. */}
                <span id="content" tabIndex={-1} className="absolute" />
                <Hero />
                <StickerStory desk={<Desk />}>
                    <SampleSlice />
                </StickerStory>
                <Features addFeedLink={<AccountPictureLink />} />
                <Closing />
            </main>
            <LandingFooter />
        </div>
    );
}
