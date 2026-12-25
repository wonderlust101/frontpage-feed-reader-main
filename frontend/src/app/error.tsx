'use client';

// The app-wide safety net: the landing page, /design-system, and any area's own layout (an area's error.tsx can't catch it).

import { FullPageError } from '@/components/feedback/error-page';
import { RetryActions } from '@/components/feedback/retry-actions';
import { TextLink } from '@/components/ui/text-link';

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
    return (
        <FullPageError>
            <RetryActions error={error} retry={retry}>
                <TextLink href="/" standalone className="text-ui">
                    Back to the Home Page
                </TextLink>
            </RetryActions>
        </FullPageError>
    );
}
