'use client';

// When the root layout itself fails: this page replaces it, so it brings its own document, styles and fonts. It never
// shows the error's message (a client error's could carry anything); the reader gets the way on.

import { Logo } from '@/components/brand/logo';
import { PageNotice } from '@/components/feedback/page-notice';
import { Button } from '@/components/ui/button';
import { TextLink } from '@/components/ui/text-link';
import { SITE_NAME } from '@/lib/site';
import { FONT_VARIABLES } from './fonts';
import './globals.css';

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
    return (
        <html lang="en" className={`${FONT_VARIABLES} h-full antialiased`}>
            <body className="flex min-h-full flex-col">
                <title>{`Something went wrong · ${SITE_NAME}`}</title>
                <main id="main" className="flex flex-1 flex-col">
                    <PageNotice title="Something went wrong" description="That's a hiccup on our side. Try again in a moment." logo={<Logo size="md" />}>
                        <Button className="self-start" onClick={retry}>
                            Try again
                        </Button>
                        <TextLink href="/" standalone className="self-start text-ui">
                            Back to the home page
                        </TextLink>
                    </PageNotice>
                </main>
            </body>
        </html>
    );
}
