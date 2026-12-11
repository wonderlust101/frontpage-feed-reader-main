// FeedSticker: a feed's letter on a tilted paper decal.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { FeedSticker } from '../../../src/components/ui/feed-sticker';

withDom();

describe('FeedSticker', () => {
    test('shows the first letter of the title and hides from assistive tech', () => {
        const { container } = render(<FeedSticker feedId="f1" title="The Verge" size="crumb" />);
        const sticker = container.firstElementChild as HTMLElement;

        expect(sticker.textContent).toBe('T'); // feedInitial's first letter
        expect(sticker.getAttribute('aria-hidden')).toBe('true');
    });

    test('the same feed is tilted the same way every time', () => {
        const tilt = () => (render(<FeedSticker feedId="feed-42" title="x" size="byline" />).container.firstElementChild as HTMLElement).style.rotate;

        expect(tilt()).not.toBe('');
        expect(tilt()).toBe(tilt());
    });

    // A picture's fallback leans its sticker by article, not by feed.
    test('a given tilt replaces the feed\'s own', () => {
        const { container } = render(<FeedSticker feedId="feed-42" title="x" size="byline" tilt={-3} />);

        expect((container.firstElementChild as HTMLElement).style.rotate).toBe('-3deg');
    });
});
