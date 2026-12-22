'use client';

// What a list page shows when its link leads nowhere: the site's not-found notice (DESIGN.md: centred, no stickers), with
// why (in a guest's words for a guest, who can't delete or unsubscribe) and the way on (home unless the page names one).

import type { Route } from 'next';
import { PageNotice } from '@/components/feedback/page-notice';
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

    // No logo: the shell's header already says where the reader is.
    return (
        <PageNotice title={title} description={isGuest ? GUEST_BODY : body}>
            <TextLink href={link.href} standalone className="self-start text-ui">
                {link.label}
            </TextLink>
        </PageNotice>
    );
}
