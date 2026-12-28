// The welcome as a reader gets it, on a page of its own: it fills the screen, and its layout follows the window.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { WelcomeDemo } from '../_components/demos/welcome-demo';
import { SAMPLE_DISCOVER } from '../_data/sample-welcome';

export const metadata: Metadata = {
    title: 'Welcome',
    robots: { index: false },
};

export default function WelcomePage() {
    // Its page 2 is in the address, which a page drawn ahead of time doesn't know.
    return (
        <Suspense>
            <WelcomeDemo discover={SAMPLE_DISCOVER} />
        </Suspense>
    );
}
