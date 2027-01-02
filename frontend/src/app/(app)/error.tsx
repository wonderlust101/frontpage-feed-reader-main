'use client';

// Any page that fails, a reader's or a guest's, inside the shell (the sidebar still works). The way on goes one level
// up from the page.

import { usePathname } from 'next/navigation';
import { FullPageError, ShellErrorPage } from '@/components/feedback/error-page';
import { RetryActions } from '@/components/feedback/retry-actions';
import { TextLink } from '@/components/ui/text-link';
import type { Route } from 'next';
import { WELCOME_PAGE } from '@/lib/routes';
import { useLoadAsReader } from './_hooks/use-load-as-reader';
import { UNNAMED_LIST, usePathScope, useReaderList } from './_hooks/use-reader-list';
import { errorKind, errorWayOn } from './_lib/error-way-on';

const WAY_ON = 'text-ui';

export default function ReaderError({ error, retry }: { error: unknown; retry: () => void }) {
    const pathname = usePathname();
    // A guest's link to the page they are on brings the reader's with the same address, which GuestPage doesn't notice.
    const isLoading = useLoadAsReader();
    const wayOn = errorWayOn(pathname);
    const actions = (
        <RetryActions error={error} retry={retry}>
            {wayOn?.kind === 'page' && (
                <TextLink href={wayOn.href} standalone className={WAY_ON}>
                    {wayOn.label}
                </TextLink>
            )}
            {wayOn?.kind === 'list' && <BackToList href={wayOn.href} list={wayOn.list} />}
        </RetryActions>
    );

    if (isLoading)
        return null;

    // The welcome has no shell around it.
    if (pathname === WELCOME_PAGE)
        return <FullPageError>{actions}</FullPageError>;

    return <ShellErrorPage kind={errorKind(pathname)}>{actions}</ShellErrorPage>;
}

// The list an article was read in, by its name from the cached lists, or by its kind when they haven't loaded (likely
// when this page shows).
function BackToList({ href, list }: { href: Route; list: 'all' | 'category' | 'feed' }) {
    const scope = usePathScope(href);
    const { name } = useReaderList(scope ?? { kind: 'all' });
    const label = !scope || name === UNNAMED_LIST ? `the ${list === 'feed' ? 'feed' : 'category'}` : name;

    return (
        <TextLink href={href} standalone className={WAY_ON}>
            Back to {label}
        </TextLink>
    );
}
