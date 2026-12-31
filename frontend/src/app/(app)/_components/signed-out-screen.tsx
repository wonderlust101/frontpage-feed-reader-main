'use client';

// In place of the reader's pages once they signed out with no answer from the server, or in another tab. As soon as there is
// one it goes on to the landing page, as signing out does; that full load drops what is left of the pages from memory.

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { EmptyPage } from '@/components/feedback/empty-page';
import { LonePage } from '@/components/feedback/error-page';
import { Button } from '@/components/ui/button';
import { DocumentTitle } from '@/components/ui/document-title';
import { finishSignOut } from '@/features/auth/signed-out-here';
import { loadPage } from '@/lib/full-page-load';
import { useOnline } from '@/lib/hooks/use-online';

const TITLE = 'You’re Signed Out';

export function SignedOutScreen() {
    const isOnline = useOnline();
    const pathname = usePathname();
    const page = useRef<HTMLDivElement>(null);
    // The browser says it's online, and nothing answers: the landing page wouldn't load either.
    const [isStuck, setIsStuck] = useState(false);

    // What had the focus is gone, and this is the news.
    useEffect(() => page.current?.querySelector('h1')?.focus(), []);

    useEffect(() => {
        if (!isOnline)
            return;

        async function goOn() {
            if (await finishSignOut())
                loadPage('/');
            else
                setIsStuck(true);
        }

        void goOn();
        // Back from the landing page, to a page the browser kept whole.
        window.addEventListener('pageshow', goOn);

        return () => window.removeEventListener('pageshow', goOn);
    }, [isOnline]);

    return (
        <LonePage>
            {/* Again on every page that Back leads to, whose own title names it. */}
            <DocumentTitle key={pathname} title={TITLE} />
            <div ref={page} className="mx-auto flex w-full max-w-page flex-1 flex-col px-5 pt-13 pb-30 @min-[48em]:justify-center @min-[48em]:py-10 @min-[48em]:pl-17">
                <div className="max-w-[54rem]">
                    <EmptyPage isAlone title={TITLE} line="Your feeds are closed on this device. Opening them again takes your password." icon="sign-out" color="sky" squareColor="lemon">
                        {isOnline && isStuck ? (
                            <Button size="grow" onClick={() => loadPage('/')} className="justify-center max-sm:w-full">
                                Back to the Home Page
                            </Button>
                        ) : (
                            // As tall as the button, at every text size, so nothing moves.
                            <p role="status" className="py-3 text-ui text-balance text-ink-2">
                                {isOnline ? 'Taking you to the home page…' : 'When you’re back online, we’ll take you to the home page.'}
                            </p>
                        )}
                    </EmptyPage>
                </div>
            </div>
        </LonePage>
    );
}
