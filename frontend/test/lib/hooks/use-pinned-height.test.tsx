// usePinnedHeight: a pinned element's height on <html> while it sticks, 0px while it scrolls, gone once it unmounts.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { useRef } from 'react';
import { usePinnedHeight } from '../../../src/lib/hooks/use-pinned-height';

withDom();

function Pinned({ position }: { position: 'sticky' | 'static' }) {
    const ref = useRef<HTMLDivElement>(null);

    usePinnedHeight(ref, '--section-bar-h');

    return <div ref={ref} style={{ position }} />;
}

function pinnedHeight() {
    return document.documentElement.style.getPropertyValue('--section-bar-h');
}

describe('usePinnedHeight', () => {
    test('writes the height while sticky and removes it on unmount', () => {
        const { unmount, container } = render(<Pinned position="sticky" />);

        expect(pinnedHeight()).toMatch(/^\d+px$/);
        // happy-dom lays nothing out, so give the bar a height and let a window resize measure it again.
        Object.defineProperty(container.firstElementChild, 'offsetHeight', { value: 52 });
        window.dispatchEvent(new Event('resize'));
        expect(pinnedHeight()).toBe('52px');

        unmount();
        expect(pinnedHeight()).toBe('');
    });

    test('writes 0px while it scrolls with the page', () => {
        render(<Pinned position="static" />);

        expect(pinnedHeight()).toBe('0px');
    });
});
