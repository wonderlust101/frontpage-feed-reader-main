// What a reader page shows when its link leads nowhere: what's missing, why it may be, and the way on (home unless the
// page names a list).

import type { Route } from 'next';
import { TextLink } from '@/components/ui/text-link';
import { READER_HOME } from '@/lib/routes';

interface MissingPageProps {
    title: string;
    body: string;
    link?: { href: Route; label: string };
}

export function MissingPage({ title, body, link = { href: READER_HOME, label: 'Go to All items' } }: MissingPageProps) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <h1 className="type-headline">{title}</h1>
            <p className="max-w-measure text-ink-2">{body}</p>
            <TextLink href={link.href} standalone className="self-start text-ui">
                {link.label}
            </TextLink>
        </div>
    );
}
