// A broken feed's card above its articles: what happened, when it last worked and was last tried, the one thing to do and a
// quieter way out. A check's answer takes the dates' place; one that works says the feed is back.

import type { Subscription } from '@frontpage/shared';
import { useEffect, useEffectEvent, useId, useRef, type ReactNode, type Ref } from 'react';
import { useArrival } from '@/components/feedback/hooks/use-arrival';
import { StateCard } from '@/components/feedback/state-card';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { StillNoShow, TryAgainButton } from '@/components/feedback/try-again';
import { Button } from '@/components/ui/button';
import { agoOf, formatDate, readerDayOptions } from '@/features/items/day-groups';
import { useHeld } from '@/lib/hooks/use-held';
import { useNow } from '@/lib/hooks/use-now';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { isWebUrl } from '@/lib/web-url';
import type { RetryControl } from '../_hooks/use-retry-feed';
import { retryWaitMessage, type FeedStatus, type ProblemTone } from '../_lib/feed-status';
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
    // The feed is back and its card has shown for long enough: takes it away.
    onLeft?: () => void;
}

const LINK = 'inline-flex min-h-11 items-center gap-1 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2';

const LABEL_LOOKS = {
    unreachable: { tone: 'warning', icon: 'cloud-off' },
    passing: { tone: 'warning', icon: 'refresh' },
    failed: { tone: 'error', icon: 'error' },
} as const satisfies Record<ProblemTone, object>;

const MAIN_BUTTON = 'w-full @min-[36em]:w-auto';

// How long "This Feed Is Back" shows, and how long it takes to leave.
export const BACK_WORKING_MS = 3_000;
const LEAVE_MS = 300;

export function FeedProblemBox({ subscription, status, lastBroken, retry, boxRef, onUnsubscribe, onAddNewAddress, onLeft }: FeedProblemBoxProps) {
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
    const label = isBack ? (
        <TiltedLabel tone="success" icon="healthy">Back Working</TiltedLabel>
    ) : (
        <TiltedLabel {...LABEL_LOOKS[status.tone]}>{status.label}</TiltedLabel>
    );

    return (
        <StateCard ref={boxRef} tabIndex={-1} aria-labelledby={headingId} label={label} className="mt-7 mb-4 scroll-mt-24">
            {isBack ? (
                <div className="grid">
                    <LeavingNews onLeft={onLeft}>
                        <h2 id={headingId} className="type-state-card">
                            This Feed Is Back
                        </h2>
                        <p className="mt-1.5 text-ink-2">Its newest articles are in the list below.</p>
                        <FeedTimeline state="back" className="mt-4.5" />
                        <p className="mt-2">
                            <TimelineBadge tone="worked">Working now</TimelineBadge>
                        </p>
                    </LeavingNews>
                    {problem && <FoldAway>{problem}</FoldAway>}
                </div>
            ) : (
                problem
            )}
        </StateCard>
    );
}

// Good news needs no button: the card leaves by itself, waiting while the reader points at it.
function LeavingNews({ onLeft, children }: { onLeft?: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const left = useEffectEvent(() => onLeft?.());

    useEffect(() => {
        const card = ref.current?.closest('section');
        let timer: ReturnType<typeof setTimeout>;
        let isHeld = false;
        let leaving: Animation[] = [];

        if (!card)
            return;

        const wait = () => {
            timer = setTimeout(() => {
                // Once it goes it goes: held halfway, it would stay as an unseen gap.
                card.removeEventListener('pointerenter', hold);
                leaving = leave(card);
                timer = setTimeout(left, isMotionReduced() ? 150 : LEAVE_MS);
            }, BACK_WORKING_MS);
        };
        const hold = () => {
            isHeld = true;
            clearTimeout(timer);
        };
        // A pointer resting there since Check Again never held it, so its leaving starts nothing.
        const release = () => {
            if (isHeld)
                wait();

            isHeld = false;
        };

        wait();
        card.addEventListener('pointerenter', hold);
        card.addEventListener('pointerleave', release);

        return () => {
            clearTimeout(timer);
            leaving.forEach((animation) => animation.cancel());
            card.removeEventListener('pointerenter', hold);
            card.removeEventListener('pointerleave', release);
        };
    }, []);

    return <div ref={ref} className="col-start-1 row-start-1">{children}</div>;
}

// It fades, then its room closes, so the articles under it glide up rather than jump. Its margins end short of nothing by
// its two edges and the page's gap, which go with it.
function leave(card: HTMLElement): Animation[] {
    const easing = tokenEasing('out');
    const { marginTop, marginBottom } = getComputedStyle(card);
    const gap = parseFloat(getComputedStyle(card.parentElement ?? card).rowGap) || 0;
    const edges = card.offsetHeight - card.clientHeight;

    if (isMotionReduced())
        return [card.animate({ opacity: [1, 0] }, { duration: 150, easing, fill: 'forwards' })];

    return [
        card.animate({ opacity: [1, 0] }, { duration: 120, easing, fill: 'forwards' }),
        card.animate(
            { height: [`${card.offsetHeight}px`, `${edges}px`], marginTop: [marginTop, '0px'], marginBottom: [marginBottom, `${-gap - edges}px`] },
            { duration: LEAVE_MS - 100, delay: 100, easing, fill: 'forwards' },
        ),
    ];
}

// The broken card's unseen copy, folding away under the new words, so the card shrinks to them rather than jumps.
function FoldAway({ children }: { children: ReactNode }) {
    const ref = useArrival<HTMLDivElement>((copy) => {
        // To the new words' height: on its way to nothing it would pass that in a frame, a jump all the same.
        const words = copy.previousElementSibling as HTMLElement;

        copy.animate({ height: [`${copy.scrollHeight}px`, `${words.offsetHeight}px`] }, { duration: 200, easing: tokenEasing('out') });
    });

    return (
        <div ref={ref} inert className="invisible col-start-1 row-start-1 h-0 overflow-clip">
            {children}
        </div>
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
    const isRetrying = state.kind === 'retrying';
    // The last answer stays while the next check runs: the dates never flash back between two of them.
    const answer = useHeld(state, isRetrying);
    // Against the clock as well as the hook's timer, so a wait that ended while the page was hidden is over when it shows.
    const waiting = state.kind === 'waiting' && now !== null && now.getTime() < state.until ? state : null;
    // Only once mounted: the server doesn't know the reader's clock.
    const failed = answer.kind === 'still-failing' && now ? { time: formatDate(answer.triedAt, 'clock', now, readerDayOptions()), tries: answer.tries } : null;
    const isAnswered = waiting !== null || failed !== null;
    const website = isWebUrl(subscription.siteUrl) ? subscription.siteUrl : null;
    const checkAgain = () => void retry.retry();

    return (
        <>
            <h2 id={headingId} className="type-state-card text-balance wrap-anywhere">
                {status.headline}
            </h2>
            <p className="mt-1.5 max-w-[34em] text-ink-2">{status.line}</p>
            <FeedTimeline state={status.tone} className="mt-4.5" />
            {/* One cell: the dates, a hidden copy of the longest answer that keeps the cell's height, and the live answer,
                which takes the dates' place. The answer is never hidden, so each one is read. */}
            <div className="mt-2 grid">
                <p className={`col-start-1 row-start-1 flex max-w-155 flex-wrap content-start justify-between gap-x-3 gap-y-1.5 ${isAnswered ? 'invisible' : ''}`}>
                    <TimelineBadge tone="worked">{subscription.lastSuccessAt ? `Worked until ${now ? lastWorked(subscription.lastSuccessAt, now) : ''}` : 'Never worked yet'}</TimelineBadge>{' '}
                    {subscription.lastFetchedAt && (
                        <TimelineBadge tone={status.tone}>Tried {now ? inSentence(agoOf(subscription.lastFetchedAt, now, readerDayOptions())) : ''}</TimelineBadge>
                    )}
                </p>
                <span aria-hidden="true" className="invisible col-start-1 row-start-1 flex items-start gap-2">
                    <StillNoShow time="12:00 a.m." tries={22} />
                </span>
                <p aria-live={headingId ? 'polite' : undefined} className="col-start-1 row-start-1 flex items-start gap-2 text-ink-2">
                    {waiting && <span className="font-semibold text-ink">{retryWaitMessage(waiting.reason)}</span>}
                    {failed && <StillNoShow {...failed} />}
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

// The clock today, else the day.
function lastWorked(iso: string, now: Date): string {
    const options = readerDayOptions();

    return formatDate(iso, 'day', now, options) === formatDate(now.toISOString(), 'day', now, options) ? formatDate(iso, 'clock', now, options) : formatDate(iso, 'day', now, options);
}

// "Just now" after "Tried".
function inSentence(ago: string): string {
    return ago === 'Just now' ? 'just now' : ago;
}
