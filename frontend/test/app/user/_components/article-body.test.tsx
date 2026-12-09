// ArticleBody: the API's cleaned HTML as is; images that fail (before or after hydration) are hidden, captions kept;
// a page Next keeps mounted but hidden pauses its media and blanks its iframes, and gets them back when shown.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, spyOn, test } from 'bun:test';
import { Activity } from 'react';
import { ArticleBody } from '../../../../src/app/user/_components/article-body';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

withDom();

const FIGURE = '<figure><picture><img src="https://img.test/a.png" alt="A chart"></picture><figcaption>Sales by month</figcaption></figure>';
const FRAME = 'https://www.youtube-nocookie.com/embed/abc';

// happy-dom never loads an image, so each test sets where it got to.
function withImageState(complete: boolean, naturalWidth: number, run: () => void) {
    const proto = HTMLImageElement.prototype;
    const saved = ['complete', 'naturalWidth'].map((key) => [key, Object.getOwnPropertyDescriptor(proto, key)] as const);

    Object.defineProperty(proto, 'complete', { configurable: true, get: () => complete });
    Object.defineProperty(proto, 'naturalWidth', { configurable: true, get: () => naturalWidth });

    try {
        run();
    } finally {
        for (const [key, descriptor] of saved)
            Object.defineProperty(proto, key, descriptor as PropertyDescriptor);
    }
}

describe('ArticleBody', () => {
    // Safari doesn't let the keyboard reach a scrolling box on its own: one that overflows is made a named stop.
    test('a code block wider than the column becomes a focusable "Code" region; one that fits stays plain', () => {
        let resized = () => {};

        setGlobal('ResizeObserver', class {
            constructor(callback: () => void) {
                resized = callback;
            }

            observe() {}
            disconnect() {}
        });

        try {
            const { container } = render(<ArticleBody html="<pre>wide</pre><pre>narrow</pre><table><tr><td>t</td></tr></table>" />);
            const [wide, narrow] = [...container.querySelectorAll('pre')];
            const table = container.querySelector('table')!;

            for (const [element, scrollWidth] of [[wide, 900], [narrow, 300], [table, 900]] as const) {
                Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scrollWidth });
                Object.defineProperty(element, 'clientWidth', { configurable: true, value: 400 });
            }

            resized();

            expect(wide!.getAttribute('tabindex')).toBe('0');
            expect(wide!.getAttribute('role')).toBe('region');
            expect(wide!.getAttribute('aria-label')).toBe('Code');
            expect(narrow!.hasAttribute('tabindex')).toBe(false);
            expect(table.getAttribute('aria-label')).toBe('Table');
        } finally {
            restoreGlobals();
        }
    });

    test('renders the API HTML as is', () => {
        const html = '<p>Hello <a href="https://x.test">there</a></p><a href="https://open.spotify.com/x" data-media="audio"><strong>Listen on spotify.com</strong> <span>Audio · this player can\'t play inside Frontpage</span></a>';
        const { container } = render(<ArticleBody html={html} />);
        const body = container.firstElementChild as HTMLElement;

        expect(body.className).toBe('article-body');
        expect(body.getAttribute('dir')).toBe('auto');
        expect(body.innerHTML).toBe(html);
    });

    test('an image that fails is hidden and its figcaption stays', () => {
        // Still loading: not complete yet.
        withImageState(false, 0, () => {
            const { container } = render(<ArticleBody html={FIGURE} />);
            const img = container.querySelector('img') as HTMLImageElement;

            expect(img.hidden).toBe(false);
            fireEvent.error(img);

            expect(img.hidden).toBe(true);
            expect(container.querySelector('figcaption')?.hidden).toBe(false);
        });
    });

    test('an image that failed before hydration is hidden on mount', () => {
        withImageState(true, 0, () => {
            const { container } = render(<ArticleBody html={FIGURE} />);

            expect((container.querySelector('img') as HTMLImageElement).hidden).toBe(true);
        });
    });

    test('an image that loaded before hydration stays', () => {
        withImageState(true, 640, () => {
            const { container } = render(<ArticleBody html={FIGURE} />);

            expect((container.querySelector('img') as HTMLImageElement).hidden).toBe(false);
        });
    });

    test('hiding the page takes iframes out and pauses media; showing it puts the same iframes back in place', () => {
        const html = `<p>Intro</p><iframe src="${FRAME}" sandbox="allow-scripts allow-same-origin"></iframe><video src="https://v.test/a.mp4"></video><audio src="https://a.test/a.mp3"></audio>`;
        const pause = spyOn(HTMLMediaElement.prototype, 'pause');
        // happy-dom doesn't load iframe pages, and logs each src it is given.
        const quiet = spyOn(console, 'error').mockImplementation(() => {});

        function Page({ shown }: { shown: boolean }) {
            return (
                <Activity mode={shown ? 'visible' : 'hidden'}>
                    <ArticleBody html={html} />
                </Activity>
            );
        }

        try {
            const { container, rerender } = render(<Page shown />);
            const frame = container.querySelector('iframe') as HTMLIFrameElement;

            rerender(<Page shown={false} />);

            expect(container.querySelector('iframe')).toBeNull();
            expect(pause).toHaveBeenCalledTimes(2);

            rerender(<Page shown />);

            // The same node, src untouched (a src change would add a history entry), back after the intro.
            expect(container.querySelector('iframe') === frame).toBe(true);
            expect(frame.getAttribute('src')).toBe(FRAME);
            expect(frame.previousElementSibling?.textContent).toBe('Intro');
        } finally {
            pause.mockRestore();
            quiet.mockRestore();
        }
    });
});
