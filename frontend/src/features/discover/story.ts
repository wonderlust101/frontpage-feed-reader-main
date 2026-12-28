// A story as a card on Discover tells it: its summary in whole sentences, how long ago it came, and its own site when there
// is nothing to read here.

import type { DiscoverStory } from '@frontpage/shared';
import { isWebUrl, siteHost } from '@/lib/web-url';

const SUMMARY_LETTERS = 170;

// Shorter than this is a label ("Comments", "null"), not a summary.
const MIN_SUMMARY_LETTERS = 12;

// A sentence ends after a word of two letters or more, so "J. Smith" and "U.S. press" stay whole.
const SENTENCES = /.+?[\p{L}\p{M}"”’')]{2}[.!?।]+(?=\s|$)/gu;

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// Null when there is nothing to say: no summary, a label, or the title again. A long first sentence is left for CSS to cut.
export function storySummary({ title, summary }: Pick<DiscoverStory, 'title' | 'summary'>): string | null {
    const text = summary.replace(/\s+/g, ' ').trim();

    if (text.length < MIN_SUMMARY_LETTERS || isTitleAgain(text.toLowerCase(), title.toLowerCase()))
        return null;

    let whole = '';

    for (const sentence of text.match(SENTENCES) ?? []) {
        if ((whole + sentence).length > SUMMARY_LETTERS)
            break;

        whole += sentence;
    }

    return whole.trim() || text;
}

// The whole title and whatever a site adds to it, or its beginning. One that only starts alike says something of its own.
function isTitleAgain(text: string, title: string): boolean {
    return text.startsWith(title) || title.startsWith(text.replace(/[\s.…]+$/, ''));
}

// Drawn by the server, so the words are there from the start. A date is the server's day: the reader's zone isn't known.
export function storyTime(sortAt: string, now: Date): { label: string; isJustIn: boolean } {
    const minutes = Math.max(1, Math.round((now.getTime() - Date.parse(sortAt)) / MINUTE_MS));

    if (minutes < HOUR_MINUTES)
        return { label: `${minutes} min ago`, isJustIn: true };

    if (minutes < DAY_MINUTES)
        return { label: `${Math.round(minutes / HOUR_MINUTES)} hr ago`, isJustIn: false };

    if (minutes < 7 * DAY_MINUTES)
        return { label: `${Math.round(minutes / DAY_MINUTES)} d ago`, isJustIn: false };

    return { label: DAY.format(new Date(sortAt)), isJustIn: false };
}

// Null for a story that opens in Frontpage, as it does without a web address of its own.
export function storySite({ isLinkOnly, url }: Pick<DiscoverStory, 'isLinkOnly' | 'url'>): { href: string; host: string } | null {
    const host = isLinkOnly && isWebUrl(url) ? siteHost(url) : null;

    return host && url ? { href: url, host } : null;
}
