// Where a carried feed lands: the category row under the pointer, but not one the phone drawer's strips are drawn over.

import { withDom } from '../../../helpers/dom';
import type { ClientRect, CollisionDetection, DroppableContainer } from '@dnd-kit/core';
import { afterEach, describe, expect, test } from 'bun:test';
import { detect, type RowData } from '../../../../src/components/app-shell/arrange/collision';
import { readerCategoryHref, readerFeedHref } from '../../../../src/lib/routes';

withDom();

const { elementFromPoint } = document;

afterEach(() => {
    document.elementFromPoint = elementFromPoint;
    document.body.innerHTML = '';
});

const FEED: RowData = { group: 'feeds', row: { href: readerFeedHref('css'), name: 'CSS-Tricks', color: '', tile: 'C' }, accepts: false, from: readerCategoryHref('design') };
const FILM: RowData = { group: 'categories', row: { href: readerCategoryHref('film'), name: 'Film', color: '' }, accepts: true };

// Film's row from 100 to 140, the pointer on it, and `onTop` what the screen shows there.
function landing(onTop: Element) {
    const rect: ClientRect = { top: 100, bottom: 140, left: 0, right: 300, width: 300, height: 40 };
    const container = { id: 'film', data: { current: FILM } } as unknown as DroppableContainer;

    document.elementFromPoint = () => onTop;

    return detect({
        active: { data: { current: FEED } },
        collisionRect: rect,
        droppableRects: new Map([['film', rect]]),
        droppableContainers: [container],
        pointerCoordinates: { x: 50, y: 120 },
    } as unknown as Parameters<CollisionDetection>[0]).map((collision) => collision.id);
}

describe('detect, with a feed', () => {
    test('lands on the category under the pointer', () => {
        document.body.innerHTML = '<nav><a>Film</a></nav>';

        expect(landing(document.querySelector('a')!)).toEqual(['film']);
    });

    test('lands nowhere while a strip of the drawer covers the row', () => {
        document.body.innerHTML = '<div data-over-list><button>Account</button></div>';

        expect(landing(document.querySelector('button')!)).toEqual([]);
    });
});
