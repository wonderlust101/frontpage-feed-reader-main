'use client';

// What a reader page shows when its link leads nowhere: what's missing, why it may be (in a guest's words for a guest,
// who can't delete or unsubscribe), and the way on (home unless the page names a list).

import type { Route } from 'next';
import { ERROR_PILE, ERROR_ROOM } from '@/components/feedback/error-page';
import { RunOffEmpty } from '@/components/feedback/run-off';
import { TextLink } from '@/components/ui/text-link';
import { READER_HOME } from '@/lib/routes';
import { useLibrarySource } from '../_lib/library-source';

// A guest's catalogue is fixed, so a list that isn't in it is an old link or a typo, as the root not-found says.
const GUEST_BODY = 'The link may be old, or the address has a typo.';

interface MissingPageProps {
    title: string;
    body: string;
    link?: { href: Route; label: string };
}

export function MissingPage({ title, body, link = { href: READER_HOME, label: 'Go to All items' } }: MissingPageProps) {
    const { isGuest } = useLibrarySource();

    // Framed as the error pages are (ShellErrorPage): the same copy's shape, so the same room and decals.
    return (
        <div className="mx-auto w-full max-w-page px-gutter pt-2 pb-6 sm:pt-6">
            <RunOffEmpty room={ERROR_ROOM} pile={ERROR_PILE}>
                <h1 className="type-headline text-balance">{title}</h1>
                <p className="text-ui text-ink-2">{isGuest ? GUEST_BODY : body}</p>
                <TextLink href={link.href} standalone className="mt-1 self-start text-ui">
                    {link.label}
                </TextLink>
            </RunOffEmpty>
        </div>
    );
}
