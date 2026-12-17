// Text a feed repeats in most of its items (a membership plea, a "Personal Perspective:" label) says nothing about any one item.

// A sentence or label counts as repeated when at least this many summaries carry it, and at least this share of them.
const REPEAT_MIN_ITEMS = 3;
const REPEAT_MIN_SHARE = 0.3;

const FINGERPRINT_MAX = 300;

// A short label before a colon at the start of a summary ("Personal Perspective: ").
const LEADING_LABEL = /^[^.:!?]{2,40}: /;

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

/**
 * A comparable form of a piece of text: lowercase, spacing collapsed, cut to 300 characters.
 *
 * @param text - Any text.
 * @returns Its fingerprint.
 * @example
 * fingerprint('  Become a   Member ') // → 'become a member'
 */
export function fingerprint(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, FINGERPRINT_MAX);
}

/**
 * Drops the sentences and leading labels that most of a feed's summaries share. A feed of fewer than three summaries
 * is left alone: two items can't show a pattern.
 *
 * @param summaries - Every summary of one fetch, in order.
 * @returns The summaries in the same order, each without the repeated parts ('' when nothing else was left).
 */
export function withoutRepeatedSentences(summaries: string[]): string[] {
    if (summaries.length < REPEAT_MIN_ITEMS)
        return summaries;

    const isRepeated = (count: number) => count >= REPEAT_MIN_ITEMS && count >= summaries.length * REPEAT_MIN_SHARE;
    const labels = summaries.map((summary) => summary.match(LEADING_LABEL)?.[0] ?? '');
    const labelCounts = countEach(labels.filter(Boolean).map(fingerprint));
    const unlabelled = summaries.map((summary, index) => {
        const label = labels[index]!;

        return label && isRepeated(labelCounts.get(fingerprint(label)) ?? 0) ? summary.slice(label.length) : summary;
    });
    const split = unlabelled.map((summary) => [...sentences.segment(summary)].map((part) => part.segment));
    const sentenceCounts = countEach(split.flatMap((parts) => [...new Set(parts.map(fingerprint))]));

    return split.map((parts) =>
        parts
            .filter((part) => !isRepeated(sentenceCounts.get(fingerprint(part)) ?? 0))
            .join('')
            .trim(),
    );
}

/**
 * How many times each value appears.
 *
 * @param values - The values.
 * @returns Each value's count.
 */
function countEach(values: string[]): Map<string, number> {
    const counts = new Map<string, number>();

    for (const value of values)
        counts.set(value, (counts.get(value) ?? 0) + 1);

    return counts;
}
