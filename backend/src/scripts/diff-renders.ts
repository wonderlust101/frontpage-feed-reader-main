// Compares two corpus renders (render-corpus.ts) and writes what changed, with the batches a grader reads.
// Usage: bun run corpus:diff <before> <after> <name> [--must-grade lost|flag|none]
//        → .feed-corpus/diffs/<name>.json, and a table of changes by feed

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CORPUS_DIR, type ItemChange, type Render, diffRenders, gradingBatches, renderPath } from './render-diff';

// Sample size and batch size for grading: 200 sampled changes, and batches that fit a grader's context.
const SAMPLE_MAX = 200;
const BATCH_CHARS = 60_000;
// Fixed, so the same diff always gives the same sample.
const SEED = 1;

const MUST_GRADE: Record<string, (change: ItemChange) => boolean> = {
    lost: (change) => change.lostChars > 0 || change.lostMedia > 0,
    flag: (change) => change.fields.includes('flag'),
    none: () => false,
};

if (import.meta.main)
    await diff(process.argv.slice(2));

/**
 * Diffs two renders, writes the diff and its grading batches, and prints a table by feed.
 *
 * @param args - The before and after render names, the diff's name, and optionally `--must-grade <kind>`.
 */
async function diff(args: string[]): Promise<void> {
    const [beforeName, afterName, name] = args;
    const kind = args.includes('--must-grade') ? args[args.indexOf('--must-grade') + 1] : 'none';
    const mustGrade = MUST_GRADE[kind ?? ''];

    if (!beforeName || !afterName || !name || !mustGrade)
        throw new Error('Usage: bun run corpus:diff <before> <after> <name> [--must-grade lost|flag|none]');

    const read = async (render: string) => JSON.parse(await readFile(renderPath('renders', render), 'utf8')) as Render;
    const result = diffRenders(await read(beforeName), await read(afterName));
    const batches = gradingBatches(result.changes, { mustGrade, sampleMax: SAMPLE_MAX, batchChars: BATCH_CHARS, seed: SEED });

    await mkdir(join(CORPUS_DIR, 'diffs'), { recursive: true });
    await writeFile(renderPath('diffs', name), JSON.stringify({ diff: result, batches }));

    const rows = new Map<string, { summary: number; flag: number; body: number; maxLost: number }>();

    for (const change of result.changes) {
        const row = rows.get(change.feed) ?? { summary: 0, flag: 0, body: 0, maxLost: 0 };

        for (const field of change.fields)
            row[field]++;

        row.maxLost = Math.max(row.maxLost, change.lostShare);
        rows.set(change.feed, row);
    }

    console.table([...rows].sort(([a], [b]) => a.localeCompare(b)).map(([feed, row]) => ({ feed, ...row, maxLost: row.maxLost.toFixed(2) })));
    console.log(`${result.changes.length} changed items; ${batches.flat().length} to grade in ${batches.length} batches → diffs/${name}.json`);

    if (result.onlyBefore.length > 0 || result.onlyAfter.length > 0) {
        console.error(`Items on one side only: ${result.onlyBefore.length} before, ${result.onlyAfter.length} after.`);
        process.exit(1);
    }
}
