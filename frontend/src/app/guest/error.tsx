'use client';

// A guest page that fails, inside the guest shell. A category's way on is the guest feed; on the feed itself, Try again alone.

import { usePathname } from 'next/navigation';
import { ShellErrorPage } from '@/components/feedback/error-page';
import { RetryActions } from '@/components/feedback/retry-actions';
import { TextLink } from '@/components/ui/text-link';

export default function GuestError({ error, retry }: { error: unknown; retry: () => void }) {
    const onFeed = usePathname() === '/guest';

    return (
        <ShellErrorPage>
            <RetryActions error={error} retry={retry}>
                {!onFeed && (
                    <TextLink href="/guest" standalone className="text-ui">
                        Go to Feed
                    </TextLink>
                )}
            </RetryActions>
        </ShellErrorPage>
    );
}
