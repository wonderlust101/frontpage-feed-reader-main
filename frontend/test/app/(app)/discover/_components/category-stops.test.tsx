// The list beside Discover, and its capsules on a phone: where the reader is, has been, and follows something.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { CapsuleStrip } from '../../../../../src/app/(app)/discover/_components/capsule-strip';
import { CategoryStops } from '../../../../../src/app/(app)/discover/_components/category-stops';
import type { MoodStops } from '../../../../../src/app/(app)/discover/_lib/stops';
import { useDiscoverStore } from '../../../../../src/features/discover/discover-store';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../../helpers/reader';

withDom();

const MOODS: MoodStops[] = [
    { id: 'feed-me', name: 'Feed Me', color: 'red', categories: [{ id: 'food', name: 'Food', feedIds: ['f-1'] }, { id: 'health', name: 'Health', feedIds: ['f-2'] }] },
    { id: 'teach-me', name: 'Teach Me', color: 'aqua', categories: [{ id: 'science', name: 'Science', feedIds: ['f-3', 'f-nasa'] }] },
];

let api: ApiStub;
let store: ReturnType<typeof useDiscoverStore>;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    document.getElementById('science')?.remove();
    api.restore();
});

function Store() {
    const own = useDiscoverStore();

    useEffect(() => {
        store = own;
    });

    return null;
}

function show(List: typeof CategoryStops | typeof CapsuleStrip, followed: string[] = []) {
    const subscriptions = followed.map((id) => subscription(`s-${id}`, id, id, null));

    render(
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions }, preferences: PREFERENCES }}>
            <Store />
            <List moods={MOODS} />
        </ReaderScreen>,
    );
}

const link = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) });
const read = (...ids: string[]) => act(() => store.getState().actions.read(ids));

describe.each([['CategoryStops', CategoryStops], ['CapsuleStrip', CapsuleStrip]] as const)('%s', (_name, List) => {
    test('links to every category, none pressed on before the reader gets there', () => {
        show(List);

        expect(screen.getByRole('navigation', { name: 'Categories' })).toBeTruthy();
        expect(screen.getAllByRole('link').map((entry) => entry.getAttribute('href'))).toEqual(['#food', '#health', '#science']);
        expect(document.querySelectorAll('[data-pressed], [aria-current]').length).toBe(0);
    });

    test('marks the one being read, and leaves the skipped ones empty', () => {
        show(List);
        read('food');
        read('science');

        expect(link('Science').getAttribute('aria-current')).toBe('true');
        expect(link('Food').hasAttribute('aria-current')).toBe(false);
        expect([link('Food'), link('Health'), link('Science')].map((entry) => entry.hasAttribute('data-pressed'))).toEqual([true, false, true]);
    });

    test('marks both halves of a row, and tells a screen reader one', () => {
        show(List);
        read('health', 'science');

        expect([link('Food'), link('Health'), link('Science')].map((entry) => entry.hasAttribute('data-current'))).toEqual([false, true, true]);
        expect(document.querySelectorAll('[aria-current]').length).toBe(1);
    });

    test('checks a category where the reader follows something', () => {
        show(List, ['f-nasa']);

        expect(link('Science').textContent).toContain('Following');
        expect(document.querySelectorAll('.discover-check').length).toBe(1);
    });

    test('a press marks its goal at once and puts the focus on its name; a new tab is left to the browser', () => {
        const panel = document.createElement('section');

        panel.id = 'science';
        panel.className = 'discover-panel';
        panel.innerHTML = '<h3 tabindex="-1">Science</h3>';
        panel.scrollIntoView = () => {};
        document.body.append(panel);
        show(List);

        expect(fireEvent.click(link('Science'), { ctrlKey: true })).toBe(true);
        expect(store.getState().heldAt).toBeNull();

        let isLeftToBrowser = true;

        act(() => {
            isLeftToBrowser = fireEvent.click(link('Science'));
        });

        expect(isLeftToBrowser).toBe(false);
        expect(link('Science').getAttribute('aria-current')).toBe('true');
        expect(document.activeElement?.textContent).toBe('Science');
    });
});

describe('the line in CategoryStops', () => {
    // The stops whose way from the one before is drawn solid.
    const joined = () => [...document.querySelectorAll('li[data-joined]')].map((stop) => stop.textContent);

    test('joins the categories read one after the other, across moods too', () => {
        show(CategoryStops);
        read('food');
        read('health');
        read('science');

        expect(joined()).toEqual(['Health', 'Science']);
    });

    test('leaves out the way past a skipped one', () => {
        show(CategoryStops);
        read('food');
        read('science');

        expect(joined()).toEqual([]);
    });
});
