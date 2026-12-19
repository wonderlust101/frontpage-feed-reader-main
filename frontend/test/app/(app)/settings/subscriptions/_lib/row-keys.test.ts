// Arrow keys over the Settings rows: the column holds across rows of different widths, and empty rows are passed over.

import { describe, expect, test } from 'bun:test';
import { rowKeyTarget } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/row-keys';

const WIDTHS = [3, 0, 2, 3];
const controlsIn = (row: number) => WIDTHS[row] ?? 0;
const move = (key: string, row: number, column: number) => rowKeyTarget(key, { row, column }, WIDTHS.length, controlsIn);

describe('rowKeyTarget', () => {
    test('down and up keep the column, clamped to a narrower row, and skip a row with nothing on screen', () => {
        expect(move('ArrowDown', 0, 2)).toEqual({ row: 2, column: 1 });
        expect(move('ArrowUp', 2, 1)).toEqual({ row: 0, column: 1 });
    });

    test('left and right stay within the row and stop at its ends', () => {
        expect(move('ArrowRight', 0, 1)).toEqual({ row: 0, column: 2 });
        expect(move('ArrowRight', 0, 2)).toBeNull();
        expect(move('ArrowLeft', 0, 0)).toBeNull();
    });

    test('Home and End reach the first and last rows; the edges and other keys do nothing', () => {
        expect(move('Home', 3, 2)).toEqual({ row: 0, column: 2 });
        expect(move('End', 0, 0)).toEqual({ row: 3, column: 0 });
        expect(move('ArrowDown', 3, 0)).toBeNull();
        expect(move('End', 3, 0)).toBeNull();
        expect(move('Enter', 0, 0)).toBeNull();
    });
});
