'use client';

// When the root layout itself fails: this page replaces it, so it brings its own document, styles, fonts and the saved
// reading settings (theme, text size) the layout would have applied before the first paint.

import { useLayoutEffect } from 'react';
import { FullPageError } from '@/components/feedback/error-page';
import { RetryActions } from '@/components/feedback/retry-actions';
import { stateTitle } from '@/components/feedback/state-page';
import { TextLink } from '@/components/ui/text-link';
import { SAVED_PREFERENCES, SAVED_PREFERENCES_SCRIPT } from '@/lib/preferences/saved-preferences';
import { SITE_NAME } from '@/lib/site';
import { FONT_VARIABLES } from './fonts';
import './globals.css';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
    // The script covers a crash while the page is drawn on the server. A crash after load re-renders <html> without the
    // attributes it set, so they are copied back here, before the browser paints.
    useLayoutEffect(() => {
        try {
            for (const { key, attribute, values } of Object.values(SAVED_PREFERENCES)) {
                const value = localStorage.getItem(key);

                if (value !== null && (values as readonly string[]).includes(value))
                    document.documentElement.dataset[attribute] = value;
            }
        } catch {
            // Blocked storage: the defaults stand, as with the script.
        }
    }, []);

    return (
        <html lang="en" suppressHydrationWarning className={`${FONT_VARIABLES} h-full antialiased`}>
            <head>
                <script dangerouslySetInnerHTML={{ __html: SAVED_PREFERENCES_SCRIPT }} />
            </head>
            <body className="flex min-h-full flex-col">
                <title>{`${stateTitle('error', 'page')} · ${SITE_NAME}`}</title>
                <FullPageError>
                    <RetryActions error={error} retry={retry}>
                        <TextLink href="/" standalone className="text-ui">
                            Back to the Home Page
                        </TextLink>
                    </RetryActions>
                </FullPageError>
            </body>
        </html>
    );
}
