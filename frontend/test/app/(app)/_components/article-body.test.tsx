// ArticleBody: the API's cleaned HTML as is; images that fail (before or after hydration) are hidden, captions kept;
// a page Next keeps mounted but hidden pauses its media and blanks its iframes, and gets them back when shown.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, mock, spyOn, test } from 'bun:test';
import { Activity } from 'react';
import { ArticleBody } from '../../../../src/app/(app)/_components/article-body';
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

// Every image is still loading at first; a copy then loads or fails by its address, as the browser would answer.
function loadByAddress(): () => void {
    const original = Object.getOwnPropertyDescriptors(HTMLImageElement.prototype);

    Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => false });
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        get() {
            return (this as HTMLImageElement).getAttribute('src') ?? '';
        },
        set(value: string) {
            (this as HTMLImageElement).setAttribute('src', value);
            queueMicrotask(() => value.includes('gone') ? (this as HTMLImageElement).onerror?.(new Event('error')) : (this as HTMLImageElement).onload?.(new Event('load')));
        },
    });

    return () => Object.defineProperties(HTMLImageElement.prototype, { src: original.src, complete: original.complete });
}

describe('ArticleBody', () => {
    // Safari doesn't let the keyboard reach a scrolling box on its own: one that overflows is made a named stop. A table
    // keeps its own role: its wrapper scrolls and is the region, named by the caption.
    test('wide code blocks and tables become named, focusable regions; tables stay tables; ones that fit stay plain', () => {
        let resized = () => {};

        setGlobal('ResizeObserver', class {
            constructor(callback: () => void) {
                resized = callback;
            }

            observe() {}
            disconnect() {}
        });

        try {
            const { container } = render(
                <ArticleBody html="<pre>wide</pre><pre>narrow</pre><table><caption>Results by year</caption><tr><td>t</td></tr></table><table><tr><td>u</td></tr></table>" />,
            );
            const [wide, narrow] = [...container.querySelectorAll('pre')];
            const [captioned, bare] = [...container.querySelectorAll('.table-scroll')] as HTMLElement[];

            for (const [element, scrollWidth] of [[wide, 900], [narrow, 300], [captioned, 900], [bare, 900]] as const) {
                Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scrollWidth });
                Object.defineProperty(element, 'clientWidth', { configurable: true, value: 400 });
            }

            resized();

            expect(wide!.getAttribute('tabindex')).toBe('0');
            expect(wide!.getAttribute('role')).toBe('region');
            expect(wide!.getAttribute('aria-label')).toBe('Code block 1');
            expect(narrow!.hasAttribute('tabindex')).toBe(false);
            expect(captioned!.getAttribute('role')).toBe('region');
            expect(captioned!.getAttribute('aria-labelledby')).toBe(captioned!.querySelector('caption')!.id);
            expect(bare!.getAttribute('aria-label')).toBe('Table 2');

            for (const table of container.querySelectorAll('table')) {
                expect(table.hasAttribute('role')).toBe(false);
                expect(table.parentElement!.classList.contains('table-scroll')).toBe(true);
            }
        } finally {
            restoreGlobals();
        }
    });

    // A footnote jump must not push a history entry: the reader's Back goes back through history to the list.
    test('an in-page link jumps without a new history entry and moves focus to its target', () => {
        const replaced = spyOn(history, 'replaceState');
        const pushed = spyOn(history, 'pushState');

        try {
            const { container } = render(<ArticleBody html='<p>A<a href="#feed-fn1">1</a></p><ol><li id="feed-fn1">Note</li></ol>' />);
            const link = container.querySelector('a')!;
            const note = container.querySelector('li')!;
            const scrolled = mock();

            note.scrollIntoView = scrolled;
            fireEvent.click(link);

            expect(replaced).toHaveBeenCalledTimes(1);
            expect(replaced.mock.calls[0]?.[2]).toBe('#feed-fn1');
            expect(pushed).not.toHaveBeenCalled();
            expect(document.activeElement === note).toBe(true);
            expect(scrolled).toHaveBeenCalled();
        } finally {
            replaced.mockRestore();
            pushed.mockRestore();
        }
    });

    test('renders the API HTML as is', () => {
        const html = '<p>Hello <a href="https://x.test">there</a></p><a href="https://open.spotify.com/x" data-media="audio"><strong>Listen on spotify.com</strong> <span>Audio · this player can’t play inside Frontpage</span></a>';
        const { container } = render(<ArticleBody html={html} />);
        const body = container.firstElementChild as HTMLElement;

        expect(body.className).toBe('article-body');
        expect(body.getAttribute('dir')).toBe('auto');
        expect(body.innerHTML).toBe(html);
    });

    test('says the language of the article, when its feed gives one', () => {
        const { container, rerender } = render(<ArticleBody html="<p>Le port attend.</p>" language="fr" />);

        expect(container.querySelector('.article-body')?.getAttribute('lang')).toBe('fr');
        rerender(<ArticleBody html="<p>Le port attend.</p>" language={null} />);
        expect(container.querySelector('.article-body')?.hasAttribute('lang')).toBe(false);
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

    // Its box is grey until then (components.css); a see-through picture would keep the grey.
    test('a picture is marked once it is here: at once, or when it loads', () => {
        withImageState(false, 0, () => {
            const img = render(<ArticleBody html={FIGURE} />).container.querySelector('img') as HTMLImageElement;

            expect(img.hasAttribute('data-loaded')).toBe(false);
            fireEvent.load(img);
            expect(img.hasAttribute('data-loaded')).toBe(true);
        });
        withImageState(true, 640, () => {
            expect(render(<ArticleBody html={FIGURE} />).container.querySelector('img')?.hasAttribute('data-loaded')).toBe(true);
        });
        withImageState(true, 0, () => {
            expect(render(<ArticleBody html={FIGURE} />).container.querySelector('img')?.hasAttribute('data-loaded')).toBe(false);
        });
    });

    test('pictures that fail are said once, and Try Again puts back only the ones that load', async () => {
        const restore = loadByAddress();

        try {
            const { container } = render(<ArticleBody html='<p><a href="https://x.test/big"><img src="https://img.test/back.png" alt="Back"></a></p><img src="https://img.test/gone.png" alt="Gone">' />);
            const picture = (alt: string) => container.querySelector<HTMLImageElement>(`img[alt="${alt}"]`)!;

            expect(screen.queryAllByText('Some pictures didn’t load.')).toHaveLength(0);

            fireEvent.error(picture('Back'));
            fireEvent.error(picture('Gone'));

            expect(screen.getAllByText('Some pictures didn’t load.')).toHaveLength(1);
            expect(picture('Back').closest('p')!.hidden).toBe(true);

            await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));

            expect(picture('Back').hidden).toBe(false);
            expect(picture('Back').hasAttribute('data-loaded')).toBe(true);
            expect(picture('Back').closest('p')!.hidden).toBe(false);
            expect(picture('Gone').hidden).toBe(true);
            expect(screen.getByText('Some pictures didn’t load.')).toBeTruthy();
        } finally {
            restore();
        }
    });

    test('once every picture is back, the note goes and the focus moves to the title', async () => {
        const restore = loadByAddress();

        try {
            const { container } = render(
                <main>
                    <h1 tabIndex={-1}>The article</h1>
                    <ArticleBody html='<img src="https://img.test/back.png" alt="Back">' />
                </main>,
            );

            fireEvent.error(container.querySelector('img')!);

            const again = screen.getByRole('button', { name: 'Try Again' });

            again.focus();
            await act(async () => void fireEvent.click(again));

            await waitFor(() => expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true));
            expect(screen.queryByText('Some pictures didn’t load.')).toBeNull();
        } finally {
            restore();
        }
    });

    // A link whose only content was the image would be left an invisible tab stop, named only "(opens in new tab)".
    test('a broken image that was its link\'s only content hides the link, and a paragraph left empty, too', () => {
        withImageState(false, 0, () => {
            const { container } = render(
                <ArticleBody html='<p><a href="https://x.test/big.png" target="_blank"><picture><img src="https://img.test/a.png" alt="Image on x.test"></picture></a></p><p><a href="https://x.test/y" target="_blank"><img src="https://img.test/b.png" alt=""> Read more</a></p>' />,
            );
            const [only, beside] = [...container.querySelectorAll('img')];

            fireEvent.error(only!);
            fireEvent.error(beside!);

            expect(only!.closest('a')!.hidden).toBe(true);
            expect(only!.closest('p')!.hidden).toBe(true);
            // A link with its own text keeps showing.
            expect(beside!.closest('a')!.hidden).toBe(false);
        });
    });

    // Next keeps a visited article mounted but hidden, and most footnotes are fn1: the jump finds the note in its own body.
    test('with another article\'s body still on the page, a footnote jumps to the note in its own body', () => {
        const replaced = spyOn(history, 'replaceState');
        const html = '<p>A<a href="#feed-fn1">1</a></p><ol><li id="feed-fn1">Note</li></ol>';

        try {
            const { container } = render(
                <>
                    <div data-kept>
                        <ArticleBody html={html} />
                    </div>
                    <div data-shown>
                        <ArticleBody html={html} />
                    </div>
                </>,
            );
            const shown = container.querySelector('[data-shown]')!;
            const note = shown.querySelector('li')!;

            note.scrollIntoView = mock();
            fireEvent.click(shown.querySelector('a')!);

            expect(replaced).toHaveBeenCalledTimes(1);
            expect(document.activeElement === note).toBe(true);
        } finally {
            replaced.mockRestore();
        }
    });

    // A footnote whose note was cut off (a preview-only article) points nowhere: the click does nothing, and adds no
    // history entry, so Back still leads to the list.
    // "50%" can't be decoded: it is looked up as it is written.
    test('an in-page link with a stray percent sign still jumps', () => {
        const { container } = render(<ArticleBody html='<p><a href="#50%">Half</a></p><p id="50%">The half</p>' />);
        const target = container.querySelector<HTMLElement>('[id="50%"]')!;

        target.scrollIntoView = mock(() => {});
        expect(fireEvent.click(screen.getByRole('link', { name: 'Half' }))).toBe(false);
        expect(document.activeElement === target).toBe(true);
    });

    test('an in-page link whose target is missing does nothing', () => {
        const replaced = spyOn(history, 'replaceState');

        try {
            const { container } = render(<ArticleBody html='<p>A<a href="#feed-gone">1</a></p>' />);
            const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });

            container.querySelector('a')!.dispatchEvent(click);

            expect(click.defaultPrevented).toBe(true);
            expect(replaced).not.toHaveBeenCalled();
        } finally {
            replaced.mockRestore();
        }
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

    test('an article read again starts over: the note goes with the pictures it was about', () => {
        const { rerender } = render(<ArticleBody html='<img src="https://img.test/gone.png" alt="Gone">' />);

        fireEvent.error(screen.getByAltText('Gone'));
        expect(screen.getByText('Some pictures didn’t load.')).toBeTruthy();

        rerender(<ArticleBody html="<p>Words alone.</p>" />);
        expect(screen.queryByText('Some pictures didn’t load.')).toBeNull();
    });
});
