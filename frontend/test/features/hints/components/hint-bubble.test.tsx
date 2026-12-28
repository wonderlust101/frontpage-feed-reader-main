// The bubble in a page: what it says and to whom, where the focus is before, during and after it, and what ends it.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ComponentProps } from 'react';
import { HintBubble, HintButton, HintLink } from '../../../../src/features/hints/components/hint-bubble';
import { MORE, SEARCH_KEY } from '../../../../src/features/hints/tour-steps';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { resetMedia, setMedia } from '../../../helpers/media';

withDom();

const CONTROL = new DOMRect(700, 300, 40, 40);

// Where the address field is, for a test that puts it in the bubble's way: right under the control, or all over the page.
const UNDER_CONTROL = new DOMRect(660, 380, 120, 44);
const EVERYWHERE = new DOMRect(0, 0, 1440, 900);

const offsets = ['offsetWidth', 'offsetHeight'].map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const);

let isInSight: boolean;
let scrolled: string[];
let played: { on: string; delay: number }[];
let ended: number;
let screenWidth: number;
let controlAt: DOMRect;
let fieldAt: DOMRect;
let openedFrom: (Element | undefined)[];

type BubbleProps = ComponentProps<typeof HintBubble>;

function Page({ hasBubble = true, hasDialog = false, ...props }: Partial<BubbleProps> & { hasBubble?: boolean; hasDialog?: boolean }) {
    return (
        <>
            <input aria-label="Address" />
            <button type="button" data-tour="follow">Follow</button>
            <div popover="auto" data-testid="menu" />
            <dialog open={hasDialog} data-testid="dialog"><button type="button" data-tour="in-dialog">Inside</button></dialog>
            {hasBubble && (
                <HintBubble id="tip" target="follow" title="Found Something Good?" text="Press Follow." onEscape={() => (ended += 1)} {...props}>
                    {props.children ?? <HintButton onClick={() => {}}>Got It</HintButton>}
                </HintBubble>
            )}
        </>
    );
}

const bubble = () => screen.getByRole('dialog', { name: /./, hidden: true });
const layer = () => bubble().closest<HTMLElement>('[popover]')!;
const isShown = () => !layer().hasAttribute('data-away');
const control = () => screen.getByRole('button', { name: 'Follow' });
const ring = () => layer().querySelector('.hint-ring');
const spoken = () => screen.getByRole('status').textContent;

// Until the words have followed their live region.
const told = () => act(() => Bun.sleep(150));

const nextFrame = () => act(() => new Promise((done) => requestAnimationFrame(done)));

function setInSight(value: boolean) {
    isInSight = value;
    act(() => void window.dispatchEvent(new Event('scroll')));
}

beforeEach(() => {
    isInSight = true;
    scrolled = [];
    played = [];
    ended = 0;
    screenWidth = 1440;
    controlAt = CONTROL;
    fieldAt = new DOMRect();
    setMedia(DEVICE_REDUCES_MOTION, true);
    Object.assign(document, { elementsFromPoint: () => (isInSight ? [document.body] : []) });
    Object.assign(HTMLElement.prototype, {
        getBoundingClientRect(this: HTMLElement) {
            return this.matches('[popover]') ? new DOMRect(0, 0, screenWidth, 900) : this.dataset.tour ? controlAt : this.matches('[aria-label="Address"]') ? fieldAt : new DOMRect();
        },
        scrollIntoView(this: HTMLElement) {
            scrolled.push(this.dataset.tour ?? '');
        },
        animate(this: HTMLElement, _: unknown, { delay = 0 }: KeyframeAnimationOptions) {
            played.push({ on: this.className, delay });
        },
        getAnimations: () => [],
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { value: 323, configurable: true });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { value: 148, configurable: true });
});

afterEach(() => {
    Reflect.deleteProperty(document, 'elementsFromPoint');
    // The real ones sit further up the chain: putting them back here would hide what another test sets there.
    ['getBoundingClientRect', 'scrollIntoView', 'animate', 'getAnimations'].forEach((name) => Reflect.deleteProperty(HTMLElement.prototype, name));
    offsets.forEach(([name, own]) => (own ? Object.defineProperty(HTMLElement.prototype, name, own) : Reflect.deleteProperty(HTMLElement.prototype, name)));
    resetMedia();
    restoreGlobals();
});

describe("a tour's step", () => {
    test('takes the focus as it starts, named by its title and described by its text', () => {
        render(<Page takesFocus />);

        expect(document.activeElement === bubble()).toBe(true);
        expect(screen.getByRole('dialog', { name: 'Found Something Good?', description: 'Press Follow.' })).toBeDefined();
        // Read out once: by the focus, not a second time by the live region.
        expect(spoken()).toBe('');
    });

    test('stands beside its control with a ring round it', () => {
        render(<Page takesFocus />);

        // On whole pixels: its middle would be at 558.5.
        expect(bubble().style.translate).toBe('559px 362px');
        expect(bubble().dataset.side).toBe('bottom');
        expect(ring()?.getAttribute('style')).toBe('translate: 691px 291px; width: 58px; height: 58px;');
    });

    test('its ring comes closer to a control at the screen’s edge, so it stays whole', () => {
        controlAt = new DOMRect(13, 10, 44, 44);
        render(<Page takesFocus />);

        expect(ring()?.getAttribute('style')).toBe('translate: 7px 5px; width: 59px; height: 58px;');
    });

    test('brings its control into sight once, and takes the focus once it is there', () => {
        isInSight = false;
        render(<Page takesFocus />);

        expect(scrolled).toEqual(['follow']);
        expect(isShown()).toBe(false);

        setInSight(true);
        expect(isShown()).toBe(true);
        expect(document.activeElement === bubble()).toBe(true);

        setInSight(false);
        expect(scrolled).toEqual(['follow']);
    });

    test('takes the focus back as it returns, but only from nowhere', async () => {
        render(<Page takesFocus />);
        setInSight(false);
        act(() => bubble().blur());
        setInSight(true);
        await nextFrame();
        expect(document.activeElement === bubble()).toBe(true);

        act(() => screen.getByRole('textbox').focus());
        setInSight(false);
        setInSight(true);
        await nextFrame();
        expect(document.activeElement === screen.getByRole('textbox')).toBe(true);
    });

    test('leaves a closing menu the time to give the focus back to its button', async () => {
        render(<Page takesFocus />);
        act(() => screen.getByTestId('menu').showPopover());
        act(() => bubble().blur());
        act(() => screen.getByTestId('menu').hidePopover());

        expect(document.activeElement === document.body).toBe(true);
        act(() => screen.getByRole('textbox').focus());
        await nextFrame();
        expect(document.activeElement === screen.getByRole('textbox')).toBe(true);
    });

    test('takes it back from a dialog that has closed: the browser lets go of its field only later', async () => {
        render(<Page takesFocus />);

        const dialog = screen.getByTestId('dialog');

        act(() => {
            dialog.setAttribute('open', '');
            screen.getByRole('button', { name: 'Inside', hidden: true }).focus();
        });
        await act(() => Bun.sleep(0));
        await act(async () => {
            dialog.removeAttribute('open');
            await Bun.sleep(0);
        });
        await nextFrame();

        expect(document.activeElement === bubble()).toBe(true);
    });

    test('lets the focus go while it shows: mid-move, the focus is nowhere for a moment', () => {
        render(<Page takesFocus />);
        act(() => bubble().blur());

        expect(document.activeElement === document.body).toBe(true);
    });

    test('the next one takes the focus again', () => {
        const { rerender } = render(<Page takesFocus />);

        act(() => control().focus());
        rerender(<Page takesFocus id="next" title="Jump Anywhere" />);

        expect(document.activeElement === screen.getByRole('dialog', { name: 'Jump Anywhere' })).toBe(true);
    });
});

describe('a tip', () => {
    test('leaves the focus and the page where they are, and is read out politely', async () => {
        isInSight = false;

        const { rerender } = render(<Page hasBubble={false} />);

        act(() => screen.getByRole('textbox').focus());
        rerender(<Page />);

        expect(scrolled).toEqual([]);
        expect(spoken()).toBe('');

        setInSight(true);
        expect(document.activeElement === screen.getByRole('textbox')).toBe(true);
        expect(scrolled).toEqual([]);
        // Words that come with their region are missed.
        expect(spoken()).toBe('');

        await told();
        expect(spoken()).toBe('Found Something Good?Press Follow.');
    });

    test('is read out once, not again each time its control comes back into sight', async () => {
        render(<Page />);
        await told();

        const changes: string[] = [];
        const region = screen.getByRole('status');
        const listener = new MutationObserver(() => changes.push(region.textContent ?? ''));

        listener.observe(region, { childList: true, subtree: true, characterData: true });
        setInSight(false);
        setInSight(true);
        await told();
        listener.disconnect();

        expect(changes).toEqual([]);
    });
});

describe('for the keyboard', () => {
    const { showPopover } = HTMLElement.prototype;
    const field = () => screen.getByRole('textbox');

    beforeEach(() => {
        openedFrom = [];
        HTMLElement.prototype.showPopover = function (this: HTMLElement, options?: { source?: HTMLElement }) {
            openedFrom.push(options?.source);
            showPopover.call(this);
        };
    });

    afterEach(() => void (HTMLElement.prototype.showPopover = showPopover));

    // Where Tab goes from there is the browser's: e2e/hint-bubble.e2e.ts.
    test('a tip opens from its control, once, so Tab leads from that into it', () => {
        render(<Page />);
        expect(openedFrom.at(-1) === control()).toBe(true);

        const times = openedFrom.length;

        setInSight(false);
        setInSight(true);
        expect(openedFrom).toHaveLength(times);
        expect(isShown()).toBe(true);
    });

    test('and again after a menu, which may have been its control’s own', () => {
        render(<Page />);

        const times = openedFrom.length;

        act(() => screen.getByTestId('menu').showPopover());
        act(() => screen.getByTestId('menu').hidePopover());

        // The menu's own, then the tip's.
        expect(openedFrom.slice(times).map((source) => source === control())).toEqual([false, true]);
    });

    test('a step, which has the focus itself, doesn’t', () => {
        render(<Page takesFocus />);

        expect(openedFrom).toEqual([undefined]);
    });

    test('it moves off what has the focus, and back once that has moved on', () => {
        fieldAt = UNDER_CONTROL;
        render(<Page />);
        expect(bubble().dataset.side).toBe('bottom');

        act(() => field().focus());
        expect(bubble().dataset.side).toBe('top');
        expect(isShown()).toBe(true);

        act(() => control().focus());
        expect(bubble().dataset.side).toBe('bottom');
    });

    test('with no other place it steps aside, unseen, and comes back', () => {
        fieldAt = EVERYWHERE;
        render(<Page />);
        act(() => field().focus());
        expect(isShown()).toBe(false);

        act(() => control().focus());
        expect(isShown()).toBe(true);
    });

    test('so does a step the reader has gone on from, also without a control', () => {
        fieldAt = EVERYWHERE;

        const { rerender } = render(<Page takesFocus />);

        act(() => field().focus());
        expect(isShown()).toBe(false);

        act(() => control().focus());
        rerender(<Page takesFocus id="ask" target={null} />);
        expect(isShown()).toBe(true);

        act(() => field().focus());
        expect(isShown()).toBe(false);
    });

    test('a step starts whatever has the focus, as it takes that', () => {
        fieldAt = EVERYWHERE;

        const { rerender } = render(<Page hasBubble={false} />);

        act(() => field().focus());
        rerender(<Page takesFocus />);

        expect(isShown()).toBe(true);
        expect(document.activeElement === bubble()).toBe(true);
    });

    test('it stays where it is as the focus comes in, or a press on Got It would miss', () => {
        fieldAt = UNDER_CONTROL;
        render(<Page />);
        act(() => field().focus());
        act(() => screen.getByRole('button', { name: 'Got It' }).focus());

        expect(bubble().dataset.side).toBe('top');
    });
});

describe('a step just done', () => {
    test('is read out by its title alone: its words were heard as it started', async () => {
        const { rerender } = render(<Page takesFocus />);

        rerender(<Page title="That’s It!" isTextHeard />);

        await waitFor(() => expect(spoken()).toBe('That’s It!'));
    });
});

describe('ending', () => {
    test('Escape ends it, wherever the focus is', () => {
        render(<Page />);
        fireEvent.keyDown(document.body, { key: 'Escape' });

        expect(ended).toBe(1);
    });

    test('Escape ends a step also while its control is out of sight, but not from under a menu', () => {
        render(<Page takesFocus />);

        act(() => screen.getByTestId('menu').showPopover());
        fireEvent.keyDown(document.body, { key: 'Escape' });
        act(() => screen.getByTestId('menu').hidePopover());
        expect(ended).toBe(0);

        setInSight(false);
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(ended).toBe(1);
    });

    test('an Escape that belongs to a menu, a field or something else is not for the bubble', () => {
        render(<Page />);

        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });

        act(() => screen.getByTestId('menu').showPopover());
        fireEvent.keyDown(document.body, { key: 'Escape' });
        act(() => screen.getByTestId('menu').hidePopover());

        const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

        handled.preventDefault();
        document.body.dispatchEvent(handled);

        setInSight(false);
        fireEvent.keyDown(document.body, { key: 'Escape' });

        expect(ended).toBe(0);
    });

    test('hands the focus on to what it was about', () => {
        const { rerender } = render(<Page />);

        act(() => screen.getByRole('button', { name: 'Got It' }).focus());
        rerender(<Page hasBubble={false} />);

        expect(document.activeElement === control()).toBe(true);
    });

    test('leaves the focus where the reader has it', () => {
        const { rerender } = render(<Page />);

        act(() => screen.getByRole('textbox').focus());
        rerender(<Page hasBubble={false} />);

        expect(document.activeElement === screen.getByRole('textbox')).toBe(true);
    });

    test("the second press of a double click does nothing: the next bubble's button may be there by then", () => {
        let presses = 0;

        render(<Page><HintLink onClick={() => {}}>End Tour</HintLink><HintButton onClick={() => (presses += 1)}>Next</HintButton></Page>);
        fireEvent.click(screen.getByRole('button', { name: 'Next' }), { detail: 1 });
        fireEvent.click(screen.getByRole('button', { name: 'Next' }), { detail: 2 });

        expect(presses).toBe(1);
    });
});

describe('its control', () => {
    test('is marked for as long as the bubble is about it, so one that shows only under a pointer shows', () => {
        const { rerender } = render(<Page takesFocus />);

        expect(control().hasAttribute('data-hinted')).toBe(true);

        rerender(<Page takesFocus id="ask" target={null} />);
        expect(control().hasAttribute('data-hinted')).toBe(false);

        rerender(<Page takesFocus />);
        rerender(<Page hasBubble={false} />);
        expect(control().hasAttribute('data-hinted')).toBe(false);
    });
});

describe('the page around it', () => {
    test('a menu makes it wait, out of sight and unread', () => {
        render(<Page />);
        act(() => screen.getByTestId('menu').showPopover());

        expect(isShown()).toBe(false);
        expect(spoken()).toBe('');

        act(() => screen.getByTestId('menu').hidePopover());
        expect(isShown()).toBe(true);
    });

    test('it goes into the dialog its control is in, live region and all', async () => {
        render(<Page hasDialog target="in-dialog" />);
        await told();

        const dialog = screen.getByTestId('dialog');

        expect(dialog.contains(bubble())).toBe(true);
        expect(dialog.querySelector('[role=status]')?.textContent).toContain('Press Follow.');
        expect(isShown()).toBe(true);
    });

    test('without a control it stays where it stood, pointing at nothing', () => {
        const { rerender } = render(<Page takesFocus />);
        const { translate } = bubble().style;

        rerender(<Page takesFocus id="ask" target={null} title="Next: Discover" />);

        expect(translate).not.toBe('');
        expect(bubble().style.translate).toBe(translate);
        expect(isShown()).toBe(true);
        expect(ring()).toBeNull();
    });
});

describe('a screen that changes', () => {
    test('keeps one without a control on it when it gets narrower, as when a tablet turns', () => {
        const { rerender } = render(<Page takesFocus />);

        rerender(<Page takesFocus id="ask" target={null} />);
        screenWidth = 390;
        act(() => void window.dispatchEvent(new Event('resize')));

        expect(bubble().style.translate).toStartWith(`${390 - 12 - 323}px `);
    });

    test('ends where the on-screen keyboard starts', () => {
        const keyboard = Object.assign(new EventTarget(), { scale: 1, offsetTop: 0, height: 420 });

        setGlobal('visualViewport', keyboard);
        render(<Page takesFocus />);
        // Below the control would end at 510px, under the keyboard.
        expect(bubble().dataset.side).toBe('top');

        keyboard.height = 900;
        act(() => void keyboard.dispatchEvent(new Event('resize')));
        expect(bubble().dataset.side).toBe('bottom');
    });
});

describe('its text', () => {
    test("draws the ⋯ button's own icon and the search shortcut in their places", () => {
        render(<Page takesFocus text={`Press ${MORE} or ${SEARCH_KEY} here.`} />);

        expect(screen.getByRole('img', { name: 'More' }).closest('p')?.textContent).toBe('Press  or Ctrl K here.');
    });
});

describe('motion', () => {
    test('glides in once, then nudges twice at most', () => {
        setMedia(DEVICE_REDUCES_MOTION, false);
        render(<Page />);
        setInSight(false);
        setInSight(true);

        expect(played).toEqual([
            // From the middle, and out of nothing.
            { on: 'hint-bubble', delay: 0 },
            { on: 'hint-bubble', delay: 0 },
            { on: 'hint-ring', delay: 260 },
            { on: 'hint-ring', delay: 6000 },
            { on: 'hint-ring', delay: 12_000 },
        ]);
    });

    test('has none under reduced motion', () => {
        render(<Page takesFocus />);

        expect(played).toEqual([]);
    });
});
