'use client';

// What a reader page shows when its link leads nowhere: what's missing, why it may be (in a guest's words for a guest,
// who can't delete or unsubscribe), and the way on (home unless the page names a list).

import type { Route } from 'next';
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

    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <h1 className="type-headline">{title}</h1>
            <p className="max-w-measure text-ink-2">{isGuest ? GUEST_BODY : body}</p>
            <TextLink href={link.href} standalone className="self-start text-ui">
                {link.label}
            </TextLink>
        </div>
    );
}
