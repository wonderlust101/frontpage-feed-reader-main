// Today's date on the landing: room for it in the prerendered page, then the visitor's own day.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { Today } from '../../../../src/app/(marketing)/_components/today';

withDom();

beforeEach(() => setSystemTime(new Date(2026, 11, 25, 9)));

afterEach(() => setSystemTime());

describe('Today', () => {
    test('says no date on the server, which can’t know the visitor’s, but keeps its line', () => {
        expect(renderToString(<Today format="long" />)).toBe('\u00a0');
    });

    test('says the visitor’s day in full', () => {
        render(<Today format="long" />);

        expect(screen.getByText('Friday, December 25')).toBeTruthy();
    });

    test('shortens the month in a list’s day heading', () => {
        render(<Today format="short" />);

        expect(screen.getByText('Friday, Dec 25')).toBeTruthy();
    });
});
