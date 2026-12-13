// ItemPicture: an article's picture in its own box, a flat tint while it loads, and the quiet pattern only with no picture or after an error.
// Given sizes, a proxied thumbnail also offers its 320px copy.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import type { ComponentProps } from 'react';
import { FeedSticker } from '../../../../src/components/ui/feed-sticker';
import { ItemPicture } from '../../../../src/features/items/components/item-picture';

withDom();

type ImageField = 'complete' | 'naturalWidth' | 'naturalHeight';

const SRC = 'http://localhost:4000/api/images/thumbs/a1/0123456789abcdef';
const STICKER = { feedId: 'f1', title: 'CSS-Tricks', iconUrl: null };
const stubbed = new Map<ImageField, PropertyDescriptor | undefined>();

// happy-dom never loads images (and calls every img complete), so each test says what its img has done: the DOM's own are getters.
function stubImage(values: Record<ImageField, number | boolean>): void {
    for (const [name, value] of Object.entries(values) as [ImageField, number | boolean][]) {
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

function renderPicture(props: Partial<ComponentProps<typeof ItemPicture>> = {}) {
    const view = render(<ItemPicture src={SRC} seed="a1" color="var(--color-field-sky)" sticker={STICKER} ratio="3/2" {...props} />);
    const box = view.container.firstElementChild as HTMLElement;

    return { ...view, box, img: () => box.querySelector('img'), pattern: () => box.querySelector('svg') };
}

function stillLoading() {
    stubImage({ complete: false, naturalWidth: 0, naturalHeight: 0 });

    return renderPicture();
}

describe('ItemPicture', () => {
    test('no picture address: the pattern at once, with the feed\'s sticker leaning by article', () => {
        const { box, img, pattern } = renderPicture({ src: null });

        expect(box.dataset.state).toBe('none');
        expect(img()).toBeNull();
        expect(pattern()?.getAttribute('aria-hidden')).toBe('true');
        expect(pattern()?.dataset.pattern).toBe('field');
        expect(pattern()?.querySelectorAll('circle, rect')).toHaveLength(7);

        const sticker = box.querySelector<HTMLElement>('span[aria-hidden="true"]');

        expect(sticker?.textContent).toBe('C');
        // Leaned by the article, as its byline's sticker is.
        expect(sticker?.style.rotate).toBe(render(<FeedSticker feedId="other-feed" title="x" size="byline" seed="a1" />).container.querySelector<HTMLElement>('span')?.style.rotate);
    });

    test('while the picture loads: a flat tint under it and no pattern', () => {
        const { box, img, pattern } = stillLoading();

        expect(box.dataset.state).toBe('loading');
        expect(img()?.getAttribute('src')).toBe(SRC);
        expect(pattern()).toBeNull();
        expect(box.textContent).toBe('');
    });

    test('a picture that fails shows the pattern only then, in the same box', () => {
        const { box, img, pattern } = stillLoading();

        stubImage({ complete: true, naturalWidth: 0, naturalHeight: 0 });
        fireEvent.error(img()!);

        expect(box.isConnected).toBe(true);
        expect(box.dataset.state).toBe('failed');
        expect(pattern()?.dataset.pattern).toBe('field');
        expect(img()).toBeNull();
    });

    test('a picture taller than wide is marked tall once it loads', () => {
        const { box, img } = stillLoading();

        stubImage({ complete: true, naturalWidth: 600, naturalHeight: 900 });
        fireEvent.load(img()!);

        expect(box.dataset.state).toBe('loaded');
        expect(box.dataset.tall).toBe('true');
    });

    test('a wide picture is not marked tall', () => {
        const { box, img } = stillLoading();

        stubImage({ complete: true, naturalWidth: 900, naturalHeight: 600 });
        fireEvent.load(img()!);

        expect(box.dataset.state).toBe('loaded');
        expect(box.dataset.tall).toBeUndefined();
    });

    // A server-rendered picture can load before hydration, when no load event reaches React.
    test('a picture already loaded when it mounts shows as loaded', () => {
        stubImage({ complete: true, naturalWidth: 600, naturalHeight: 400 });

        const { box } = renderPicture();

        expect(box.dataset.state).toBe('loaded');
    });

    // A server-rendered picture whose request failed before hydration: React heard no error event (H35).
    test('a picture that failed before it mounts shows the pattern', () => {
        stubImage({ complete: true, naturalWidth: 0, naturalHeight: 0 });

        const { box, img, pattern } = renderPicture();

        expect(box.dataset.state).toBe('failed');
        expect(img()).toBeNull();
        expect(pattern()?.dataset.pattern).toBe('field');
    });

    test('a new address starts loading again', () => {
        stubImage({ complete: false, naturalWidth: 0, naturalHeight: 0 });

        const { box, img, rerender } = renderPicture();

        fireEvent.error(img()!);
        expect(box.dataset.state).toBe('failed');

        rerender(<ItemPicture src={`${SRC}2`} seed="a1" color="var(--color-field-sky)" sticker={STICKER} ratio="3/2" />);

        expect(box.dataset.state).toBe('loading');
        expect(img()?.getAttribute('src')).toBe(`${SRC}2`);
    });

    test('the picture is decorative, decoded off the main thread and loaded lazily', () => {
        const { img } = stillLoading();

        expect(img()?.getAttribute('alt')).toBe('');
        expect(img()?.getAttribute('decoding')).toBe('async');
        expect(img()?.getAttribute('loading')).toBe('lazy');
        expect(img()?.hasAttribute('fetchpriority')).toBe(false);
    });

    test('the first visible picture loads at once, ahead of the rest', () => {
        stubImage({ complete: false, naturalWidth: 0, naturalHeight: 0 });

        const { img } = renderPicture({ priority: true });

        expect(img()?.getAttribute('loading')).toBe('eager');
        expect(img()?.getAttribute('fetchpriority')).toBe('high');
    });

    // Stone (no colour) draws ink lines, so a grey band never reads as a loading skeleton.
    test('with no colour the pattern is ink', () => {
        const { pattern } = renderPicture({ src: null, color: null });

        expect(pattern()?.dataset.pattern).toBe('ink');
    });

    test('with sizes, a proxied thumbnail offers its 320px copy; without, a single src', () => {
        stubImage({ complete: false, naturalWidth: 0, naturalHeight: 0 });

        const thumbnail = 'http://localhost:4000/api/images/thumbnail?url=a&sig=b';
        const { img, rerender } = renderPicture({ src: thumbnail, sizes: '150px' });

        expect(img()?.getAttribute('srcset')).toBe(`${thumbnail}&w=320 320w, ${thumbnail} 640w`);
        expect(img()?.getAttribute('sizes')).toBe('150px');

        rerender(<ItemPicture src={thumbnail} seed="a1" color={null} sticker={STICKER} ratio="3/2" />);
        expect(img()?.getAttribute('srcset')).toBeNull();
    });
});
