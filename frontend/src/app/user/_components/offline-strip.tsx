// The offline strip over an article list: a softer problem box, a slim panel with a warning spine, saying what still
// works. It takes the problem box's place offline; the list page announces the change, as a filled region often isn't read.

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

// How long Try again shows Trying… before saying the browser is still offline. A beat, not the reads' own promise: the
// counts read pauses while offline, so it would only settle on reconnect.
export const TRY_BEAT_MS = 800;

export function OfflineStrip({ onTryAgain }: { onTryAgain: () => void }) {
    const [state, setState] = useState<'idle' | 'trying' | 'still-offline'>('idle');
    const isTrying = state === 'trying';
    const isStillOffline = state === 'still-offline';

    useEffect(() => {
        if (!isTrying)
            return;

        const timer = setTimeout(() => setState(navigator.onLine ? 'idle' : 'still-offline'), TRY_BEAT_MS);

        return () => clearTimeout(timer);
    }, [isTrying]);

    function tryAgain() {
        setState('trying');
        onTryAgain();
    }

    return (
        <div className="@container my-4">
            <div className="flex flex-col gap-x-6 gap-y-1 rounded-panel border border-l-4 border-rule-soft border-l-warning bg-ground px-4 py-2 @min-[34em]:flex-row @min-[34em]:items-center @min-[34em]:pl-5">
                <div className="flex flex-1 items-start gap-3 py-1 text-ui">
                    {/* The crossed-out signal keeps the meaning when forced colours drop the warning tone. */}
                    <span className="flex h-[1.5em] items-center text-warning">
                        <Icon name="offline" size="action" />
                    </span>
                    {/* Two whole sentences share one cell, so the answer takes the explanation's place and the strip never grows.
                        The answer is never hidden, and empty while trying, so each one is read. */}
                    <div className="grid">
                        <p className={`col-start-1 row-start-1 ${isStillOffline ? 'invisible' : ''}`}>
                            <strong className="font-semibold">You&apos;re offline.</strong>{' '}
                            <span className="text-ink-2">What&apos;s loaded still works; we&apos;ll catch up when you&apos;re back.</span>
                        </p>
                        <p aria-live="polite" className="col-start-1 row-start-1">
                            {isStillOffline && (
                                <>
                                    <strong className="font-semibold">You&apos;re offline.</strong> Reconnect, then try again.
                                </>
                            )}
                        </p>
                    </div>
                </div>
                {/* Both labels share one cell, so the button keeps the wider one's width; busy, never disabled, so focus stays. */}
                <Button variant="quiet" aria-busy={isTrying || undefined} className="self-start pl-8 @min-[34em]:self-auto @min-[34em]:pl-0" onClick={isTrying ? undefined : tryAgain}>
                    <span className="grid">
                        <span aria-hidden={isTrying || undefined} className={`col-start-1 row-start-1 ${isTrying ? 'invisible' : ''}`}>
                            Try again
                        </span>
                        <span aria-hidden={!isTrying || undefined} className={`col-start-1 row-start-1 ${isTrying ? '' : 'invisible'}`}>
                            Trying…
                        </span>
                    </span>
                </Button>
            </div>
        </div>
    );
}
