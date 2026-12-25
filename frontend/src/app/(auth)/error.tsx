'use client';

// Any auth page that fails, in the auth frame: what happened on the left, the Lemon panel's playful line on the
// right (a strip without it on phones).

import { useState } from 'react';
import { recentRetry } from '@/components/feedback/last-retry';
import { HiccupLine, RetryActions } from '@/components/feedback/retry-actions';
import { StateHeading, stateTitle } from '@/components/feedback/state-page';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { DocumentTitle } from '@/components/ui/document-title';
import { TextLink } from '@/components/ui/text-link';
import { AuthPanelText } from '@/features/auth/components/auth-step-frame';
import { AuthFrame } from './_components/auth-frame';
import { AUTH_PANELS } from './_data/panels';

const HEADING = (
    <div className="@container">
        <div className="mb-4.5 -ml-1.5"><TiltedLabel>Didn’t Load</TiltedLabel></div>
        <StateHeading tone="error" kind="page" />
        <p className="mt-2.5 text-ui text-balance text-ink-2"><HiccupLine /></p>
    </div>
);

// On a phone the panel is only a strip, so the message comes first.
const PANEL_TEXT = (
    <div className="max-lg:h-7 max-lg:*:hidden lg:contents">
        <AuthPanelText headline={AUTH_PANELS.pageError.headline} line={AUTH_PANELS.pageError.line} />
    </div>
);

export default function AuthError({ error, retry }: { error: unknown; retry: () => void }) {
    const [arrives] = useState(() => recentRetry() === null);

    return (
        <AuthFrame arrives={arrives} panel={AUTH_PANELS.pageError} panelText={PANEL_TEXT} heading={HEADING}>
            <DocumentTitle title={stateTitle('error', 'page')} />
            <RetryActions error={error} retry={retry}>
                <TextLink href="/" standalone className="text-ui">Back to the Home Page</TextLink>
            </RetryActions>
        </AuthFrame>
    );
}
