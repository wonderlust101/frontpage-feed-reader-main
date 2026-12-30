// feedStatus: the pill, the card's words and a plain sentence on the cause, for a feed that is failing, dead or quiet.
// The upstream status number only picks a copy row; it never reaches the screen.

import type { FeedErrorCode, Subscription } from '@frontpage/shared';
import type { HealthMarkState } from '@/components/ui/health-mark';

export type FeedStatusKind = 'failing' | 'address' | 'dead' | 'stale';

// How the card looks: amber when the problem may pass by itself (its own words and icon when the site never answered), red
// when the reader has to act.
export type ProblemTone = 'unreachable' | 'passing' | 'failed';

export interface FeedStatus {
    kind: FeedStatusKind;
    // The card's tilted label, and the same words inside a line (Settings' rows, the sidebar, an article's byline).
    label: string;
    pill: string;
    // Their mark, in the card's colour.
    mark: HealthMarkState;
    // The card's words: the headline says what happened and never names the feed. '' for stale (no card).
    headline: string;
    line: string;
    tone: ProblemTone;
    // One plain sentence on the cause, for places with no room for the card (Settings' rows and menu).
    what: string;
    // The card's one main button, and which of the two actions it offers at all.
    primary: 'retry' | 'add-new-address';
    offersRetry: boolean;
    offersNewAddress: boolean;
}

interface Copy {
    headline: string;
    line: string;
    // Left out for 'failed'.
    tone?: ProblemTone;
    what: string;
}

// The server checks every followed feed for good, however long it has failed, so any line may promise more checks.
const COPY = {
    timeout: {
        headline: 'This Site Isn’t Answering',
        tone: 'unreachable',
        line: 'It may be down for a bit. We’ll keep checking.',
        what: 'The site took too long to send us its feed.',
    },
    network: {
        headline: 'This Site Isn’t Answering',
        tone: 'unreachable',
        line: 'It may be down for a bit. We’ll keep checking.',
        what: 'We couldn’t reach the site at all.',
    },
    http_5xx: {
        headline: 'This Site Is Having Problems',
        tone: 'passing',
        line: 'The problem is on the site’s side. These usually get fixed soon, and we’ll keep checking.',
        what: 'The site has a problem, so it couldn’t send its feed.',
    },
    not_a_feed: {
        headline: 'This Feed Needs a New Address',
        line: 'The site moved it or took it down without telling us. It won’t fix itself.',
        what: 'The feed’s address now opens a normal web page on the site, not a feed.',
    },
    parse_error: {
        headline: 'We Can’t Read This Feed',
        tone: 'passing',
        line: 'The site sent it in a broken form. We’ll keep checking for one we can read.',
        what: 'The site sent its feed in a broken form, so we couldn’t read it.',
    },
    too_large: {
        headline: 'This Feed Is Too Big to Load',
        line: 'It’s bigger than we can load. Look for a smaller one on the site, like a single topic.',
        what: 'This feed is too big for us to read.',
    },
    blocked_url: {
        headline: 'We Can’t Open This Address',
        line: 'It points to a place we don’t read from, to keep your account safe. Try the site’s public feed.',
        what: 'The feed’s address points to a place we don’t read from, to keep your account safe.',
    },
    invalid_url: {
        headline: 'This Address Doesn’t Work',
        line: 'It may have a typo in it. Add the right one and we’ll take it from there.',
        what: 'The feed’s address isn’t a correct web address.',
    },
} satisfies Record<Exclude<FeedErrorCode, 'http_4xx'>, Copy>;

const GONE = {
    ...COPY.not_a_feed,
    what: 'The site moved or removed this feed, so the feed’s address doesn’t work anymore.',
} satisfies Copy;
const PRIVATE = {
    headline: 'This Feed Is Private Now',
    line: 'The site made it private, so it won’t send it to us. If there’s a public feed, add that one instead.',
    what: 'The site made this feed private, so it won’t send it to us.',
} satisfies Copy;
const SLOW_DOWN = {
    headline: 'We Checked This Site Too Often',
    tone: 'passing',
    line: 'It asked us to slow down, so we’re giving it some space. We’ll check again soon.',
    what: 'The site asked us to check its feed less often for now.',
} satisfies Copy;
const REFUSED = {
    headline: 'This Site Won’t Share This Feed',
    line: 'The site said no when we asked for it. The address may be wrong, so check the site for another feed.',
    what: 'The site said no when we asked for its feed.',
} satisfies Copy;
const STOPPED = {
    headline: 'This Feed Stopped Working',
    line: 'We’ve tried for more than a week. It may have a new address, so let’s look for it.',
};

const LOOKS: Record<ProblemTone, Pick<FeedStatus, 'label' | 'pill' | 'mark'>> = {
    unreachable: { label: 'Can’t Reach', pill: 'Can’t reach', mark: 'unreachable' },
    passing: { label: 'Trying Again Soon', pill: 'Trying again soon', mark: 'passing' },
    failed: { label: 'Didn’t Load', pill: 'Didn’t load', mark: 'failing' },
};
const ADDRESS = { label: 'Address Broken', pill: 'Address broken', mark: 'failing' } as const;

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
            label: 'Quiet Lately',
            pill: 'Quiet lately',
            mark: 'stale',
            headline: '',
            line: '',
            tone: 'passing',
            what: 'The feed works; the site just hasn’t posted anything new for a while. We’ll keep checking.',
            primary: 'add-new-address',
            offersRetry: false,
            offersNewAddress: false,
        };
    }

    const error = sub.lastError;
    // An error feed with no lastError shouldn't happen; it gets the generic "network" copy.
    const copy: Copy = !error ? COPY.network : error.code === 'http_4xx' ? http4xxCopy(error.upstreamStatus) : COPY[error.code];
    const isRetryable = error?.retryable ?? false;

    if (sub.health === 'dead')
        return {
            kind: 'dead',
            label: 'Stopped Working',
            pill: 'Stopped working',
            mark: 'dead',
            ...STOPPED,
            tone: 'failed',
            what: `We have tried to get this feed for more than a week. ${copy.what}`,
            primary: 'add-new-address',
            offersRetry: isRetryable,
            offersNewAddress: true,
        };

    const isAddress = error !== null && isAddressProblem(error);
    const { tone = 'failed' } = copy;
    const isPassing = tone !== 'failed';
    // A problem that may pass by itself is worth another check, even one the server calls permanent (a site it can't find).
    const offersRetry = isPassing || isRetryable;

    return {
        kind: isAddress ? 'address' : 'failing',
        ...(isAddress ? ADDRESS : LOOKS[tone]),
        ...copy,
        tone,
        primary: offersRetry ? 'retry' : 'add-new-address',
        offersRetry,
        offersNewAddress: !isPassing || !isRetryable,
    };
}

// A Settings row's quiet line: when the feed was last checked; a quiet feed (it works) says so before that; a broken one
// says its problem in the pill's words and when it last worked, with the status's mark. The
// API has no last-new-item time, so a row never says "Updated".
export type HealthLine =
    | { kind: 'checked'; checkedAt: string | null }
    | { kind: 'quiet'; pill: string; checkedAt: string | null }
    | { kind: 'problem'; mark: HealthMarkState; pill: string; lastWorkedAt: string | null };

export function healthLine(sub: Subscription): HealthLine {
    const status = feedStatus(sub);

    if (!status)
        return { kind: 'checked', checkedAt: sub.lastFetchedAt };

    if (status.kind === 'stale')
        return { kind: 'quiet', pill: status.pill, checkedAt: sub.lastFetchedAt };

    return { kind: 'problem', mark: status.mark, pill: status.pill, lastWorkedAt: sub.lastSuccessAt };
}

// The sidebar, the All Items line and Settings all use this one meaning of "broken".
export function needsAttention(sub: Subscription): boolean {
    return sub.health === 'error' || sub.health === 'dead';
}

// How many feeds are broken, and whether any needs the reader: red then, amber while they may all fix themselves.
export interface FeedAttention { count: number; needsReader: boolean }

export function attentionOf(subs: readonly Subscription[]): FeedAttention {
    const broken = subs.filter(needsAttention);

    return { count: broken.length, needsReader: broken.some((sub) => feedStatus(sub)?.tone === 'failed') };
}

// The sidebar's category mark, the All Items line and Settings say it the same way.
export function attentionLabel({ count, needsReader }: FeedAttention): string {
    if (needsReader)
        return count === 1 ? '1 feed needs attention' : `${count} feeds need attention`;

    return count === 1 ? '1 feed isn’t updating' : `${count} feeds aren’t updating`;
}

export type RetryWaitReason = 'limit' | 'busy';

// After a 429: the reader's own retry limit or a busy feed host. The box's live Retry line says it.
export function retryWaitMessage(reason: RetryWaitReason): string {
    return reason === 'limit' ? 'Too many retries at once. Try again in a little while.' : 'That site is busy. Try again in a few seconds.';
}
