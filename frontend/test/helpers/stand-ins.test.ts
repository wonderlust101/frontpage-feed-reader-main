// The test DOM's stand-ins: the Popover API happy-dom lacks, and media queries a test can switch (setMedia).

import './popover';
import { afterEach, describe, expect, test } from 'bun:test';
import { resetMedia, setMedia } from './media';

afterEach(() => {
    resetMedia();
    document.body.replaceChildren();
});

describe('popover stand-in', () => {
    test('a popovertarget button opens and closes its popover, with toggle events, and :popover-open follows', () => {
        const panel = document.createElement('div');
        const button = document.createElement('button');
        const states: string[] = [];

        panel.id = 'panel';
        panel.setAttribute('popover', 'auto');
        button.setAttribute('popovertarget', 'panel');
        panel.addEventListener('toggle', (event) => states.push((event as Event & { newState: string }).newState));
        document.body.append(button, panel);

        button.click();
        expect(panel.matches(':popover-open')).toBe(true);
        expect(document.querySelectorAll(':popover-open')).toHaveLength(1);

        button.click();
        expect(panel.matches(':popover-open')).toBe(false);
        expect(states).toEqual(['open', 'closed']);
    });

    test('showPopover and hidePopover change nothing when already so', () => {
        const panel = document.createElement('div');
        let toggles = 0;

        panel.addEventListener('toggle', () => (toggles += 1));
        panel.showPopover();
        panel.showPopover();
        panel.hidePopover();
        panel.hidePopover();
        expect(toggles).toBe(2);
    });
});

describe('media stand-in', () => {
    test('an unset query answers as happy-dom does; a set one answers as set, and says it changed', () => {
        const list = matchMedia('(pointer: coarse)');
        let changes = 0;

        list.addEventListener('change', () => (changes += 1));
        expect(list.matches).toBe(false);
        expect(matchMedia('(min-width: 1px)').matches).toBe(true);

        setMedia('(pointer: coarse)', true);
        expect(list.matches).toBe(true);
        expect(matchMedia('(pointer: coarse)')).toBe(list);

        resetMedia();
        expect(list.matches).toBe(false);
        expect(changes).toBe(2);
    });
});
