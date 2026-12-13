// The /user template: a page's arrival waits for its content, since Next draws the page's frame first and streams the
// rest in after; an arrival on the empty frame would be over before anything showed.

import { path, trackNavigations } from '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import UserTemplate from '../../../src/app/user/template';

withDom();

beforeEach(trackNavigations);

afterEach(() => {
    path.name = '/user';
});

const arrivalIn = (container: HTMLElement) => container.querySelector<HTMLElement>('.page-arrival')?.dataset.arrival;

describe('UserTemplate', () => {
    test('the first page holds still; the next one arrives only once its frame has content', async () => {
        const { container, rerender } = render(
            <UserTemplate>
                <div>
                    <p>All items</p>
                </div>
            </UserTemplate>,
        );

        expect(arrivalIn(container)).toBe('none');

        path.name = '/user/c/design';
        rerender(
            <UserTemplate>
                <div />
            </UserTemplate>,
        );
        await Promise.resolve();

        expect(arrivalIn(container)).toBe('none');

        rerender(
            <UserTemplate>
                <div>
                    <p>Design</p>
                </div>
            </UserTemplate>,
        );

        await waitFor(() => expect(arrivalIn(container) === 'rise').toBe(true));
    });

    test("a list taking its skeleton's place fades in; content that was there from the start does not", async () => {
        const { container, rerender } = render(
            <UserTemplate>
                <div>
                    <p>Title</p>
                    <div data-skeleton>Loading</div>
                </div>
            </UserTemplate>,
        );

        expect(container.querySelector('[data-lands]')).toBeNull();

        rerender(
            <UserTemplate>
                <div>
                    <p>Title</p>
                    <ul>
                        <li>An article</li>
                    </ul>
                </div>
            </UserTemplate>,
        );

        await waitFor(() => expect(container.querySelector('ul')?.hasAttribute('data-lands')).toBe(true));
        expect(container.querySelector('p')?.hasAttribute('data-lands')).toBe(false);
    });

    test("an article taking its skeleton's place fades only its body in; the title the skeleton already showed holds still", async () => {
        const { container, rerender } = render(
            <UserTemplate>
                <div>
                    <span data-skeleton>Loading article</span>
                    <article>
                        <h1>The title</h1>
                    </article>
                </div>
            </UserTemplate>,
        );

        rerender(
            <UserTemplate>
                <div>
                    <section>
                        <h1>The title</h1>
                        <div data-lands-part>The body</div>
                    </section>
                </div>
            </UserTemplate>,
        );

        await waitFor(() => expect(container.querySelector('[data-lands-part]')?.hasAttribute('data-lands')).toBe(true));
        expect(container.querySelector('section')?.hasAttribute('data-lands')).toBe(false);
    });

    test('a page mounting again for the path already on screen arrives as its first mount did, not still', async () => {
        render(
            <UserTemplate>
                <div>
                    <p>All items</p>
                </div>
            </UserTemplate>,
        );

        path.name = '/user/c/design';

        const first = render(
            <UserTemplate>
                <div>
                    <p>Design</p>
                </div>
            </UserTemplate>,
        );
        const again = render(
            <UserTemplate>
                <div>
                    <p>Design</p>
                </div>
            </UserTemplate>,
        );

        await waitFor(() => expect(arrivalIn(first.container) === 'rise' && arrivalIn(again.container) === 'rise').toBe(true));
    });

    test('a page whose content is there as it mounts is held unseen for its first frame, then arrives', async () => {
        render(
            <UserTemplate>
                <div>
                    <p>All items</p>
                </div>
            </UserTemplate>,
        );

        path.name = '/user/c/design/a/item-1';

        const { container } = render(
            <UserTemplate>
                <div>
                    <p>An article</p>
                </div>
            </UserTemplate>,
        );

        expect(arrivalIn(container)).toBe('hold');
        await waitFor(() => expect(arrivalIn(container) === 'forward').toBe(true));
    });
});
