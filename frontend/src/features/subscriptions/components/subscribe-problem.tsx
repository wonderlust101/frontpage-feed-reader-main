// Why a feed couldn't be added, in two lines at most at 320px (measured: 52 characters, with the site's name cut to 12;
// test/…/subscribe-problem.test.tsx holds every message to it). A long site or category name is cut, whole in its tooltip.

import { MAX_SUBSCRIPTIONS } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';

// What follows the site's name, for problems with the site itself.
const SITE_PROBLEMS: Partial<Record<string, string>> = {
    // The server tried the page, the feed it links to and the usual feed addresses (/feed, /rss…).
    // The dialog follows it with "How to find one?" (counted in the budget).
    not_a_feed: 'has no feed.',
    timeout: 'took too long. Try again soon.',
    http_4xx: 'has no page at that address.',
    http_5xx: 'isn’t answering. Try again soon.',
    parse_error: 'sent a feed that can’t be read.',
    too_large: 'sent a feed too big to read.',
};

// An address that already looks like a feed (…/feed, …/rss, …/atom, ….xml, ….rss), ignoring a query or fragment.
const FEED_LIKE_PATH = /(?:\/(?:feed|rss|atom)\/?|\.(?:xml|rss|atom))(?:[?#].*)?$/i;

const MESSAGES: Partial<Record<string, string>> = {
    invalid_url: 'That doesn’t look like a web address.',
    network: 'Can’t reach that site. Check the address.',
    // The dialog follows it with "What works?".
    blocked_url: 'We can’t open this address.',
    subscription_limit_reached: `You follow ${MAX_SUBSCRIPTIONS.toLocaleString('en')} feeds, the most there’s room for.`,
    category_not_found: 'That category was deleted. Pick another.',
};

// `help`: an action that ends the sentence, like the no-feed error's "How to find one?".
export function SubscribeProblem({ failure, address, help }: { failure: RequestFailure; address: string; help?: ReactNode }) {
    const { site, rest } = problem(failure, address);

    // One element, so it wraps as one sentence where the note is a flex row (the field's error, beside its icon); it may
    // shrink below the cut name's width there, so large text never pushes it past the line.
    return (
        <span className="min-w-0">
            {site && (
                <>
                    <CutName name={site} maxCh={12} />{' '}
                </>
            )}
            {rest}
            {help && <> {help}</>}
        </span>
    );
}

// The same, whole, for the announcer: the site's name is never cut there.
export function problemSentence(failure: RequestFailure, address: string): string {
    const { site, rest } = problem(failure, address);

    return site ? `${site} ${rest}` : rest;
}

export function alreadyFollowedSentence(categoryName: string): string {
    return `You already follow this, filed under ${categoryName}.`;
}

// `site`: the site's name, when the problem is the site's own (it then leads the sentence).
function problem(failure: RequestFailure, address: string): { site: string | null; rest: string } {
    const host = hostOf(address);
    // A 403 is a site that turns feed readers away, not a missing page. Its feed link may still work, unless that is what
    // the reader pasted.
    const isBlocked = failure.code === 'http_4xx' && failure.upstreamStatus === 403;
    const blocked = FEED_LIKE_PATH.test(address) ? 'blocks feed readers.' : 'blocks feed readers. Try its feed link.';
    const siteProblem = isBlocked ? blocked : failure.code && SITE_PROBLEMS[failure.code];

    if (host && siteProblem)
        return { site: host, rest: siteProblem };

    // A busy feed site asks for seconds; the reader's own limit, for minutes (as many as the server said).
    if (failure.code === 'rate_limited') {
        const seconds = failure.retryAfterSeconds ?? 60;
        const minutes = Math.ceil(seconds / 60);
        const rest = seconds < 60 ? 'That site is busy. Try again in a few seconds.' : `Too many lookups in a row. Try again in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}.`;

        return { site: null, rest };
    }

    // No answer from Frontpage itself: the shared line, shortened to fit the note.
    if (failure.status === 0 && !failure.offline)
        return { site: null, rest: 'Frontpage isn’t answering. Try again soon.' };

    return { site: null, rest: failureMessage(failure, MESSAGES) };
}

export function AlreadyFollowed({ category }: { category: { name: string; color: string } }) {
    return (
        <>
            You already follow this, filed under{' '}
            {/* One line tall exactly, so the note never grows past the two lines kept for it. */}
            <span className="inline-flex h-[1lh] items-center align-top whitespace-nowrap">
                <FieldDot color={category.color} />
                <CutName name={category.name} maxCh={14} />.
            </span>
        </>
    );
}

function CutName({ name, maxCh }: { name: string; maxCh: number }) {
    return (
        // Never wider than the line either, which a large text size on a phone would make it.
        <span title={name} className="inline-block truncate align-bottom" style={{ maxWidth: `min(${maxCh}ch, 100%)` }}>
            {name}
        </span>
    );
}

// The site as the reader typed it, without "www.", or null when it isn't an address.
export function hostOf(address: string): string | null {
    const trimmed = address.trim();

    try {
        return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`).hostname.replace(/^www\./, '') || null;
    } catch {
        return null;
    }
}
