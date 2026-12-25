'use client';

// A page that failed to load, inside a shell or on a page of its own with the logo (nothing else there says where the reader
// is). True whatever broke, since an error page never learns the cause.

import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { DocumentTitle } from '@/components/ui/document-title';
import { HiccupLine } from './retry-actions';
import type { ArtKind } from './state-art';
import { StatePage, stateTitle } from './state-page';

// Inside the reader's or the guest's shell, in the place the page would have filled. `children`: the page's RetryActions.
export function ShellErrorPage({ kind, children }: { kind: ArtKind; children: ReactNode }) {
    return (
        <>
            <DocumentTitle title={stateTitle('error', kind)} />
            <StatePage tone="error" kind={kind} line={<HiccupLine />}>{children}</StatePage>
        </>
    );
}

// A page of its own (the landing page, the app-wide safety net, the root layout's crash page).
export function FullPageError({ children }: { children: ReactNode }) {
    return (
        <LonePage>
            <DocumentTitle title={stateTitle('error', 'page')} />
            <StatePage tone="error" kind="page" line={<HiccupLine />} isAlone>{children}</StatePage>
        </LonePage>
    );
}

// The logo over a page with nothing else on it.
export function LonePage({ children }: { children: ReactNode }) {
    return (
        <main id="main" className="@container flex flex-1 flex-col text-ui">
            <div className="mx-auto w-full max-w-page px-5 pt-7 @min-[48em]:pl-17">
                <Logo size="md" />
            </div>
            {children}
        </main>
    );
}
