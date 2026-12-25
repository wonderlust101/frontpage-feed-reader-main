// A broken feed's card above its articles: what happened, when it last worked and was last tried, the one thing to do and a
// quieter way out. A check's answer takes the dates' place; one that works says the feed is back.

import type { Subscription } from '@frontpage/shared';
import { useId, type ReactNode, type Ref } from 'react';
import { Highlight } from '@/components/feedback/highlight';
import { StateCard } from '@/components/feedback/state-card';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { StillNoShow, TryAgainButton } from '@/components/feedback/try-again';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { agoOf, formatDate, readerDayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';
import { isWebUrl } from '@/lib/web-url';
import type { RetryControl } from '../_hooks/use-retry-feed';
import { retryWaitMessage, type FeedStatus } from '../_lib/feed-status';
import { FeedTimeline, TimelineBadge } from './feed-timeline';

interface FeedProblemBoxProps {
    subscription: Subscription;
    // Null (or stale) once the feed works again; the card then shows only while the retry state is `recovered`.
    status: FeedStatus | null;
    // The broken status the reader last saw: once back, an unseen copy of that card starts at its height, then folds away.
    lastBroken?: FeedStatus;
    retry: RetryControl;
    boxRef?: Ref<HTMLElement>;
    onUnsubscribe?: () => void;
    // Opens the add-feed dialog on the feed's site, wherever a new address may help.
    onAddNewAddress?: () => void;
    // Closes the card once the feed is back.
    onClose?: () => void;
}

const LINK = 'inline-flex min-h-11 items-center gap-1 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2';

const MAIN_BUTTON = 'w-full @min-[36em]:w-auto';

export function FeedProblemBox({ subscription, status, lastBroken, retry, boxRef, onUnsubscribe, onAddNewAddress, onClose }: FeedProblemBoxProps) {
    const headingId = useId();
    // A quiet feed works; one broken again after a check worked shows its problem again.
    const isBack = !status || status.kind === 'stale';
    // The broken card on screen or, once back, its ghost: without ids or a live region, so nothing names or reads it.
    const broken = isBack ? lastBroken : status;
    const problem = broken && (
        <Problem
            subscription={subscription}
            status={broken}
            retry={retry}
            headingId={isBack ? undefined : headingId}
            onUnsubscribe={onUnsubscribe}
            onAddNewAddress={onAddNewAddress}
        />
    );
    // Lemon while the problem may pass by itself, red once the reader has to act.
    const label = isBack ? (
        <TiltedLabel tone="paper" icon="healthy">Back Working</TiltedLabel>
    ) : (
        <TiltedLabel tone={status.highlight ? 'warning' : 'error'} icon={status.highlight ? 'cloud-off' : 'error'}>{status.label}</TiltedLabel>
    );

    return (
        <StateCard ref={boxRef} tabIndex={-1} aria-labelledby={headingId} label={label} className="mt-7 mb-4 scroll-mt-24">
            {isBack ? (
                <div className="grid">
                    <div className="col-start-1 row-start-1">
                        <h2 id={headingId} className="pr-10 type-state-card">
                            This Feed <Highlight>Is Back</Highlight>
                        </h2>
                        <p className="mt-1.5 text-ink-2">Its newest articles are in the list below.</p>
                        <FeedTimeline state="back" className="mt-4.5" />
                        <p className="mt-2">
                            <TimelineBadge tone="worked">Working now</TimelineBadge>
                        </p>
                        <button
                            type="button"
                            aria-label="Close"
                            onClick={onClose}
                            className="absolute top-2 right-2 grid size-11 place-items-center rounded-control text-ink-2 transition-colors duration-150 hover:bg-ink/6 hover:text-ink"
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    {/* The card shrinks to its words smoothly rather than with a jump. shortcut: browsers without interpolate-size jump. */}
                    {problem && (
                        <div
                            inert
                            className="invisible col-start-1 row-start-1 h-0 overflow-clip transition-[height] duration-300 ease-out [interpolate-size:allow-keywords] starting:h-auto motion-reduce:transition-none"
                        >
                            {problem}
                        </div>
                    )}
                </div>
            ) : (
                problem
            )}
        </StateCard>
    );
}

interface ProblemProps extends Pick<FeedProblemBoxProps, 'subscription' | 'retry' | 'onUnsubscribe' | 'onAddNewAddress'> {
    status: FeedStatus;
    // None for the unseen ghost.
    headingId: string | undefined;
}

function Problem({ subscription, status, retry, headingId, onUnsubscribe, onAddNewAddress }: ProblemProps) {
    const now = useNow();
    const { state } = retry;
    const isPassing = status.highlight !== undefined;
    const isRetrying = state.kind === 'retrying';
    // Against the clock as well as the hook's timer, so a wait that ended while the page was hidden is over when it shows.
    const waiting = state.kind === 'waiting' && now !== null && now.getTime() < state.until ? state : null;
    // Only once mounted: the server doesn't know the reader's clock.
    const triedAt = state.kind === 'still-failing' && now ? formatDate(state.triedAt, 'clock', now, readerDayOptions()) : null;
    const isAnswered = waiting !== null || triedAt !== null;
    const website = isWebUrl(subscription.siteUrl) ? subscription.siteUrl : null;
    const checkAgain = () => void retry.retry();

    return (
        <>
            <h2 id={headingId} className="type-state-card text-balance wrap-anywhere">
                {headlineOf(status)}
            </h2>
            <p className="mt-1.5 max-w-[34em] text-ink-2">{status.line}</p>
            <FeedTimeline state={isPassing ? 'passing' : 'failed'} className="mt-4.5" />
            {/* One cell: the dates, a hidden copy of the longest answer that keeps the cell's height, and the live answer,
                which takes the dates' place. The answer is never hidden, so each one is read. */}
            <div className="mt-2 grid max-w-155">
                <p className={`col-start-1 row-start-1 flex flex-wrap content-start justify-between gap-x-3 gap-y-1.5 ${isAnswered ? 'invisible' : ''}`}>
                    <TimelineBadge tone="worked">{subscription.lastSuccessAt ? `Worked until ${now ? lastWorked(subscription.lastSuccessAt, now) : ''}` : 'Never worked yet'}</TimelineBadge>{' '}
                    {subscription.lastFetchedAt && (
                        <TimelineBadge tone={isPassing ? 'passing' : 'failed'}>Tried {now ? inSentence(agoOf(subscription.lastFetchedAt, now, readerDayOptions())) : ''}</TimelineBadge>
                    )}
                </p>
                <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                    {retryWaitMessage('limit')}
                </span>
                <p aria-live={headingId ? 'polite' : undefined} className="col-start-1 row-start-1 flex items-start gap-2 text-ink-2">
                    {waiting && <span className="font-semibold text-ink">{retryWaitMessage(waiting.reason)}</span>}
                    {triedAt !== null && <StillNoShow time={triedAt} tries={1} />}
                </p>
            </div>
            {/* The main one first: on top on phones, on the left when wide. */}
            <div className="mt-4.5 flex flex-wrap items-center gap-x-5 gap-y-1.5">
                {status.primary === 'retry' ? (
                    <TryAgainButton label="Check Again" busyLabel="Checking…" isBusy={isRetrying} isWaiting={waiting !== null} onTryAgain={checkAgain} className={MAIN_BUTTON} />
                ) : (
                    <Button size="grow" className={`justify-center ${MAIN_BUTTON}`} onClick={onAddNewAddress}>
                        Find New Address
                    </Button>
                )}
                {status.primary === 'retry' && status.offersNewAddress && <QuietButton onClick={onAddNewAddress}>Find New Address</QuietButton>}
                {!status.offersNewAddress && website && (
                    <a href={website} target="_blank" rel="noopener noreferrer" className={LINK}>
                        Open Website
                        <span className="sr-only"> (opens in new tab)</span>
                    </a>
                )}
                {status.primary === 'add-new-address' && status.offersRetry && (
                    <QuietButton isOff={isRetrying || waiting !== null} onClick={checkAgain}>
                        {isRetrying ? 'Checking…' : 'Check Again'}
                    </QuietButton>
                )}
                {status.primary === 'add-new-address' && onUnsubscribe && <QuietButton onClick={onUnsubscribe}>Unsubscribe</QuietButton>}
            </div>
        </>
    );
}

// Off but never `disabled`, so focus stays on it.
function QuietButton({ isOff = false, onClick, children }: { isOff?: boolean; onClick?: () => void; children: ReactNode }) {
    return (
        <button type="button" aria-disabled={isOff || undefined} onClick={isOff ? undefined : onClick} className={LINK}>
            {children}
        </button>
    );
}

// The headline with its last words marked.
function headlineOf({ headline, highlight }: FeedStatus): ReactNode {
    if (!highlight)
        return headline;

    return (
        <>
            {headline.slice(0, -highlight.length)}
            <Highlight>{highlight}</Highlight>
        </>
    );
}

// The clock today, else the day.
function lastWorked(iso: string, now: Date): string {
    const options = readerDayOptions();

    return formatDate(iso, 'day', now, options) === formatDate(now.toISOString(), 'day', now, options) ? formatDate(iso, 'clock', now, options) : formatDate(iso, 'day', now, options);
}

// "Just now" after "Tried".
function inSentence(ago: string): string {
    return ago === 'Just now' ? 'just now' : ago;
}
