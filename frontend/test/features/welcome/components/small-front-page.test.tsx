// The small front page: one large story and two small ones, each with its feed's name, that never open; and the one line
// above the button on smaller screens.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { LatestStory, SmallFrontPage } from '../../../../src/features/welcome/components/small-front-page';
import { NO_PICKS, toggleMood, type Picks } from '../../../../src/features/welcome/picks';
import { smallDiscover, story } from '../../../helpers/small-discover';

withDom();

const TEACH_ME = toggleMood(NO_PICKS, 'teach-me');
const LEAD = story('lead', 12, 'https://api.test/lead.webp');
const SECOND = story('second', 10);
const TODAY = smallDiscover({ changes: { 'Science 1': { newest: [LEAD] }, 'Culture 2': { newest: [SECOND] } } });

// happy-dom loads no images and calls each one done, which a failed one is.
const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete')!;

beforeEach(() => void Object.defineProperty(HTMLImageElement.prototype, 'complete', { get: () => false, configurable: true }));

afterEach(() => void Object.defineProperty(HTMLImageElement.prototype, 'complete', complete));

function open(picks: Picks) {
    return <SmallFrontPage readerName="Sam" discover={TODAY} picks={picks} isUntouched />;
}

describe('SmallFrontPage', () => {
    test('before the first pick it says what will show up', () => {
        render(open(NO_PICKS));

        expect(screen.getByText('Sam’s Front Page')).toBeTruthy();
        expect(screen.getByText('Pick something and your first story will show up here.')).toBeTruthy();
        expect(screen.queryByText(/^From/)).toBeNull();
    });

    test('shows its stories with their feeds, and nothing in it opens', () => {
        render(open(TEACH_ME));

        expect(screen.getByText('Story lead')).toBeTruthy();
        expect(screen.getByText('Science 1')).toBeTruthy();
        expect(screen.getByRole('listitem').textContent).toBe('Story secondCulture 2');
        expect(screen.getByText('From 6 feeds')).toBeTruthy();
        expect(screen.queryAllByRole('link')).toEqual([]);
        expect(screen.queryAllByRole('button')).toEqual([]);
        expect(screen.queryByText(/first story/)).toBeNull();
    });

    test('one feed is one feed', () => {
        render(open({ ...TEACH_ME, off: ['culture'], out: ['science-2', 'science-3'] }));

        expect(screen.getByText('From 1 feed')).toBeTruthy();
    });

    test('a large story without a photo, or with one that fails, is its title alone', () => {
        const { container, rerender } = render(open({ ...TEACH_ME, off: ['science'] }));

        expect(container.querySelector('img')).toBeNull();

        rerender(open(TEACH_ME));

        const photo = container.querySelector('img')!;

        expect(photo.alt).toBe('');
        fireEvent.error(photo);
        expect(container.querySelector('img')).toBeNull();
        expect(screen.getByText('Story lead')).toBeTruthy();
    });
});

describe('LatestStory', () => {
    test('an empty spot until there is a story', () => {
        const { rerender } = render(<LatestStory story={null} />);

        expect(screen.getByText('Your first story lands here.')).toBeTruthy();

        rerender(<LatestStory story={SECOND} />);

        expect(screen.queryByText('Your first story lands here.')).toBeNull();
        expect(screen.getByText('Story second')).toBeTruthy();
        expect(screen.getByText('On your front page')).toBeTruthy();
    });
});
