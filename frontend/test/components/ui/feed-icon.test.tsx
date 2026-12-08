// FeedIcon: a feed's icon on its sticker or tile, the letter when it fails, and a box that never changes size.

import { withDom } from '../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { FeedSticker } from '../../../src/components/ui/feed-sticker';
import { FeedTile } from '../../../src/components/ui/feed-tile';

withDom();

const ICON = 'http://localhost:4000/api/images/icons/f1/0123456789abcdef';
const stubbed = new Map<'complete' | 'naturalWidth', PropertyDescriptor | undefined>();

// happy-dom never loads images, so each test says whether the img arrived already loaded: the DOM's own are getters.
function stubImage(complete: boolean, naturalWidth = 0): void {
    for (const [name, value] of [['complete', complete], ['naturalWidth', naturalWidth]] as const) {
        if (!stubbed.has(name))
            stubbed.set(name, Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, name));

        Object.defineProperty(HTMLImageElement.prototype, name, { get: () => value, configurable: true });
    }
}

afterEach(() => {
    for (const [name, descriptor] of stubbed) {
        if (descriptor)
            Object.defineProperty(HTMLImageElement.prototype, name, descriptor);
        else
            Reflect.deleteProperty(HTMLImageElement.prototype, name);
    }

    stubbed.clear();
});

// As a browser does: once the event fires the img is complete, with a width only if it loaded.
function load(img: HTMLImageElement): void {
    stubImage(true, 96);
    fireEvent.load(img);
}

function fail(img: HTMLImageElement): void {
    stubImage(true, 0);
    fireEvent.error(img);
}

function renderSticker(iconUrl: string | null = ICON) {
    const view = render(<FeedSticker feedId="f1" title="The Verge" size="crumb" iconUrl={iconUrl} />);
    const box = view.container.firstElementChild as HTMLElement;

    return { ...view, box, img: () => box.querySelector('img'), letter: () => [...box.children].find((child) => child.textContent === 'T') as HTMLElement };
}

describe('FeedIcon', () => {
    test('shows the letter only after an error', () => {
        stubImage(false);

        const { img, letter } = renderSticker();

        expect(letter().className).toContain('invisible');
        fail(img()!);
        expect(letter().className).not.toContain('invisible');
        expect(img()!.className).toContain('invisible');
    });

    test('fades in after load', () => {
        stubImage(false);

        const { img, letter } = renderSticker();

        expect(img()!.className).toContain('opacity-0');
        expect(img()!.className).toContain('motion-safe:transition-opacity');
        load(img()!);
        expect(img()!.className).not.toContain('opacity-0');
        expect(letter().className).toContain('invisible');
    });

    test('shows an image that was already complete when mounted', () => {
        stubImage(true, 96);

        const { img } = renderSticker();

        expect(img()!.className).not.toContain('opacity-0');
        expect(img()!.className).not.toContain('invisible');
    });

    test('treats a complete image with no width as failed', () => {
        stubImage(true, 0);

        const { img, letter } = renderSticker();

        expect(img()!.className).toContain('invisible');
        expect(letter().className).not.toContain('invisible');
    });

    test('a new src after a failure shows the image again', () => {
        stubImage(false);

        const { img, letter, rerender } = renderSticker();

        fail(img()!);
        stubImage(true, 96);
        rerender(<FeedSticker feedId="f1" title="The Verge" size="crumb" iconUrl={`${ICON.slice(0, -1)}0`} />);
        expect(img()!.className).not.toContain('invisible');
        expect(img()!.className).not.toContain('opacity-0');
        expect(letter().className).toContain('invisible');
    });

    test("the img has an empty alt and isn't draggable", () => {
        stubImage(true, 96);

        const image = renderSticker().img()!;

        expect(image.getAttribute('alt')).toBe('');
        expect(image.getAttribute('draggable')).toBe('false');
        expect(image.getAttribute('src')).toBe(ICON);
    });

    test('only the byline sticker loads its icon lazily', () => {
        stubImage(true, 96);

        const loading = (size: 'crumb' | 'byline' | 'header') => render(<FeedSticker feedId="f1" title="x" size={size} iconUrl={ICON} />).container.querySelector('img')!.getAttribute('loading');

        expect(loading('byline')).toBe('lazy');
        expect(loading('crumb')).toBe('eager');
        expect(loading('header')).toBe('eager');
    });

    test('FeedTile passes loading through to the img', () => {
        stubImage(false);

        const tile = render(<FeedTile initial="T" color="var(--color-sky)" size="md" iconUrl={ICON} loading="lazy" />).container;

        expect(tile.querySelector('img')!.getAttribute('loading')).toBe('lazy');
    });

    test('only a sticker or tile with an icon clips its content', () => {
        stubImage(false);

        const sticker = (iconUrl: string | null) => render(<FeedSticker feedId="f1" title="x" size="crumb" iconUrl={iconUrl} />).container.firstElementChild!;
        const tile = (iconUrl: string | null) => render(<FeedTile initial="T" color="var(--color-sky)" size="sm" iconUrl={iconUrl} />).container.firstElementChild!;

        expect(sticker(null).className).not.toContain('overflow-hidden');
        expect(sticker(ICON).className).toContain('overflow-hidden');
        expect(tile(null).className).not.toContain('overflow-hidden');
        expect(tile(ICON).className).toContain('overflow-hidden');
    });

    test('FeedSticker without iconUrl renders no img', () => {
        const { box, img } = renderSticker(null);

        expect(img()).toBeNull();
        expect(box.textContent).toBe('T');
    });

    test('FeedTile without iconUrl keeps the field background', () => {
        const tile = render(<FeedTile initial="T" color="var(--color-sky)" size="sm" />).container.firstElementChild as HTMLElement;

        expect(tile.style.background).toBe('var(--color-sky)');
        expect(tile.querySelector('img')).toBeNull();
        expect(tile.className).not.toContain('forced-color-adjust');
    });

    test('FeedTile with iconUrl uses the paper background and forced-color-adjust none', () => {
        stubImage(false);

        const tile = render(<FeedTile initial="T" color="var(--color-sky)" size="sm" iconUrl={ICON} />).container.firstElementChild as HTMLElement;

        expect(tile.style.background).toBe('var(--color-paper)');
        expect(tile.className).toContain('fill-edge');
        expect(tile.className).toContain('[forced-color-adjust:none]');
        fail(tile.querySelector('img')!);
        expect(tile.querySelector<HTMLElement>('[style*="--color-sky"]')?.textContent).toBe('T'); // the failed letter sits on the field
    });

    test("the outer box's classes don't change between states", () => {
        stubImage(false);

        const { box, img } = renderSticker();
        const loading = box.className;

        load(img()!);

        const loaded = box.className;

        fail(img()!);
        expect(loaded).toBe(loading);
        expect(box.className).toBe(loading);
    });
});
