// The live line's words for each sample view.

import { describe, expect, test } from 'bun:test';
import { SAMPLE_VIEWS, viewSummary } from '../../../../src/app/(marketing)/_data/sample-front-page';

describe('viewSummary', () => {
    test('names the view, its unread count and its sources, each once', () => {
        expect(SAMPLE_VIEWS.map(viewSummary)).toEqual([
            'All items: 2 unread, from Slow Kitchen and Half Time.',
            'Football: 2 unread, from Half Time and Terrace Talk.',
            'News: 2 unread, from Night Desk.',
        ]);
    });
});
