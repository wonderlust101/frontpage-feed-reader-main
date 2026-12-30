// Page 2 of the welcome: the strip of moods, the open mood's feeds, a category's box, and what a feed's sticker shows.

import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { MoodId } from '@frontpage/shared/catalogue';
import { describe, expect, mock, spyOn, test } from 'bun:test';
import { useState } from 'react';
import { FeedsPage } from '../../../../src/features/welcome/components/feeds-page';
import { NO_PICKS, toggleMood, type Picks } from '../../../../src/features/welcome/picks';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';
import { smallDiscover } from '../../../helpers/small-discover';
import { resetMedia, setMedia } from '../../../helpers/media';

withDom();

const TODAY = smallDiscover({
    changes: {
        'Science 1': { iconUrl: 'https://api.test/icon.webp' },
        'Science 5': { title: 'freeCodeCamp', isBusy: true },
    },
});

const pick = (...moods: MoodId[]) => moods.reduce(toggleMood, NO_PICKS);

function Page({ startingPicks, onChange, onOpened }: { startingPicks: Picks; onChange?: (picks: Picks) => void; onOpened?: (name: string) => void }) {
    const [picks, setPicks] = useState(startingPicks);

    function change(next: Picks) {
        setPicks(next);
        onChange?.(next);
    }

    return <FeedsPage categories={TODAY.categories} picks={picks} onChange={change} onOpened={onOpened ?? (() => {})} />;
}

const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(name) });

// The panels a keyboard can go into.
const reachable = () => [...document.querySelectorAll('[role="tabpanel"]')].filter((panel) => !panel.closest('[inert]')).map((panel) => panel.id);

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: nameIgnoringSpaces(name) });

const wholeCategory = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name} ?\\d+ of`) });

describe('how a feed works', () => {
    test('is told in three steps, and their drawings are not read out', () => {
        render(<Page startingPicks={pick('feed-me')} />);

        const steps = within(screen.getByRole('list', { name: 'How a feed works' })).getAllByRole('listitem');

        expect(steps.map((step) => step.textContent)).toEqual(['You follow a site’s feed', 'It posts something new', 'It’s on your front page']);
        expect(steps.every((step) => step.querySelector('svg')?.getAttribute('aria-hidden') === 'true')).toBe(true);
    });
});

describe('the strip of moods', () => {
    test('is a tab list with every picked mood, in the moods’ own order, each with how many of its feeds are on, seen and read out', () => {
        render(<Page startingPicks={pick('get-nerdy', 'feed-me')} />);

        expect(screen.getByRole('tablist', { name: 'Your moods' })).toBeTruthy();
        expect(screen.getAllByRole('tab').map((each) => [...each.children].slice(1).map((part) => part.textContent))).toEqual([
            ['Feed Me', '6 feeds picked', '6'],
            ['Let’s Get Nerdy', '9 feeds picked', '9'],
        ]);
        expect(screen.getByRole('tab', { name: 'Feed Me 6 feeds picked' })).toBeTruthy();
        expect(tab('Feed Me').getAttribute('aria-selected')).toBe('true');
        expect(tab('Nerdy').getAttribute('aria-selected')).toBe('false');
    });

    test('is not there with one mood picked, whose feeds are named by it', () => {
        render(<Page startingPicks={pick('teach-me')} />);

        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.queryByRole('tab')).toBeNull();
        expect(screen.getByRole('region', { name: 'Teach Me Something' })).toBeTruthy();
    });

    test('opening a mood shows only its feeds to the keyboard, and says so', () => {
        const onOpened = mock<(name: string) => void>(() => {});

        render(<Page startingPicks={pick('feed-me', 'teach-me')} onOpened={onOpened} />);
        expect(reachable()).toEqual([tab('Feed Me').getAttribute('aria-controls')!]);

        fireEvent.click(tab('Teach Me'));

        expect(reachable()).toEqual([tab('Teach Me').getAttribute('aria-controls')!]);
        expect(onOpened.mock.calls).toEqual([['Teach Me Something']]);

        // Already open: nothing to say.
        fireEvent.click(tab('Teach Me'));
        expect(onOpened).toHaveBeenCalledTimes(1);
    });

    test('is one stop for Tab, and the arrow keys, Home and End go through it', () => {
        render(<Page startingPicks={pick('feed-me', 'teach-me', 'get-nerdy')} />);

        const stops = () => screen.getAllByRole('tab').map((each) => each.tabIndex);

        expect(stops()).toEqual([0, -1, -1]);

        for (const [key, name] of [['ArrowRight', 'Teach Me'], ['End', 'Nerdy'], ['ArrowRight', 'Feed Me'], ['ArrowLeft', 'Nerdy'], ['Home', 'Feed Me']] as const) {
            fireEvent.keyDown(document.activeElement?.getAttribute('role') === 'tab' ? document.activeElement : tab('Feed Me'), { key });

            expect(document.activeElement === tab(name)).toBe(true);
            expect(tab(name).getAttribute('aria-selected')).toBe('true');
        }
    });

    // Alt+← is the browser's Back, which leads from this page to the moods.
    test.each(['altKey', 'ctrlKey', 'metaKey'])('an arrow with %s is left to the browser', (key) => {
        render(<Page startingPicks={pick('feed-me', 'teach-me')} />);

        expect(fireEvent.keyDown(tab('Feed Me'), { key: 'ArrowRight', [key]: true })).toBe(true);
        expect(tab('Feed Me').getAttribute('aria-selected')).toBe('true');
    });

    test('a press presses the opened stickers on; the keyboard and reduced motion open it as it is', () => {
        const animate = spyOn(HTMLElement.prototype, 'animate');

        render(<Page startingPicks={pick('feed-me', 'teach-me')} />);
        fireEvent.click(tab('Teach Me'), { detail: 1 });
        // Science's three and Culture's.
        expect(animate).toHaveBeenCalledTimes(6);

        fireEvent.keyDown(tab('Teach Me'), { key: 'Home' });
        expect(animate).toHaveBeenCalledTimes(6);

        setMedia(DEVICE_REDUCES_MOTION, true);
        fireEvent.click(tab('Teach Me'), { detail: 1 });
        expect(animate).toHaveBeenCalledTimes(6);

        resetMedia();
        animate.mockRestore();
    });

    test('the sheet ends with the next mood, which opens it, and the last one has none', () => {
        render(<Page startingPicks={pick('feed-me', 'teach-me')} />);
        fireEvent.click(screen.getByRole('button', { name: 'Next: Teach Me Something' }));

        expect(tab('Teach Me').getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement === tab('Teach Me')).toBe(true);
        expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
    });
});

describe('a category', () => {
    test('its box is a dash with some feeds on, a check with all, and empty with none', () => {
        render(<Page startingPicks={pick('teach-me')} />);

        const whole = () => wholeCategory('Science');

        expect(whole().closest('label')!.textContent).toBe('Science3 of 5');
        expect([whole().checked, whole().indeterminate]).toEqual([true, true]);

        fireEvent.click(box('Science 4'));
        fireEvent.click(box('freeCodeCamp Posts a Lot'));
        expect([whole().checked, whole().indeterminate]).toEqual([true, false]);
        expect(whole().closest('label')!.textContent).toBe('Science5 of 5');

        fireEvent.click(whole());
        expect([whole().checked, whole().indeterminate]).toEqual([false, false]);
        expect(whole().closest('label')!.textContent).toBe('Science0 of 5');
        expect(box('Science 1').checked).toBe(false);
    });

    test('off and on again brings back the feeds that were on', () => {
        render(<Page startingPicks={pick('teach-me')} />);
        fireEvent.click(box('Science 2'));
        fireEvent.click(wholeCategory('Science'));
        fireEvent.click(wholeCategory('Science'));

        expect(['Science 1', 'Science 2', 'Science 3', 'Science 4'].map((name) => box(name).checked)).toEqual([true, false, true, false]);
    });

    test('its three starting feeds stand apart from the others', () => {
        render(<Page startingPicks={pick('teach-me')} />);

        const names = (list: string) => within(screen.getByRole('list', { name: list })).getAllByRole('listitem').map((item) => item.textContent);

        expect(names('Start with these in Science')).toEqual(['SScience 1', 'SScience 2', 'SScience 3']);
        expect(names('More in Science')).toEqual(['SScience 4', 'FfreeCodeCamp Posts a Lot']);
    });
});

describe('a feed', () => {
    test('shows its icon, or its first letter without one, neither read out', () => {
        render(<Page startingPicks={pick('teach-me')} />);

        const face = (name: string) => box(name).closest('label')!.querySelector('[aria-hidden="true"]')!;

        expect(face('Science 1').querySelector('img')!.getAttribute('src')).toBe('https://api.test/icon.webp');
        expect(face('Science 2').querySelector('img')).toBeNull();
        expect(face('Science 2').textContent).toBe('S');
        expect(screen.queryAllByRole('img')).toEqual([]);
    });

    test('an icon that fails gives way to the letter', () => {
        render(<Page startingPicks={pick('teach-me')} />);

        // happy-dom loads no images, so this one has failed already.
        const icon = box('Science 1').closest('label')!.querySelector('img')!;

        expect(icon.className).toContain('invisible');
        expect(icon.previousElementSibling!.textContent).toBe('S');
        expect(icon.previousElementSibling!.className).not.toContain('invisible');
    });
});
