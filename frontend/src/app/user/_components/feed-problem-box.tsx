// A broken feed's problem box, a folder above the feed's date-headed days: what happened, what to do, when it last worked,
// its ways out; Retry's answer takes the dates' place. On phones the details fold behind a button; a retry that works says it's back, at the box's height.

import type { Subscription } from '@frontpage/shared';
import Link from 'next/link';
import { useId, useState, type Ref } from 'react';
import { Button, buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { formatDate, readerDayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';
import { subscriptionFeedHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import type { RetryControl } from '../_hooks/use-retry-feed';
import { retryWaitMessage, type FeedStatus } from '../_lib/feed-status';
import { LocalTime } from './local-time';

interface FeedProblemBoxProps {
    subscription: Subscription;
    // Null (or stale) once the feed works again; the box then shows only while the retry state is `recovered`.
    status: FeedStatus | null;
    // The broken status the reader last saw: once back, an unseen copy of that box keeps its height for the visit.
    lastBroken?: FeedStatus;
    retry: RetryControl;
    boxRef?: Ref<HTMLElement>;
    // Offered for a dead feed or a broken address, which may never work again.
    onUnsubscribe?: () => void;
    // Opens the add-feed dialog on the feed's site, wherever a new address may help.
    onAddNewAddress?: () => void;
}

// The bar's text links: 44px tall to tap, like TextLink's standalone links.
const BAR_LINK = 'inline-flex min-h-11 items-center gap-1 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2';

// The box is a folder: a tab over a panel whose left spine carries the tone. The tab sits on the top-left corner, so that one stays square.
const FOLDER_PANEL = '@container overflow-clip rounded-tr-panel rounded-b-panel border border-l-4 border-edge bg-ground';
const FOLDER_TAB = 'relative top-px rounded-tr-control border border-b-0 border-l-4 border-edge';

export function FeedProblemBox({ subscription, status, lastBroken, retry, boxRef, onUnsubscribe, onAddNewAddress }: FeedProblemBoxProps) {
    const headingId = useId();
    const detailsId = useId();
    // Phones only: the details fold away until the reader asks, which moves the content below (their choice).
    const [open, setOpen] = useState(false);
    const now = useNow();
    const { state } = retry;
    // A quiet feed works; one broken again after a retry worked shows its problem again.
    const isBack = !status || status.kind === 'stale';
    // The broken box on screen or, once back, its ghost: without ids or a live region, so nothing names or reads it.
    const broken = isBack ? lastBroken : status;
    const tone = isBack ? 'text-success' : 'text-error';
    const brokenIcon = broken?.kind === 'failing' ? 'cloud-off' : 'error';
    const icon = isBack ? 'healthy' : brokenIcon;
    const isRetrying = state.kind === 'retrying';
    // Against the clock as well as the hook's timer, so a wait that ended while the page was hidden is over when it shows.
    const waiting = state.kind === 'waiting' && now !== null && now.getTime() < state.until ? state : null;
    // Off while retrying or waiting, but never `disabled`, so focus stays on it.
    const isOff = isRetrying || waiting !== null;
    // Only once mounted, as LocalTime does. A 12-hour time like en-CA's "1:13 p.m." already ends the sentence.
    const triedAt = state.kind === 'still-failing' && now ? formatDate(state.triedAt, 'clock', now, readerDayOptions()) : '';
    const settingsHref = subscriptionFeedHref(subscription.id);
    const website = isWebUrl(subscription.siteUrl) ? subscription.siteUrl : null;
    const offersUnsubscribe = onUnsubscribe && (broken?.kind === 'dead' || broken?.kind === 'address');
    const isAnswered = waiting !== null || state.kind === 'still-failing';

    const brokenBody = broken && (
        <>
            <div className="flex flex-col gap-4 px-4 py-5 @min-[34em]:px-6">
                <h2 id={isBack ? undefined : headingId} className="flex items-start gap-3 type-title font-bold wrap-anywhere text-error">
                    {/* The icon's shape (cloud, alert; the back heading's check) keeps the meaning when forced colours drop the tone. */}
                    <span className="flex h-[1.2em] items-center">
                        <Icon name={brokenIcon} />
                    </span>
                    {broken.headline}
                </h2>
                <Button
                    variant="quiet"
                    aria-expanded={open}
                    aria-controls={isBack ? undefined : detailsId}
                    className="h-auto min-h-11 self-start py-2 @min-[34em]:hidden"
                    onClick={() => setOpen(!open)}
                >
                    <Icon name={open ? 'expand' : 'next'} size="inline" />
                    Why, and what to do
                </Button>
                <dl id={isBack ? undefined : detailsId} className={`${open ? '' : '@max-[34em]:hidden '}grid gap-4 @min-[34em]:pl-8 @min-[40em]:grid-cols-2 @min-[40em]:gap-8`}>
                    <div className="flex flex-col gap-1">
                        <dt className="text-meta font-semibold text-ink-2">What happened</dt>
                        <dd className="max-w-measure text-ui text-pretty">{broken.what}</dd>
                    </div>
                    <div className="flex flex-col gap-1">
                        <dt className="text-meta font-semibold text-ink-2">What you can do</dt>
                        <dd className="max-w-measure text-ui text-pretty">{broken.can}</dd>
                    </div>
                </dl>
            </div>
            <div className="flex flex-col gap-4 border-t border-rule-soft bg-ground-2 px-4 py-3 @min-[34em]:flex-row @min-[34em]:flex-wrap @min-[34em]:items-center @min-[34em]:px-6">
                {/* One cell: the dates, a hidden copy of the longest answer that keeps the cell's height, and the live
                    answer, which takes the dates' place. The answer is never hidden, so each one is read; the hook leaves that to it. */}
                <div className="grid flex-1 text-meta">
                    <p className={`col-start-1 row-start-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2 ${isAnswered ? 'invisible' : ''}`}>
                        <span className="@min-[34em]:whitespace-nowrap">Last worked {subscription.lastSuccessAt ? <LocalTime iso={subscription.lastSuccessAt} style="day" /> : 'never'}</span>
                        <span aria-hidden="true" className="hidden min-w-8 flex-1 items-center gap-1 text-error @min-[34em]:flex">
                            <span className="flex-1 border-t-2 border-dashed border-current" />
                            <Icon name="close" size="inline" />
                        </span>
                        {subscription.lastFetchedAt && (
                            <span className="@min-[34em]:whitespace-nowrap">
                                Last tried <LocalTime iso={subscription.lastFetchedAt} style="recent" />
                            </span>
                        )}
                    </p>
                    <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                        {retryWaitMessage('limit')}
                    </span>
                    <p aria-live={isBack ? undefined : 'polite'} className="col-start-1 row-start-1 font-semibold">
                        {waiting && retryWaitMessage(waiting.reason)}
                        {state.kind === 'still-failing' && (
                            <>
                                Still can&apos;t reach it. Tried <time dateTime={state.triedAt}>{triedAt}</time>
                                {triedAt.endsWith('.') ? '' : '.'}
                            </>
                        )}
                    </p>
                </div>
                {/* Primary first: on top on phones, on the right when wide; short of room, it wraps rather than squeeze the dates. */}
                <div className="flex flex-col gap-3 @min-[34em]:ml-auto @min-[34em]:flex-row-reverse @min-[34em]:flex-wrap @min-[34em]:items-center">
                    {broken.primary === 'retry' && (
                        <Button
                            aria-busy={isRetrying || undefined}
                            aria-disabled={waiting !== null || undefined}
                            className="w-full justify-center aria-disabled:cursor-not-allowed aria-disabled:opacity-40 @min-[34em]:w-auto @min-[34em]:min-w-40"
                            onClick={isOff ? undefined : () => void retry.retry()}
                        >
                            {isRetrying && <Icon name="loading" className="motion-safe:animate-spin" />}
                            {isRetrying ? 'Retrying…' : 'Retry'}
                        </Button>
                    )}
                    {broken.primary === 'settings' && (
                        <Link href={settingsHref} className={buttonClassName('primary', 'w-full justify-center @min-[34em]:w-auto')}>
                            Manage in Settings
                        </Link>
                    )}
                    {broken.primary === 'add-new-address' && (
                        <Button className="w-full justify-center @min-[34em]:w-auto" onClick={onAddNewAddress}>
                            Add new address…
                        </Button>
                    )}
                    <div className="flex flex-col items-center @min-[34em]:flex-row @min-[34em]:gap-5">
                        {broken.primary !== 'settings' && (
                            <TextLink standalone href={settingsHref}>
                                Manage in Settings
                            </TextLink>
                        )}
                        {broken.offersNewAddress && broken.primary !== 'add-new-address' && (
                            <Button variant="quiet" onClick={onAddNewAddress}>
                                Add new address…
                            </Button>
                        )}
                        {/* The add-feed dialog's help links the site, so it shows only where that dialog isn't offered. */}
                        {website && !broken.offersNewAddress && (
                            <a href={website} target="_blank" rel="noopener noreferrer" className={BAR_LINK}>
                                Open website
                                <span className="sr-only"> (opens in new tab)</span>
                                <Icon name="open-original" size="inline" />
                            </a>
                        )}
                        {offersUnsubscribe && (
                            <Button variant="quiet" onClick={onUnsubscribe}>
                                Unsubscribe…
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </>
    );

    return (
        <section ref={boxRef} tabIndex={-1} aria-labelledby={headingId} className="my-4 scroll-mt-24">
            {/* The spine and tab edge carry the tone as lines, as a folder's colour; the success colour is never a fill. */}
            <p
                className={`${FOLDER_TAB} inline-flex items-center gap-2 bg-ground px-3.5 py-1.5 font-display text-ui font-bold ${tone}`}
                style={{ borderLeftColor: 'currentColor' }}
            >
                <Icon name={icon} size="inline" />
                {isBack ? 'Back working' : status.pill}
            </p>
            <div className={`${FOLDER_PANEL} ${isBack ? 'border-l-success' : 'border-l-error'}`}>
                {isBack ? (
                    // One cell: "This feed is back." over an unseen ghost of the box the reader saw (folded or open, as it
                    // was), so the list below doesn't move up for the rest of the visit.
                    <div className="grid">
                        <div className="col-start-1 row-start-1 flex flex-col gap-4 px-4 py-5 @min-[34em]:px-6">
                            <h2 id={headingId} className="flex items-start gap-3 type-title font-bold wrap-anywhere text-success">
                                <span className="flex h-[1.2em] items-center">
                                    <Icon name="healthy" />
                                </span>
                                This feed is back.
                            </h2>
                            <p className="text-ui @min-[34em]:pl-8">Its newest articles are in the list below.</p>
                        </div>
                        {brokenBody && (
                            <div inert className="invisible col-start-1 row-start-1">
                                {brokenBody}
                            </div>
                        )}
                    </div>
                ) : (
                    brokenBody
                )}
            </div>
        </section>
    );
}
