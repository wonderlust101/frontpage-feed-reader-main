// Settings › Reading. Nothing here comes from the server (every setting lives on this device), so the page prerenders
// whole: no session read and no skeleton; the /user proxy already sends a signed-out visitor to sign in.

import type { Metadata } from 'next';
import { ReadingSettings } from './_components/reading-settings';

export const metadata: Metadata = { title: 'Reading' };

export default function ReadingPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <ReadingSettings />
        </div>
    );
}
