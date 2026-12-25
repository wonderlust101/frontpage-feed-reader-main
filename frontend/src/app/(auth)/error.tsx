'use client';

// Any auth page that fails, in the auth frame: what happened on the left, the Lemon panel's calm line on the right.

import { RetryActions } from '@/components/feedback/retry-actions';
import { HICCUP, StateHeading, stateTitle } from '@/components/feedback/state-page';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { DocumentTitle } from '@/components/ui/document-title';
import { TextLink } from '@/components/ui/text-link';
import { AuthFrame } from './_components/auth-frame';
import { AUTH_PANELS } from './_data/panels';

const HEADING = (
    <div className="@container">
        <div className="mb-4.5 -ml-1.5"><TiltedLabel>Didn’t Load</TiltedLabel></div>
        <StateHeading tone="error" kind="page" />
        <p className="mt-2.5 text-ui text-balance text-ink-2">{HICCUP}</p>
    </div>
);

export default function AuthError({ error, retry }: { error: unknown; retry: () => void }) {
    return (
        <AuthFrame panel={AUTH_PANELS.pageError} heading={HEADING}>
            <DocumentTitle title={stateTitle('error', 'page')} />
            <RetryActions error={error} retry={retry}>
                <TextLink href="/" standalone className="text-ui">Back to the Home Page</TextLink>
            </RetryActions>
        </AuthFrame>
    );
}
