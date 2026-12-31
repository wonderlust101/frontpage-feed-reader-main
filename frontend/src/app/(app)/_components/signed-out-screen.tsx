'use client';

// In place of the reader's pages once they signed out with no answer from the server, here or in another tab. Its way on is
// a full load, which drops what is left of them from memory, so it waits for the connection.

import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import { EmptyPage } from '@/components/feedback/empty-page';
import { LonePage } from '@/components/feedback/error-page';
import { Button } from '@/components/ui/button';
import { DocumentTitle } from '@/components/ui/document-title';
import { finishSignOut, hasPageKey } from '@/features/auth/signed-out-here';
import { loadPage } from '@/lib/full-page-load';
import { useOnline } from '@/lib/hooks/use-online';
import { READER_HOME } from '@/lib/routes';

const TITLE = 'You’re Signed Out';

export function SignedOutScreen() {
    const isOnline = useOnline();
    const pathname = usePathname();
    const page = useRef<HTMLDivElement>(null);
    const waitId = useId();

    // What had the focus is gone, and this is the news.
    useEffect(() => page.current?.querySelector('h1')?.focus(), []);

    useEffect(() => {
        if (isOnline)
            void finishSignOut();
    }, [isOnline]);

    // Somebody may have signed in since, in another tab.
    const goOn = () => loadPage(hasPageKey() ? READER_HOME : '/sign-in');

    return (
        <LonePage>
            {/* Again on every page that Back leads to, whose own title names it. */}
            <DocumentTitle key={pathname} title={TITLE} />
            <div ref={page} className="mx-auto flex w-full max-w-page flex-1 flex-col px-5 pt-13 pb-30 @min-[48em]:justify-center @min-[48em]:py-10 @min-[48em]:pl-17">
                <div className="max-w-[54rem]">
                    <EmptyPage isAlone title={TITLE} line="Your feeds are closed on this device. Opening them again takes your password." icon="sign-out" color="sky" squareColor="lemon">
                        <Button
                            size="grow"
                            aria-disabled={!isOnline || undefined}
                            aria-describedby={isOnline ? undefined : waitId}
                            onClick={isOnline ? goOn : undefined}
                            className="justify-center aria-disabled:cursor-not-allowed aria-disabled:opacity-40 max-sm:w-full"
                        >
                            Sign In
                        </Button>
                        {/* Keeps its room once online, so nothing moves. */}
                        <p id={waitId} className={`text-meta text-ink-2 ${isOnline ? 'invisible' : ''}`}>
                            Waiting for your connection
                        </p>
                    </EmptyPage>
                </div>
            </div>
        </LonePage>
    );
}
