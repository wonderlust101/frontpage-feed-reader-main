'use client';

// Shown when the API can't check the session, instead of sending the reader to sign-in as if signed out.

import { PageNotice } from '@/components/feedback/page-notice';
import { TextLink } from '@/components/ui/text-link';
import { AccountUnavailable } from '@/features/auth/components/account-unavailable';
import { ACCOUNT_UNAVAILABLE_HEADING } from '@/features/auth/headings';

export default function AccountError({ error, retry }: { error: unknown; retry: () => void }) {
    return (
        <PageNotice {...ACCOUNT_UNAVAILABLE_HEADING}>
            <AccountUnavailable error={error} retry={retry} />
            <TextLink href="/" standalone className="self-start text-ui">
                Back to the home page
            </TextLink>
        </PageNotice>
    );
}
