// feedStatus: the pill, headline and plain-English copy for a feed that is failing, dead or quiet.
// The upstream status number only picks a copy row; it never reaches the screen.

import type { FeedErrorCode, Subscription } from '@frontpage/shared';

export type FeedStatusKind = 'failing' | 'address' | 'dead' | 'stale';

export interface FeedStatus {
    kind: FeedStatusKind;
    pill: string;
    // Says "this feed", never the feed's name; '' for stale (no box).
    headline: string;
    what: string;
    can: string;
    action: 'retry' | 'settings';
    // The box's main button. Manage in Settings leads only for a passing problem the server stopped retrying.
    primary: 'retry' | 'add-new-address' | 'settings';
    // False only while the problem may pass by itself (Retry can still fix it), and for a quiet feed.
    offersNewAddress: boolean;
}

interface Copy {
    what: string;
    can: string;
}

const RETRY = "We'll keep checking the feed for you, or you can try now.";
const FIX_SOON = "The site needs to fix this, and it's usually fixed soon.";
// The copy points at the box's Add new address… button by its name.
const NEW_ADDRESS = "Use Add new address and give us the site's address. We'll look for its feed. Then unsubscribe from this one.";
const UNSUBSCRIBE_AFTER = 'add it as a new feed, then unsubscribe from this one.';
// When the backend says Retry can't help, Retry isn't offered, so the copy can't promise one.
const NO_RETRY = "We'll keep checking. If it doesn't come back, use Add new address to find the feed again.";

const COPY = {
    timeout: { what: 'The site took too long to send us its feed.', can: `The site may be slow right now. ${RETRY}` },
    network: { what: "We couldn't reach the site at all.", can: `The site may be offline for a short time. ${RETRY}` },
    http_5xx: { what: "The site has a problem, so it couldn't send its feed.", can: `${FIX_SOON} ${RETRY}` },
    not_a_feed: {
        what: "The feed's address now opens a normal web page on the site, not a feed.",
        can: `The site may have moved its feed. ${NEW_ADDRESS}`,
    },
    parse_error: { what: "The site sent its feed in a broken form, so we couldn't read it.", can: `${FIX_SOON} ${RETRY}` },
    too_large: {
        what: 'This feed is too big for us to read.',
        can: 'Look on the site for a smaller feed, like one for a single topic. Add that one as a new feed, then unsubscribe from this one.',
    },
    blocked_url: {
        what: "The feed's address points to a place we don't read from, to keep your account safe.",
        can: `Use the site's public feed instead: ${UNSUBSCRIBE_AFTER}`,
    },
    invalid_url: {
        what: "The feed's address isn't a correct web address.",
        can: 'The address may have a typing mistake. Add the right address as a new feed, then unsubscribe from this one.',
    },
} satisfies Record<Exclude<FeedErrorCode, 'http_4xx'>, Copy>;

const GONE = {
    what: "The site moved or removed this feed, so the feed's address doesn't work anymore.",
    can: `This won't fix itself. ${NEW_ADDRESS}`,
} satisfies Copy;
const PRIVATE = {
    what: "The site made this feed private, so it won't send it to us.",
    can: `We can't sign in to the site for you. If the site has a public feed, ${UNSUBSCRIBE_AFTER}`,
} satisfies Copy;
const SLOW_DOWN = {
    what: 'The site asked us to check its feed less often for now.',
    can: "You don't need to do anything. We'll give the site a short rest, then check the feed again.",
} satisfies Copy;
const REFUSED = {
    what: 'The site said no when we asked for its feed.',
    can: `The feed's address may be wrong. If the site lists another feed, ${UNSUBSCRIBE_AFTER}`,
} satisfies Copy;

function http4xxCopy(status: number | null): Copy {
    if (status === 404 || status === 410)
        return GONE;

    if (status === 401 || status === 403)
        return PRIVATE;

    return status === 429 ? SLOW_DOWN : REFUSED;
}

function isAddressProblem(error: NonNullable<Subscription['lastError']>) {
    return (
        error.code === 'invalid_url' ||
        error.code === 'not_a_feed' ||
        (error.code === 'http_4xx' && !error.retryable && (error.upstreamStatus === 404 || error.upstreamStatus === 410))
    );
}

export function feedStatus(sub: Subscription): FeedStatus | null {
    if (sub.health === 'active')
        return null;

    if (sub.health === 'stale') {
        return {
            kind: 'stale',
            pill: 'Quiet lately',
            headline: '',
            what: "The feed works; the site just hasn't posted anything new for a while. We'll keep checking.",
            can: 'Nothing is broken. Keep the feed for when the site posts again, or remove it in Settings.',
            action: 'settings',
            primary: 'settings',
            offersNewAddress: false,
        };
    }

    const error = sub.lastError;
    // An error feed with no lastError shouldn't happen; it gets the generic "network" copy.
    const copy = !error ? COPY.network : error.code === 'http_4xx' ? http4xxCopy(error.upstreamStatus) : COPY[error.code];
    const action = error?.retryable ? 'retry' : 'settings';
    const offersRetry = copy === SLOW_DOWN || copy.can.endsWith(RETRY);
    const can = action === 'settings' && offersRetry ? NO_RETRY : copy.can;
    const primary = action === 'retry' ? 'retry' : 'add-new-address';

    if (sub.health === 'dead') {
        const deadCan = `This may not fix itself. ${action === 'retry' ? 'Try once more, or use' : 'Use'} Add new address to find the feed again. Then unsubscribe from this one.`;

        return {
            kind: 'dead',
            pill: 'Stopped working',
            headline: 'This feed has stopped working.',
            what: `We have tried to get this feed for more than a week. ${copy.what}`,
            can: deadCan,
            action,
            primary,
            offersNewAddress: true,
        };
    }

    const actions = { action, primary: can === NO_RETRY ? 'settings' : primary, offersNewAddress: action === 'settings' || !offersRetry } as const;

    return error && isAddressProblem(error)
        ? { kind: 'address', pill: 'Address broken', headline: "This feed's address stopped working.", what: copy.what, can, ...actions }
        : { kind: 'failing', pill: "Can't reach", headline: "Couldn't reach this feed.", what: copy.what, can, ...actions };
}

// A Settings row's quiet line: when the feed was last checked; a quiet feed (it works) says so before that; a broken one
// says its problem in the pill's words and when it last worked, with HealthMark's mark (`dead` for Stopped working). The
// API has no last-new-item time, so a row never says "Updated".
export type HealthLine =
    | { kind: 'checked'; checkedAt: string | null }
    | { kind: 'quiet'; pill: string; checkedAt: string | null }
    | { kind: 'problem'; mark: 'failing' | 'dead'; pill: string; lastWorkedAt: string | null };

export function healthLine(sub: Subscription): HealthLine {
    const status = feedStatus(sub);

    if (!status)
        return { kind: 'checked', checkedAt: sub.lastFetchedAt };

    if (status.kind === 'stale')
        return { kind: 'quiet', pill: status.pill, checkedAt: sub.lastFetchedAt };

    return { kind: 'problem', mark: status.kind === 'dead' ? 'dead' : 'failing', pill: status.pill, lastWorkedAt: sub.lastSuccessAt };
}

// The sidebar, the All Items line and Settings all use this one meaning of "broken".
export function needsAttention(sub: Subscription): boolean {
    return sub.health === 'error' || sub.health === 'dead';
}

// The sidebar's category mark and the All Items line say it the same way.
export function attentionLabel(count: number): string {
    return count === 1 ? '1 feed needs attention' : `${count} feeds need attention`;
}

export type RetryWaitReason = 'limit' | 'busy';

// After a 429: the reader's own retry limit or a busy feed host. The box's live Retry line says it.
export function retryWaitMessage(reason: RetryWaitReason): string {
    return reason === 'limit' ? 'Too many retries at once. Try again in a little while.' : 'That site is busy. Try again in a few seconds.';
}
