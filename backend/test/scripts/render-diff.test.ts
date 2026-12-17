import { describe, expect, test } from 'bun:test';
import { type ItemChange, type Render, type RenderedItem, diffRenders, gradingBatches, renderPath, textHunks } from '../../src/scripts/render-diff';

const HEADER = { authUrl: 'http://localhost:3000', secretHash: 'abc', commit: 'base' };

function item(overrides: Partial<RenderedItem> = {}): RenderedItem {
    return {
        feed: 'F',
        id: 'a',
        title: 'T',
        url: null,
        summary: 'Summary.',
        summarySource: 'feed',
        hasFullContent: true,
        html: '<p>Body.</p>',
        text: 'Body.',
        ...overrides,
    };
}

function render(items: RenderedItem[], header = HEADER): Render {
    return { header, items };
}

function change(overrides: Partial<ItemChange> = {}): ItemChange {
    const before = item();

    return {
        feed: 'F',
        title: 'T',
        url: null,
        fields: ['summary'],
        before,
        after: before,
        lostChars: 0,
        lostShare: 0,
        lostMedia: 0,
        hunks: [],
        ...overrides,
        key: `F|${overrides.key ?? 'a'}`,
    };
}

describe('diffRenders', () => {
    test('an identical render has no changes', () => {
        expect(diffRenders(render([item()]), render([item()]))).toEqual({ changes: [], onlyBefore: [], onlyAfter: [] });
    });

    test('names each field that changed', () => {
        const [changed] = diffRenders(render([item()]), render([item({ summary: 'New.', hasFullContent: false })])).changes;

        expect(changed?.fields).toEqual(['summary', 'flag']);
    });

    test('measures the text a body lost, by word length', () => {
        const [changed] = diffRenders(render([item({ text: 'one two three four' })]), render([item({ text: 'one two' })])).changes;

        expect(changed?.fields).toEqual(['body']);
        expect(changed?.lostChars).toBe(9);
        expect(changed?.lostShare).toBe(9 / 15);
    });

    test('counts the images a body lost, and shows them to the grader', () => {
        const before = item({ html: '<p>Body.</p><img src="/a"><img src="/b">' });
        const [changed] = diffRenders(render([before]), render([item({ html: '<p>Body.</p>' })])).changes;

        expect(changed?.lostMedia).toBe(2);
        expect(changed?.hunks).toContainEqual({ before: '[2 images or embeds]', after: '[0 images or embeds]', context: ['', ''] });
    });

    test('reports items missing from either side', () => {
        expect(diffRenders(render([item({ id: 'a' })]), render([item({ id: 'b' })]))).toMatchObject({ changes: [], onlyBefore: ['F|a'], onlyAfter: ['F|b'] });
    });

    test('refuses renders made with different signing settings', () => {
        expect(() => diffRenders(render([item()]), render([item()], { ...HEADER, secretHash: 'other' }))).toThrow('signing');
    });
});

describe('textHunks', () => {
    test('cuts a changed body into word hunks with context', () => {
        const before = 'alpha beta gamma delta epsilon zeta';
        const hunks = textHunks(before, 'alpha beta delta epsilon zeta', 11);

        // Whole words only: 'delta epsilon' would be 13 characters.
        expect(hunks).toEqual([{ before: 'gamma', after: '', context: ['alpha beta', 'delta'] }]);
    });
});

describe('gradingBatches', () => {
    test('always includes what mustGrade picks, samples the rest, and keeps batches under the size limit', () => {
        const changes = [...Array.from({ length: 50 }, (_, i) => change({ key: `s${i}` })), change({ key: 'loss', lostChars: 5 })];
        const batches = gradingBatches(changes, { mustGrade: (c) => c.lostChars > 0, sampleMax: 12, batchChars: 100, seed: 1 });
        const keys = batches.flat().map((c) => c.key);

        expect(keys).toContain('F|loss');
        expect(keys).toHaveLength(12);
        expect(new Set(keys).size).toBe(12);
        expect(batches.length).toBeGreaterThan(1);
    });
});

describe('renderPath', () => {
    test('puts a plain name under its folder in the corpus', () => {
        expect(renderPath('renders', 'base-a')).toEndWith('/.feed-corpus/renders/base-a.json');
    });

    test.each(['../../tmp/x', 'a/b', '', '..'])('refuses %p', (name) => {
        expect(() => renderPath('renders', name)).toThrow('name');
    });
});
