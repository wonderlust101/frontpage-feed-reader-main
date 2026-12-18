'use client';

// Any auth page that fails, in the auth frame: the error pages' copy on the left, the Lemon panel's calm line on the right.

import { useState } from 'react';
import { ERROR_PAGE_HEADING } from '@/components/feedback/error-page';
import { mountedAfterRetry, RetryActions } from '@/components/feedback/retry-actions';
import { DocumentTitle } from '@/components/ui/document-title';
import { AuthHeading } from '@/features/auth/components/auth-step-frame';
import { AuthFrame } from './_components/auth-frame';
import { AUTH_PANELS } from './_data/panels';

export default function AuthError({ error, retry }: { error: unknown; retry: () => void }) {
    const [retried] = useState(mountedAfterRetry);

    return (
        <AuthFrame
            panel={AUTH_PANELS.pageError}
            heading={<AuthHeading {...ERROR_PAGE_HEADING} />}
            aside={{ label: 'Back to the home page', href: '/' }}
            arrive={!retried}
        >
            <DocumentTitle title={ERROR_PAGE_HEADING.title} />
            <RetryActions error={error} retry={retry} />
        </AuthFrame>
    );
}
