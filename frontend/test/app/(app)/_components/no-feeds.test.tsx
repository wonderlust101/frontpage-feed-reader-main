// The empty front page: back to the welcome's moods, each mood a way into Discover at its first category, and Add Feed.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { AddFeedContext, type AddFeedOptions } from '../../../../src/app/(app)/_components/add-feed';
import { NoFeeds } from '../../../../src/app/(app)/_components/no-feeds';
import { withImagesOnTheirWay } from '../../../helpers/images';

withDom();
withImagesOnTheirWay();

test('says what to do, and leads back to the welcome', () => {
    render(<NoFeeds />);

    expect(screen.getByRole('heading', { level: 2, name: 'Nothing to Read Yet' })).toBeTruthy();
    expect(screen.getByText('Pick a few moods, and we’ll fill it for you.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pick My Moods' }).getAttribute('href')).toBe('/welcome');
});

test('each mood names its categories and opens Discover at the first', () => {
    render(<NoFeeds />);

    expect(screen.getByRole('list').previousElementSibling === screen.getByRole('heading', { level: 3, name: 'Or Look Around on Discover' })).toBe(true);

    const moods = screen.getAllByRole('listitem').map((item) => item.querySelector('a')!);

    expect(moods.map((link) => link.getAttribute('href'))).toEqual(
        ['food-cooking', 'science', 'design', 'gaming', 'world-news', 'programming'].map((category) => `/discover#${category}`),
    );
    expect(moods[0]!.textContent).toBe('Feed MeFood & Cooking, Health & Wellness');
});

test('the photos are decoration, one for each category, and load only where they show', () => {
    const { container } = render(<NoFeeds />);
    const photos = [...container.querySelectorAll('img')];

    expect(photos).toHaveLength(16);
    expect(photos.every((photo) => photo.alt === '' && photo.loading === 'lazy' && photo.closest('[aria-hidden]'))).toBe(true);
});

test('Add Feed opens its window', () => {
    const opened: (AddFeedOptions | undefined)[] = [];

    render(<AddFeedContext value={(options) => opened.push(options)}><NoFeeds /></AddFeedContext>);
    fireEvent.click(screen.getByRole('button', { name: 'Add Feed' }));

    expect(opened).toHaveLength(1);
});
