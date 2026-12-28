// The lead story: the same boxes with or without a photo or a summary, its links, and Follow apart from them.

import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { LeadStory } from '../../../../src/features/discover/components/lead-story';
import { withDom } from '../../../helpers/dom';
import { feed, NOW, story } from '../../../helpers/discover';
import type { DiscoverFeed } from '@frontpage/shared';

withDom();

function renderLead(lead: DiscoverFeed, more: { hasPhotos?: boolean; showsNewest?: boolean } = {}) {
    render(
        <ul>
            <LeadStory feed={lead} color="red" now={NOW} hasPhotos showsNewest {...more} follow={<button type="button">Follow</button>} />
        </ul>,
    );

    return [...document.querySelectorAll<HTMLElement>('.discover-lead')].at(-1)!;
}

const boxes = (card: HTMLElement) => ['.discover-photo', '.discover-feed', '.discover-story', '.discover-time', '.discover-follow'].map((box) => card.querySelectorAll(box).length);

describe('LeadStory', () => {
    test('names its feed in a heading, and its photo, title and summary open the reading page', () => {
        const card = renderLead(feed('The Verge'));
        const link = screen.getByRole('link', { name: /Story the-verge/ });

        expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('The Verge');
        expect(link.getAttribute('href')).toBe('/discover/the-verge/the-verge-short');
        expect(link.textContent).toContain('What story the-verge is about.');

        // The photo is the same link again, for the pointer alone.
        const photo = card.querySelector('.discover-photo')!;

        expect(photo.getAttribute('href')).toBe('/discover/the-verge/the-verge-short');
        expect([photo.getAttribute('tabindex'), photo.getAttribute('aria-hidden')]).toEqual(['-1', 'true']);
    });

    test('without a photo or a summary the same boxes are drawn, the app\'s pattern in the photo\'s', () => {
        const full = boxes(renderLead(feed('NASA')));
        const bare = renderLead(feed('Bare', { featured: story('b', { imageUrl: null, summary: '' }) }));

        expect(full).toEqual([1, 1, 1, 1, 1]);
        expect(boxes(bare)).toEqual(full);
        expect(bare.querySelectorAll('.discover-photo [data-pattern="field"]').length).toBe(1);
        expect(bare.querySelectorAll('.discover-summary').length).toBe(0);
    });

    test('a news category\'s lead has no photo\'s place', () => {
        expect(boxes(renderLead(feed('NPR'), { hasPhotos: false }))).toEqual([0, 1, 1, 1, 1]);
    });

    test('Follow stands apart from every link', () => {
        renderLead(feed('NASA'));

        expect(screen.getByRole('button', { name: 'Follow' }).closest('a')).toBeNull();
    });

    test('lists the feed\'s two other newest, never the story it shows', () => {
        const shown = story('b');

        renderLead(feed('NASA', { featured: shown, newest: [story('a'), shown, story('c')] }));

        const others = within(document.querySelector<HTMLElement>('.discover-newest')!);

        expect(others.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/discover/nasa/a-short', '/discover/nasa/c-short']);
    });

    test('a small category\'s lead leaves them out', () => {
        renderLead(feed('NASA', { newest: [story('a'), story('c')] }), { showsNewest: false });

        expect(document.querySelector('.discover-newest')).toBeNull();
    });

    test('a story with nothing to read opens its site in a new tab, and says so', () => {
        const card = renderLead(feed('Sportsnet', { featured: story('s', { isLinkOnly: true, url: 'https://www.sportsnet.ca/x' }) }));

        for (const link of card.querySelectorAll('.discover-photo, .discover-story')) {
            expect(link.getAttribute('href')).toBe('https://www.sportsnet.ca/x');
            expect(link.getAttribute('target')).toBe('_blank');
            expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        }

        expect(card.querySelector('.discover-story')!.textContent).toContain('(opens sportsnet.ca in a new tab)');
    });
});
