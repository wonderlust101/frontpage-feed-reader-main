// useRowMotion: rows the data gains drop in, rows it loses fade where they stood, and rows only hidden (a folded
// category's feeds) or shown on first draw never move.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useRef } from 'react';
import { useRowMotion } from '../../../src/lib/hooks/use-row-motion';

withDom();

interface Played {
    node: Element;
    keyframes: Keyframe[];
}

const originalAnimate = HTMLElement.prototype.animate;
const originalGetAnimations = HTMLElement.prototype.getAnimations;
let played: Played[] = [];

beforeEach(() => {
    played = [];
    // happy-dom plays no animations: each call is recorded and ends at once.
    HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[]) {
        played.push({ node: this, keyframes });

        return { finished: Promise.resolve(), cancel: () => undefined, id: '' } as unknown as Animation;
    } as HTMLElement['animate'];
    HTMLElement.prototype.getAnimations = () => [];
});

afterEach(() => {
    delete document.documentElement.dataset.motion;
    HTMLElement.prototype.animate = originalAnimate;
    HTMLElement.prototype.getAnimations = originalGetAnimations;
});

// `data`: the rows the data holds; `shown`: the ones drawn (all of them unless some are folded away).
function List({ data, shown = data }: { data: string[]; shown?: string[] }) {
    const ref = useRef<HTMLUListElement>(null);

    useRowMotion(ref, data);

    return (
        <ul ref={ref}>
            {shown.map((key) => (
                <li key={key} data-row-key={key}>
                    {key}
                </li>
            ))}
        </ul>
    );
}

const rowOf = (container: HTMLElement, key: string) => container.querySelector(`[data-row-key="${key}"]`);

describe('useRowMotion', () => {
    test('the first draw moves nothing', () => {
        render(<List data={['a', 'b']} />);

        expect(played).toHaveLength(0);
    });

    test('a row the data gains drops in, and only that row', () => {
        const { container, rerender } = render(<List data={['a', 'b']} />);

        rerender(<List data={['a', 'new', 'b']} />);

        expect(played).toHaveLength(1);
        expect(played[0]?.node === rowOf(container, 'new')).toBe(true);
        expect(played[0]?.keyframes[0]).toMatchObject({ opacity: 0, translate: '0 -6px' });
    });

    // happy-dom lays nothing out: a row's place here is its place in the list, 40px apart.
    test('rows that change places slide there from where they stood', () => {
        const top = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop')!;

        Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get(this: HTMLElement) {
            return this.matches('li') ? [...this.parentElement!.children].indexOf(this) * 40 : 0;
        } });

        try {
            const { container, rerender } = render(<List data={['a', 'b', 'c']} />);

            rerender(<List data={['b', 'a', 'c']} />);

            const slides = new Map(played.map(({ node, keyframes }) => [node.textContent, keyframes]));

            expect(rowOf(container, 'b')?.previousElementSibling).toBeNull();
            expect([...slides.keys()].sort()).toEqual(['a', 'b']);
            expect(slides.get('a')).toEqual([{ translate: '0 -40px' }, { translate: '0 0' }]);
            expect(slides.get('b')).toEqual([{ translate: '0 40px' }, { translate: '0 0' }]);
        } finally {
            Object.defineProperty(HTMLElement.prototype, 'offsetTop', top);
        }
    });

    test('a row the data loses fades where it stood, laid over the list without its key, then goes', async () => {
        const { container, rerender } = render(<List data={['a', 'gone', 'b']} />);

        rerender(<List data={['a', 'b']} />);

        const ghost = played[0]?.node as HTMLElement | undefined;

        expect(played).toHaveLength(1);
        expect(ghost?.textContent).toBe('gone');
        expect(ghost?.getAttribute('aria-hidden')).toBe('true');
        expect(ghost?.hasAttribute('data-row-key')).toBe(false);
        expect(ghost?.style.position).toBe('absolute');

        await Promise.resolve();
        await Promise.resolve();

        expect(container.textContent).toBe('ab');
    });

    test('rows folded away or shown again, with the data unchanged, neither fade nor drop in', () => {
        const { rerender } = render(<List data={['cat', 'feed-1', 'feed-2']} />);

        rerender(<List data={['cat', 'feed-1', 'feed-2']} shown={['cat']} />);
        rerender(<List data={['cat', 'feed-1', 'feed-2']} />);

        expect(played).toHaveLength(0);
    });

    test('with Motion Reduced on <html>, an added row fades instead of dropping in', () => {
        document.documentElement.dataset.motion = 'reduce';

        const { rerender } = render(<List data={['a', 'b']} />);

        rerender(<List data={['a', 'new', 'b']} />);

        expect(played).toHaveLength(1);
        expect(played[0]?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    });
});
