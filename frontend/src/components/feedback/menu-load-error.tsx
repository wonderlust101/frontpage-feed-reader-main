// The menu when its categories or feeds didn't load: no card, just the label, the words, Try Again and, where the rows
// would be, rows that failed. All Items above it still works.

import type { ReactNode } from 'react';
import type { TryAgainState } from './hooks/use-try-again';
import { TiltedLabel } from './tilted-label';
import { ShortTryAgainNote, TryAgainButton } from './try-again';

interface MenuLoadErrorProps {
    what: 'Your Categories' | 'Your Feeds';
    retry: TryAgainState;
    onTryAgain: () => void;
    children?: ReactNode;
}

export function MenuLoadError({ what, retry, onTryAgain, children }: MenuLoadErrorProps) {
    return (
        <div className="mt-3.5 border-t-[1.5px] border-edge px-3 pt-5 pb-4.5">
            <TiltedLabel size="small" className="-ml-1">
                Didn&rsquo;t Load
            </TiltedLabel>
            <p role="alert" className="mt-3 type-state-menu text-balance">
                {what} <span className="whitespace-nowrap">Didn&rsquo;t Show Up</span>
            </p>
            <div className="mt-3 flex flex-col items-start gap-3">
                <TryAgainButton isBusy={retry.isBusy} onTryAgain={onTryAgain} />
                <ShortTryAgainNote state={retry} />
            </div>
            {children}
        </div>
    );
}
