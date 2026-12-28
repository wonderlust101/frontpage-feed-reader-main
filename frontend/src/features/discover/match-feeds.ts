// What a reader types in Add Feed: an address or a topic, and the catalogue feeds a topic finds. 97 feeds are looked through
// in the browser on every letter, with no request.

import type { GuestFeedSummary } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';

const MIN_LETTERS = 2;

const SCHEME = /^(?:https?:|[a-z][a-z\d+.-]*:\/\/)/i;

// This device or an IP address, which the server refuses with its own words.
const LOCAL = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:.]+\])(?:[:/]|$)/i;

// "nytimes.com", but not ".net" or "3.0".
const DOT_THEN_LETTER = /[^\s.]\.\p{L}/u;

const CATEGORY_NAMES = new Map(CATALOGUE.map((category) => [category.id, category.name]));

const RANKS = new Map(CATALOGUE.flatMap((category) => category.feeds.map((feed) => [feed.title, feed.rank])));

// Checked on every letter, so "nytimes.c" is one already. No list of endings: "node.js" alone counts, "node.js tips" doesn't.
export function looksLikeAddress(text: string): boolean {
    const typed = text.trim();

    // After a host's slash a space is part of the address ("example.com/my feed"), so only the host must be without one.
    const host = typed.includes('/') ? typed.slice(0, typed.indexOf('/')) : typed;

    return SCHEME.test(typed) || LOCAL.test(typed) || (!/\s/.test(host) && DOT_THEN_LETTER.test(/\s/.test(typed) ? host : typed));
}

export function isTopic(text: string): boolean {
    return !looksLikeAddress(text) && plainWords(text).length >= MIN_LETTERS;
}

// The best first: by where the text is found, then by the feed's rank in its category, then by name.
export function matchFeeds(feeds: GuestFeedSummary[], text: string, limit: number): GuestFeedSummary[] {
    const words = plainWords(text);

    if (words.length < MIN_LETTERS)
        return [];

    return feeds
        .flatMap((feed) => {
            const place = feed.isFailing ? null : placeFound(feed, words);

            return place === null ? [] : [{ feed, place }];
        })
        .sort((a, b) => a.place - b.place || rankOf(a.feed) - rankOf(b.feed) || a.feed.title.localeCompare(b.feed.title))
        .slice(0, limit)
        .map(({ feed }) => feed);
}

// 0 the name's start, 1 elsewhere in the name, 2 its category, 3 its description.
function placeFound(feed: GuestFeedSummary, words: string): number | null {
    const name = plainWords(feed.title);

    if (name.startsWith(words))
        return 0;

    if (name.includes(words))
        return 1;

    if (startsAWord(CATEGORY_NAMES.get(feed.categoryId) ?? '', words))
        return 2;

    return startsAWord(feed.description, words) ? 3 : null;
}

// Only from a word's start, or "art" would find everything smart.
function startsAWord(text: string, words: string): boolean {
    return ` ${plainWords(text)}`.includes(` ${words}`);
}

function rankOf(feed: GuestFeedSummary): number {
    return RANKS.get(feed.title) ?? Number.MAX_SAFE_INTEGER;
}

// Letters and digits in lower case, one space between words: "Bon Appétit" and "bon appetit" are the same.
function plainWords(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\p{M}'’]/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}
