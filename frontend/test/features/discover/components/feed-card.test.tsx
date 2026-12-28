// The smaller feeds: a card with its photo, or one line where a category has little room.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { FeedCard, FeedLine } from '../../../../src/features/discover/components/feed-card';
import { withDom } from '../../../helpers/dom';
import { feed, NOW, story } from '../../../helpers/discover';

withDom();

const FOLLOW = <button type="button">Follow</button>;

describe('FeedCard', () => {
    test('has its feed, its story and Follow, which no link holds', () => {
        render(<ul><FeedCard feed={feed('NASA')} color="red" now={NOW} hasPhotos follow={FOLLOW} /></ul>);

        expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('NASA');
        expect(screen.getByRole('link', { name: 'Story nasa' }).getAttribute('href')).toBe('/discover/nasa/nasa-short');
        expect(screen.getByText('5 hr ago').tagName).toBe('TIME');
        expect(screen.getByRole('button', { name: 'Follow' }).closest('a')).toBeNull();
        expect(document.querySelector('.discover-photo')).not.toBeNull();
    });

    test('uses a missing photo\'s room for words', () => {
        render(<ul><FeedCard feed={feed('ESPN', { featured: story('e', { imageUrl: null }) })} color="red" now={NOW} hasPhotos /></ul>);

        expect(document.querySelector('.discover-photo')).toBeNull();
    });

    test('has no photo in a news category', () => {
        render(<ul><FeedCard feed={feed('CNBC')} color="red" now={NOW} hasPhotos={false} /></ul>);

        expect(document.querySelector('.discover-photo')).toBeNull();
    });

    test('a feed without a story in the last 30 days says what it writes about', () => {
        render(<ul><FeedCard feed={feed('A List Apart', { featured: null, newest: [] })} color="red" now={NOW} hasPhotos follow={FOLLOW} /></ul>);

        expect(screen.getByText('About A List Apart.')).toBeTruthy();
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.getByRole('button', { name: 'Follow' })).toBeTruthy();
    });

    test('says Just In for a story of the last hour', () => {
        render(<ul><FeedCard feed={feed('NASA', { featured: story('n', { sortAt: '2026-12-27T11:48:00.000Z' }) })} color="red" now={NOW} hasPhotos /></ul>);

        expect(screen.getByText('Just In')).toBeTruthy();
        expect(screen.getByText('12 min ago')).toBeTruthy();
    });
});

describe('FeedLine', () => {
    test('has its feed, its story and Follow, which no link holds', () => {
        render(<ul><FeedLine feed={feed('Grist')} follow={FOLLOW} /></ul>);

        expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('Grist');
        expect(screen.getByRole('link', { name: 'Story grist' }).getAttribute('href')).toBe('/discover/grist/grist-short');
        expect(screen.getByRole('button', { name: 'Follow' }).closest('a')).toBeNull();
    });

    // A `flex-1` here once beat the stylesheet, so Follow never went under the words and their titles broke letter by letter.
    test('leaves the width of its words to discover.css, where a utility would win', () => {
        render(<ul><FeedLine feed={feed('Grist')} follow={FOLLOW} /></ul>);

        expect(screen.getByRole('heading', { level: 4 }).closest('.discover-line > div')?.className).toBe('discover-line-words');
    });
});
