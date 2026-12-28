// A step is done by opening and closing what its control opens: a popover or a dialog, beside it or in the same box.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { PopoverMenu } from '../../../../src/components/ui/popover-menu';
import { useControlLayer } from '../../../../src/features/hints/hooks/use-control-layer';

withDom();

const query = <Kind extends HTMLElement>(selector: string) => document.querySelector<Kind>(selector)!;

let page: HTMLElement;
let heard: boolean[];

const change = (edit: () => void) => act(async () => {
    edit();
    await Bun.sleep(0);
});

const watch = (target: string | null) => renderHook((props) => useControlLayer(props.target, (isOpen) => heard.push(isOpen)), { initialProps: { target } });

beforeEach(() => {
    heard = [];
    page = document.createElement('div');
    page.innerHTML = `
        <button data-tour="search">Search</button><dialog id="palette"></dialog>
        <span data-tour="category-menu"><button>More</button><div popover="auto" id="menu"></div></span>
        <div popover="auto" id="account"></div>`;
    document.body.append(page);
});

afterEach(() => page.remove());

describe('useControlLayer', () => {
    test('tells when the dialog beside the control opens, and when it has closed', async () => {
        watch('search');
        expect(heard).toEqual([]);

        await change(() => query<HTMLDialogElement>('#palette').setAttribute('open', ''));
        expect(heard).toEqual([true]);

        await change(() => query('#palette').removeAttribute('open'));
        expect(heard).toEqual([true, false]);
    });

    test('and the menu inside the same box as its button, each time it opens', async () => {
        watch('category-menu');

        for (let times = 0; times < 2; times++) {
            await change(() => query('#menu').showPopover());
            await change(() => query('#menu').hidePopover());
        }

        expect(heard).toEqual([true, false, true, false]);
    });

    test('the menu of any control with that name counts, not only the first one’s', async () => {
        page.insertAdjacentHTML('beforeend', '<span data-tour="category-menu"><button>More</button><div popover="auto" id="second-menu"></div></span>');
        watch('category-menu');
        await change(() => query('#second-menu').showPopover());
        await change(() => query('#second-menu').hidePopover());

        expect(heard).toEqual([true, false]);
    });

    test('a real menu: its own button opens and closes it', async () => {
        function Watched() {
            useControlLayer('article-menu', (isOpen) => heard.push(isOpen));

            return (
                <span data-tour="article-menu">
                    <PopoverMenu label="Actions" placement="below" role="menu" trigger="Open Actions" triggerClassName="">Copy Link</PopoverMenu>
                </span>
            );
        }

        render(<Watched />);

        for (let times = 0; times < 2; times++)
            await change(() => screen.getByRole('button', { name: 'Open Actions' }).click());

        expect(heard).toEqual([true, false]);
    });

    test('a page kept hidden, its menu still open, is not heard', async () => {
        page.insertAdjacentHTML('beforeend', '<div style="display: none"><span data-tour="article-menu"><div popover="auto" id="kept"></div></span></div>');
        query('#kept').showPopover();
        watch('article-menu');

        expect(heard).toEqual([]);
    });

    test("another control's menu is none of its business", async () => {
        watch('search');
        await change(() => query('#account').showPopover());
        await change(() => query('#account').hidePopover());
        await change(() => query('#menu').showPopover());

        expect(heard).toEqual([]);
    });

    test('closing still counts when the control has gone with it: the last category deleted from its own menu', async () => {
        watch('category-menu');
        await change(() => query('#menu').showPopover());
        await change(() => query('[data-tour="category-menu"]').remove());

        expect(heard).toEqual([true, false]);
    });

    test('points at nothing: hears nothing, and forgets the step before', async () => {
        const { rerender } = watch('category-menu');

        await change(() => query('#menu').showPopover());
        rerender({ target: null });
        await change(() => query('#menu').hidePopover());

        expect(heard).toEqual([true]);
    });
});
