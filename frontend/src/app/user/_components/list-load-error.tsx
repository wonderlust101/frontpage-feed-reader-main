// When an article list's first page couldn't load: what failed, why, and Try again, with when it was last tried. The
// header's rule above it stays whole.

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { LocalTime } from './local-time';

interface ListLoadErrorProps {
    failure: RequestFailure;
    failedAt: string;
    // While the list is read again: "Trying again…", busy but never disabled, so focus stays on the button.
    busy: boolean;
    onTryAgain: () => void;
}

export function ListLoadError({ failure, failedAt, busy, onTryAgain }: ListLoadErrorProps) {
    return (
        <div role="alert" className="mt-10 flex flex-col items-center gap-3 text-center">
            <p className="type-title font-semibold text-error">Couldn&apos;t load your articles.</p>
            <p className="max-w-measure text-ui text-ink-2">{failureMessage(failure, {})}</p>
            <div className="mt-2 flex w-full items-center gap-4">
                <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />
                <Button variant="secondary" aria-busy={busy || undefined} className="w-full max-w-60 justify-center" onClick={busy ? undefined : onTryAgain}>
                    {busy && <Icon name="loading" className="motion-safe:animate-spin" />}
                    {busy ? 'Trying again…' : 'Try again'}
                </Button>
                <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />
            </div>
            <p className="text-meta text-muted">
                Tried <LocalTime iso={failedAt} style="clock" />
            </p>
        </div>
    );
}
