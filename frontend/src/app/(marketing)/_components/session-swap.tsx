// What a slot shows signed out and signed in, both kept in one grid cell so the slot is as big as the bigger one and the
// swap moves nothing. The cookie is read under Suspense, so the page stays prerendered with the signed-out version.

import { headers } from 'next/headers';
import { Suspense, type ReactNode } from 'react';
import { hasSessionCookie } from '@/lib/session-cookie';

interface SessionSwapProps {
    signedOut: ReactNode;
    signedIn: ReactNode;
    // Layout of the stack itself (alignment), for its slot.
    className?: string;
}

export function SessionSwap(props: SessionSwapProps) {
    return (
        <Suspense fallback={<SwapStack {...props} isSignedIn={false} />}>
            <ResolvedSwap {...props} />
        </Suspense>
    );
}

async function ResolvedSwap(props: SessionSwapProps) {
    return <SwapStack {...props} isSignedIn={hasSessionCookie(await headers())} />;
}

// The version not shown keeps its room but can't be seen, reached or read out. The one column is never wider than the
// space it's given, so with very large text the versions wrap rather than widening the page.
export function SwapStack({ signedOut, signedIn, className = '', isSignedIn }: SessionSwapProps & { isSignedIn: boolean }) {
    return (
        <div className={`grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1] ${className}`}>
            <div className={isSignedIn ? 'invisible' : ''} inert={isSignedIn}>
                {signedOut}
            </div>
            <div className={isSignedIn ? '' : 'invisible'} inert={!isSignedIn}>
                {signedIn}
            </div>
        </div>
    );
}
