// A mood's categories: who leads, which ones show no photos, and what shape each takes.

import { MOODS, type MoodId } from '@frontpage/shared/catalogue';
import { render as renderInto, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { MoodSection } from '../../../../src/features/discover/components/mood-section';
import { DiscoverStoreProvider } from '../../../../src/features/discover/discover-store';
import { withDom } from '../../../helpers/dom';
import { category, feed, NOW } from '../../../helpers/discover';
import { renderPage } from '../../../helpers/server-page';

withDom();

// In the store that remembers what is unfolded.
function render(section: ReactNode) {
    return renderInto(<DiscoverStoreProvider>{section}</DiscoverStoreProvider>);
}

const moodOf = (id: MoodId) => MOODS.find((mood) => mood.id === id)!;
const QUIET = { featured: null, newest: [] };

function panel(name: string) {
    return screen.getByRole('region', { name });
}

const feedsOf = (region: HTMLElement) => within(region).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);

describe('MoodSection', () => {
    test('is a heading, its opening line and its categories in order', () => {
        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', [feed('NASA')], 'Science'), category('culture', 'teach-me', [feed('Aeon')], 'Culture')]} />);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Teach Me Something');
        expect(screen.getByText('End the day a little smarter.')).toBeTruthy();
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Science', 'Culture']);
    });

    test('the first feed that has a story leads, and the others keep their order', () => {
        const feeds = [feed('Quiet One', QUIET), feed('NASA'), feed('Quanta'), feed('Phys.org')];

        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', feeds, 'Science')]} />);

        expect(feedsOf(panel('Science'))).toEqual(['NASA', 'Quiet One', 'Quanta', 'Phys.org']);
        expect(document.querySelector('.discover-lead h4')?.textContent).toBe('NASA');
    });

    test('three feeds come first, the rest behind the button', () => {
        const feeds = ['One', 'Two', 'Three', 'Four', 'Five'].map((title) => feed(title));

        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', feeds, 'Science')]} />);

        const button = screen.getByRole('button', { name: 'All 5 Feeds in Science' });
        const rest = document.getElementById(button.getAttribute('aria-controls')!)!;

        expect(feedsOf(rest)).toEqual(['Four', 'Five']);
        expect(rest.getAttribute('aria-label')).toBe('More Science feeds');
    });

    test('World News, Business and Finance show no photos, other categories do', () => {
        const news = ['world-news', 'business', 'finance'].map((id) => category(id, 'catch-me-up', [feed(`${id} a`), feed(`${id} b`)]));

        const { unmount } = render(<MoodSection mood={moodOf('catch-me-up')} now={NOW} categories={news} />);

        expect(document.querySelectorAll('.discover-photo').length).toBe(0);
        unmount();

        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', [feed('NASA'), feed('Quanta')])]} />);

        expect(document.querySelectorAll('.discover-photo').length).toBe(2);
    });

    test('a mood opens with a cover; one other category is wide, two stand side by side in lines', () => {
        const shapes = () => screen.getAllByRole('region').map((region) => region.dataset.shape);
        const two = ['science', 'culture'].map((id) => category(id, 'teach-me', [feed(`${id} a`), feed(`${id} b`)]));
        const three = ['design', 'travel', 'environment'].map((id) => category(id, 'pretty-things', [feed(`${id} a`), feed(`${id} b`)]));

        const { unmount } = render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={two} />);

        expect(shapes()).toEqual(['cover', 'wide']);
        unmount();

        render(<MoodSection mood={moodOf('pretty-things')} now={NOW} categories={three} />);

        expect(shapes()).toEqual(['cover', 'half', 'half']);
        expect(document.querySelectorAll('.discover-card').length).toBe(1);
        expect(document.querySelectorAll('.discover-line').length).toBe(2);
    });

    test('only the first lead\'s photo is fetched at once: on a phone the cards beside it are off the screen', async () => {
        const feeds = ['One', 'Two', 'Three', 'Four'].map((title) => feed(title));
        const categories = [category('science', 'teach-me', feeds), category('culture', 'teach-me', [feed('Aeon')])];

        // As the server sends it: happy-dom loads no picture, and the browser's copy would show the pattern instead.
        const html = await renderPage(<DiscoverStoreProvider><MoodSection mood={moodOf('teach-me')} now={NOW} categories={categories} isFirst /></DiscoverStoreProvider>);

        expect([...html.querySelectorAll('.discover-photo img')].map((image) => image.getAttribute('loading'))).toEqual(['eager', 'lazy', 'lazy', 'lazy', 'lazy']);
    });

    test('every feed gets the note it is given: in the time\'s place, or behind the name in a line', () => {
        const mood = moodOf('pretty-things');
        const categories = ['design', 'travel', 'environment'].map((id) => category(id, 'pretty-things', [feed(`${id} a`), feed(`${id} b`)]));

        render(<MoodSection mood={mood} now={NOW} categories={categories} filed={({ title }) => <span data-note>{title}</span>} />);

        const placeOf = (title: string) => [...document.querySelectorAll('[data-note]')].find((note) => note.textContent === title)?.parentElement?.className;

        expect(document.querySelectorAll('[data-note]').length).toBe(6);
        expect([placeOf('design a'), placeOf('design b'), placeOf('travel b')]).toEqual(['discover-time', 'discover-time', 'discover-line-name']);
        // The heading stays the feed's name alone.
        expect(screen.getByRole('heading', { level: 4, name: 'travel b' }).textContent).toBe('travel b');
    });

    test('every feed can be found by its slug, the folded ones too', () => {
        const feeds = [1, 2, 3, 4, 5].map((n) => feed(`Feed ${n}`));

        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', feeds)]} />);

        expect([...document.querySelectorAll<HTMLElement>('[data-feed]')].map((card) => card.dataset.feed)).toEqual(feeds.map(({ slug }) => slug));
    });

    test('every feed gets the Follow it is given', () => {
        const feeds = ['One', 'Two', 'Three', 'Four'].map((title) => feed(title));

        render(<MoodSection mood={moodOf('teach-me')} now={NOW} categories={[category('science', 'teach-me', feeds)]} follow={({ title }) => <button type="button">Follow {title}</button>} />);

        expect(screen.getAllByRole('button', { name: /^Follow / }).map((button) => button.textContent)).toEqual(['Follow One', 'Follow Two', 'Follow Three', 'Follow Four']);
    });
});
