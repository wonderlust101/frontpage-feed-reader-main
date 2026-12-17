// Compares two corpus renders item by item and picks what a grader reads (render-corpus.ts makes the renders,
// diff-renders.ts runs this). No I/O, so it is tested without the corpus.

import { join } from 'node:path';

/** Where the corpus lives: .feed-corpus/ at the repo root, git-ignored. */
export const CORPUS_DIR = join(import.meta.dir, '../../../.feed-corpus');

// A render's or diff's name: letters, digits, "-", "_" and ".", never a path.
const RENDER_NAME = /^(?!\.+$)[\w.-]+$/;

/** What a render was made with: image links are signed, so renders with different signing settings differ everywhere. */
export interface RenderHeader {
    authUrl: string;
    secretHash: string;
    commit: string;
}

/** One item as the reader shows it. */
export interface RenderedItem {
    feed: string;
    id: string;
    title: string;
    url: string | null;
    summary: string;
    summarySource: 'feed' | 'page' | 'none';
    hasFullContent: boolean;
    html: string;
    text: string;
}

export interface Render {
    header: RenderHeader;
    items: RenderedItem[];
}

/** One changed stretch of a body's text, with whole words of context on each side. */
export interface Hunk {
    before: string;
    after: string;
    context: [string, string];
}

/**
 * One item whose render changed. `lostChars` is the total length of the words the body lost (spaces not counted);
 * `lostMedia` is how many images and embeds it lost, which its text doesn't show.
 */
export interface ItemChange {
    key: string;
    feed: string;
    title: string;
    url: string | null;
    fields: Array<'summary' | 'flag' | 'body'>;
    before: RenderedItem;
    after: RenderedItem;
    lostChars: number;
    lostShare: number;
    lostMedia: number;
    hunks: Hunk[];
}

export interface RenderDiff {
    changes: ItemChange[];
    onlyBefore: string[];
    onlyAfter: string[];
}

export interface BatchOptions {
    /** Changes that are always graded (every text loss, for a method that removes things). */
    mustGrade: (change: ItemChange) => boolean;
    /** The most changes to grade, unless mustGrade alone picks more. */
    sampleMax: number;
    /** The most text one batch holds, so a grader's context never overflows. */
    batchChars: number;
    seed: number;
}

// Images, video and embeds: what a body can lose without losing any text.
const MEDIA_TAG = /<(?:img|iframe|video|audio)\b/g;
// Characters of whole words shown on each side of a hunk.
const HUNK_CONTEXT = 200;
// Past this many differing words a body is shown as one hunk: a word-level LCS of two long bodies costs too much.
const LCS_MAX_WORDS = 3_000;

/**
 * The file a render or diff is saved in.
 *
 * @param folder - "renders" or "diffs".
 * @param name - The name given on the command line.
 * @returns The JSON file's path under the corpus.
 * @throws {Error} When the name could reach outside the folder.
 */
export function renderPath(folder: 'renders' | 'diffs', name: string): string {
    if (!RENDER_NAME.test(name))
        throw new Error(`"${name}" isn't a usable name: use letters, digits, "-", "_" and "."`);

    return join(CORPUS_DIR, folder, `${name}.json`);
}

/**
 * Pairs the two renders' items by feed and id, and lists what changed in each.
 *
 * @param before - The render the method is measured against.
 * @param after - The render with the method.
 * @returns The changed items, and the keys found on one side only.
 * @throws {Error} When the renders were made with different signing settings.
 */
export function diffRenders(before: Render, after: Render): RenderDiff {
    if (before.header.authUrl !== after.header.authUrl || before.header.secretHash !== after.header.secretHash)
        throw new Error('The renders were made with different signing settings (AUTH_URL or AUTH_SECRET): every image link would differ.');

    const keyOf = (item: RenderedItem) => `${item.feed}|${item.id}`;
    const afterByKey = new Map(after.items.map((item) => [keyOf(item), item]));
    const beforeKeys = new Set(before.items.map(keyOf));
    const changes: ItemChange[] = [];

    for (const old of before.items) {
        const now = afterByKey.get(keyOf(old));

        if (!now)
            continue;

        const fields: ItemChange['fields'] = [];

        if (old.summary !== now.summary)
            fields.push('summary');

        if (old.hasFullContent !== now.hasFullContent)
            fields.push('flag');

        if (old.html !== now.html || old.text !== now.text)
            fields.push('body');

        if (fields.length === 0)
            continue;

        const lostChars = lostWordChars(old.text, now.text);
        const total = words(old.text).join('').length;
        const [mediaBefore, mediaAfter] = [old.html, now.html].map((html) => html.match(MEDIA_TAG)?.length ?? 0) as [number, number];
        const bodyHunks = old.text === now.text ? [] : textHunks(old.text, now.text, HUNK_CONTEXT);
        const mediaHunk =
            mediaBefore === mediaAfter
                ? []
                : [{ before: `[${mediaBefore} images or embeds]`, after: `[${mediaAfter} images or embeds]`, context: ['', ''] as [string, string] }];

        changes.push({
            key: keyOf(old),
            feed: old.feed,
            title: old.title,
            url: old.url,
            fields,
            before: old,
            after: now,
            lostChars,
            lostShare: total === 0 ? 0 : lostChars / total,
            lostMedia: Math.max(0, mediaBefore - mediaAfter),
            hunks: [...bodyHunks, ...mediaHunk],
        });
    }

    return {
        changes,
        onlyBefore: [...beforeKeys].filter((key) => !afterByKey.has(key)),
        onlyAfter: [...afterByKey.keys()].filter((key) => !beforeKeys.has(key)),
    };
}

/**
 * The word-level differences between two texts, each with whole words of context on both sides.
 *
 * @param before - The old text.
 * @param after - The new text.
 * @param context - The most characters of context on each side.
 * @returns The hunks, in order.
 */
export function textHunks(before: string, after: string, context: number): Hunk[] {
    const a = words(before);
    const b = words(after);
    let start = 0;

    while (start < a.length && start < b.length && a[start] === b[start])
        start++;

    let endA = a.length;
    let endB = b.length;

    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
        endA--;
        endB--;
    }

    const contextAround = (from: number, to: number): [string, string] => [
        wordsUpTo(a.slice(0, from).reverse(), context).reverse().join(' '),
        wordsUpTo(a.slice(to), context).join(' '),
    ];

    if (endA - start > LCS_MAX_WORDS || endB - start > LCS_MAX_WORDS)
        return [{ before: a.slice(start, endA).join(' '), after: b.slice(start, endB).join(' '), context: contextAround(start, endA) }];

    const hunks: Hunk[] = [];

    for (const [fromA, toA, fromB, toB] of changedRuns(a.slice(start, endA), b.slice(start, endB)))
        hunks.push({
            before: a.slice(start + fromA, start + toA).join(' '),
            after: b.slice(start + fromB, start + toB).join(' '),
            context: contextAround(start + fromA, start + toA),
        });

    return hunks;
}

/**
 * The changes a grader reads: every change `mustGrade` picks, then a seeded sample taken one change per feed in turn
 * (so a feed with many changes can't fill it), packed into batches of at most `batchChars` of text (a single larger change gets a batch of its own).
 *
 * @param changes - All changed items.
 * @param options - What must be graded, how many to sample, the batch size and the seed.
 * @returns The batches, in order.
 */
export function gradingBatches(changes: ItemChange[], options: BatchOptions): ItemChange[][] {
    const random = seededRandom(options.seed);
    const picked = changes.filter(options.mustGrade);
    const byFeed = new Map<string, ItemChange[]>();

    for (const candidate of changes.filter((c) => !options.mustGrade(c)))
        byFeed.set(candidate.feed, [...(byFeed.get(candidate.feed) ?? []), candidate]);

    // Shuffled within each feed, then taken one feed at a time, so a feed with many changes can't fill the sample.
    const queues = [...byFeed.values()].map((group) =>
        group
            .map((c) => ({ c, order: random() }))
            .sort((x, y) => x.order - y.order)
            .map(({ c }) => c),
    );

    while (picked.length < options.sampleMax && queues.some((queue) => queue.length > 0))
        for (const queue of queues) {
            const next = queue.shift();

            if (next && picked.length < options.sampleMax)
                picked.push(next);
        }

    const batches: ItemChange[][] = [];
    let size = 0;

    for (const c of picked) {
        const cost =
            c.before.summary.length +
            c.after.summary.length +
            c.hunks.reduce((sum, h) => sum + h.before.length + h.after.length + h.context.join('').length, 0);

        if (batches.length === 0 || size + cost > options.batchChars) {
            batches.push([]);
            size = 0;
        }

        batches.at(-1)!.push(c);
        size += cost;
    }

    return batches;
}

/**
 * A text's words.
 *
 * @param text - Any text.
 * @returns Its words, split on white space.
 */
function words(text: string): string[] {
    return text.split(/\s+/).filter(Boolean);
}

/**
 * The letters of `before`'s words that `after` no longer has, each word counted as often as it is missing.
 *
 * @param before - The old text.
 * @param after - The new text.
 * @returns The total length of the missing words.
 */
function lostWordChars(before: string, after: string): number {
    const left = new Map<string, number>();

    for (const word of words(after))
        left.set(word, (left.get(word) ?? 0) + 1);

    let lost = 0;

    for (const word of words(before)) {
        const count = left.get(word) ?? 0;

        if (count > 0)
            left.set(word, count - 1);
        else
            lost += word.length;
    }

    return lost;
}

/**
 * Whole words from the start of a list while they fit in `max` characters, spaces included.
 *
 * @param list - The words, nearest first.
 * @param max - The most characters.
 * @returns The words that fit.
 */
function wordsUpTo(list: string[], max: number): string[] {
    const kept: string[] = [];
    let length = -1;

    for (const word of list) {
        if (length + 1 + word.length > max)
            break;

        kept.push(word);
        length += 1 + word.length;
    }

    return kept;
}

/**
 * The runs where two word lists differ, from a longest common subsequence.
 *
 * @param a - The old words.
 * @param b - The new words.
 * @returns Each run as [fromA, toA, fromB, toB].
 */
function changedRuns(a: string[], b: string[]): Array<[number, number, number, number]> {
    // lengths[i][j]: the longest common subsequence of a[i..] and b[j..].
    const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));

    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            lengths[i]![j] = a[i] === b[j] ? lengths[i + 1]![j + 1]! + 1 : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);

    const runs: Array<[number, number, number, number]> = [];
    let i = 0;
    let j = 0;

    while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && a[i] === b[j]) {
            i++;
            j++;
            continue;
        }

        const [fromA, fromB] = [i, j];

        while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && a[i] === b[j]))
            if (j >= b.length || (i < a.length && lengths[i + 1]![j]! >= lengths[i]![j + 1]!))
                i++;
            else
                j++;

        runs.push([fromA, i, fromB, j]);
    }

    return runs;
}

/**
 * A small seeded random number generator (mulberry32), so a sample can be drawn again.
 *
 * @param seed - The seed.
 * @returns A function giving numbers in [0, 1).
 */
function seededRandom(seed: number): () => number {
    let state = seed >>> 0;

    return () => {
        state = (state + 0x6d2b79f5) >>> 0;

        let t = state;

        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
