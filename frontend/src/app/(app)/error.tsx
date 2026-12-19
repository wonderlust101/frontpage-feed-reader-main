'use client';

// Any page that fails, a reader's or a guest's, inside the shell (the sidebar still works). The way on goes one level
// up from the page.

import { usePathname } from 'next/navigation';
import { READER_ERROR_DESCRIPTION, ShellErrorPage } from '@/components/feedback/error-page';
import { RetryActions } from '@/components/feedback/retry-actions';
import { TextLink } from '@/components/ui/text-link';
import type { ItemScope } from '@/features/items/items-query';
import { readerListHref } from '@/lib/routes';
import { UNNAMED_LIST, useReaderList } from './_hooks/use-reader-list';
import { errorWayOn } from './_lib/error-way-on';

const WAY_ON = 'text-ui';

export default function ReaderError({ error, retry }: { error: unknown; retry: () => void }) {
    const wayOn = errorWayOn(usePathname());

    return (
        <ShellErrorPage description={READER_ERROR_DESCRIPTION}>
            <RetryActions error={error} retry={retry}>
                {wayOn?.kind === 'page' && (
                    <TextLink href={wayOn.href} standalone className={WAY_ON}>
                        {wayOn.label}
                    </TextLink>
                )}
                {wayOn?.kind === 'list' && <BackToList scope={wayOn.scope} />}
            </RetryActions>
        </ShellErrorPage>
    );
}

// The list an article was read in, by its name from the cached lists, or by its kind when they haven't loaded (likely
// when this page shows).
function BackToList({ scope }: { scope: ItemScope }) {
    const { name } = useReaderList(scope);
    const label = name === UNNAMED_LIST ? `the ${scope.kind === 'feed' ? 'feed' : 'category'}` : name;

    return (
        <TextLink href={readerListHref(scope)} standalone className={WAY_ON}>
            Back to {label}
        </TextLink>
    );
}
