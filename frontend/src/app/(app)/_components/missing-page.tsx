'use client';

// A list page whose link leads nowhere: the Missing state with why (in a guest's words for a guest, who can't delete or
// unsubscribe), the way on (home unless the page names one), and All Items' newest unless the page brings its own.

import type { Route } from 'next';
import type { ReactNode } from 'react';
import type { ItemScope } from '@/features/items/items-query';
import { READER_HOME } from '@/lib/routes';
import { useLibrarySource } from '../_lib/library-source';
import { MissingStage, NewestIn } from './missing-stage';

// A guest's catalogue is fixed, so a list that isn't in it is an old link or a typo, as the root not-found says.
const GUEST_BODY = 'The link may be old, or the address has a typo.';

const ALL_ITEMS: ItemScope = { kind: 'all' };

interface MissingPageProps {
    title: string;
    body: string;
    link?: { href: Route; label: string };
    ghost?: ReactNode;
    children?: ReactNode;
}

export function MissingPage({ title, body, link = { href: READER_HOME, label: 'Go to All Items' }, ghost, children }: MissingPageProps) {
    const { isGuest } = useLibrarySource();

    // The list page's frame, so the stage sits where the list would.
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-12">
            <MissingStage title={title} why={isGuest ? GUEST_BODY : body} link={link} ghost={ghost}>
                {children ?? <NewestIn scope={ALL_ITEMS} />}
            </MissingStage>
        </div>
    );
}
