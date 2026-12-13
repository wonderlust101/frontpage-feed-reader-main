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

    // Wherever an article is shown, its sticker leans by the article: the same in the list, the card and the reader.
    test('a seed replaces the feed as what the lean is drawn from, over six tilts', () => {
        const tilt = (seed: string) => (render(<FeedSticker feedId="feed-42" title="x" size="byline" seed={seed} />).container.firstElementChild as HTMLElement).style.rotate;
        const tilts = new Set(Array.from({ length: 200 }, (_, index) => tilt(`item-${index}`)));

        expect(tilt('item-7')).toBe(tilt('item-7'));
        expect([...tilts].sort()).toEqual(['-3deg', '-5deg', '-7deg', '3deg', '5deg', '7deg']);
    });
});
