// The /feed template: a page's arrival waits for its content, since Next draws the page's frame first and streams the
// rest in after; an arrival on the empty frame would be over before anything showed.

import { path, trackNavigations } from '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import AppTemplate from '../../../src/app/(app)/template';
import { isGrowing, openFrontPage } from '../../../src/features/welcome/front-page-opening';
import { restoreGlobals, setGlobal } from '../../helpers/globals';
import { resetMedia, setMedia } from '../../helpers/media';

withDom();

beforeEach(trackNavigations);

afterEach(() => {
    path.name = '/all';
});

const arrivalIn = (container: HTMLElement) => container.querySelector<HTMLElement>('.page-arrival')?.dataset.arrival;

describe('AppTemplate', () => {
    test('the first page holds still; the next one arrives only once its frame has content', async () => {
        const { container, rerender } = render(
            <AppTemplate>
                <div>
                    <p>Front Page</p>
                </div>
            </AppTemplate>,
        );

        expect(arrivalIn(container)).toBe('none');

        path.name = '/category/design';
        rerender(
            <AppTemplate>
                <div />
            </AppTemplate>,
        );
        await Promise.resolve();

        expect(arrivalIn(container)).toBe('none');

        rerender(
            <AppTemplate>
                <div>
                    <p>Design</p>
                </div>
            </AppTemplate>,
        );

        await waitFor(() => expect(arrivalIn(container) === 'rise').toBe(true));

        // Over when the page's own move ends, so what shows later on it isn't taken for part of it.
        fireEvent.animationEnd(container.querySelector('p')!);
        expect(arrivalIn(container)).toBe('rise');
        fireEvent.animationEnd(container.querySelector('.page-arrival')!);
        expect(arrivalIn(container)).toBe('none');
    });

    test('where the small front page grows into the real one, the page has no arrival of its own', async () => {
        setGlobal('CSS', { supports: () => true });
        setMedia('(width >= 60rem)', true);
        path.name = '/welcome';

        const { container, rerender } = render(<AppTemplate><div><p>Welcome</p></div></AppTemplate>);

        openFrontPage();
        path.name = '/all';
        rerender(<AppTemplate><div><p>Front Page</p></div></AppTemplate>);
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(arrivalIn(container)).toBe('none');
        // Over with it: the next page arrives as usual.
        expect(isGrowing()).toBe(false);

        restoreGlobals();
        resetMedia();
    });

    test("a list taking its skeleton's place fades in; content that was there from the start does not", async () => {
        const { container, rerender } = render(
            <AppTemplate>
                <div>
                    <p>Title</p>
                    <div data-skeleton>Loading</div>
                </div>
            </AppTemplate>,
        );

        expect(container.querySelector('[data-lands]')).toBeNull();

        rerender(
            <AppTemplate>
                <div>
                    <p>Title</p>
                    <ul>
                        <li>An article</li>
                    </ul>
                </div>
            </AppTemplate>,
        );

        await waitFor(() => expect(container.querySelector('ul')?.hasAttribute('data-lands')).toBe(true));
        expect(container.querySelector('p')?.hasAttribute('data-lands')).toBe(false);
    });

    test('a list that loads in an error card’s place, after a Try Again, fades in too', async () => {
        const { container, rerender } = render(
            <AppTemplate>
                <div>
                    <p>Title</p>
                    <div data-load-error>Your Articles Didn’t Show Up</div>
                </div>
            </AppTemplate>,
        );

        expect(container.querySelector('[data-lands]')).toBeNull();

        rerender(
            <AppTemplate>
                <div>
                    <p>Title</p>
                    <ul>
                        <li>An article</li>
                    </ul>
                </div>
            </AppTemplate>,
        );

        await waitFor(() => expect(container.querySelector('ul')?.hasAttribute('data-lands')).toBe(true));
        expect(container.querySelector('p')?.hasAttribute('data-lands')).toBe(false);
    });

    test("an article taking its skeleton's place fades only its body in; the title the skeleton already showed holds still", async () => {
        const { container, rerender } = render(
            <AppTemplate>
                <div>
                    <span data-skeleton>Loading article</span>
                    <article>
                        <h1>The title</h1>
                    </article>
                </div>
            </AppTemplate>,
        );

        rerender(
            <AppTemplate>
                <div>
                    <section>
                        <h1>The title</h1>
                        <div data-lands-part>The body</div>
                    </section>
                </div>
            </AppTemplate>,
        );

        await waitFor(() => expect(container.querySelector('[data-lands-part]')?.hasAttribute('data-lands')).toBe(true));
        expect(container.querySelector('section')?.hasAttribute('data-lands')).toBe(false);
    });

    test('a page mounting again for the path already on screen arrives as its first mount did, not still', async () => {
        render(
            <AppTemplate>
                <div>
                    <p>Front Page</p>
                </div>
            </AppTemplate>,
        );

        path.name = '/category/design';

        const first = render(
            <AppTemplate>
                <div>
                    <p>Design</p>
                </div>
            </AppTemplate>,
        );
        const again = render(
            <AppTemplate>
                <div>
                    <p>Design</p>
                </div>
            </AppTemplate>,
        );

        await waitFor(() => expect(arrivalIn(first.container) === 'rise' && arrivalIn(again.container) === 'rise').toBe(true));
    });

    test('a page whose content is there as it mounts is held unseen for its first frame, then arrives', async () => {
        render(
            <AppTemplate>
                <div>
                    <p>Front Page</p>
                </div>
            </AppTemplate>,
        );

        path.name = '/category/design/item-1';

        const { container } = render(
            <AppTemplate>
                <div>
                    <p>An article</p>
                </div>
            </AppTemplate>,
        );

        expect(arrivalIn(container)).toBe('hold');
        await waitFor(() => expect(arrivalIn(container) === 'forward').toBe(true));
    });
});
