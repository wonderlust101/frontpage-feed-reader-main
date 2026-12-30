// A guest's category colors, kept on the device: a pick shows even where the browser can't save it.

import { withDom } from '../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { CATEGORY_FIELDS_KEY } from '../../../../src/features/categories/category-field-vars';
import { useCategoryFields } from '../../../../src/features/categories/hooks/use-category-fields';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

withDom();

beforeEach(() => localStorage.setItem(CATEGORY_FIELDS_KEY, JSON.stringify({ design: 'sky' })));

afterEach(() => {
    restoreGlobals();
    localStorage.clear();
});

test('a color picked with the storage full shows, and the next one that fits is saved', () => {
    const { result } = renderHook(() => useCategoryFields(['design']));
    const color = () => result.current[0].design.id;

    expect(color()).toBe('sky');

    // Full: what it holds can be read, and nothing more fits.
    const saved = localStorage.getItem(CATEGORY_FIELDS_KEY);

    setGlobal('localStorage', {
        getItem: () => saved,
        setItem: () => {
            throw new DOMException('full', 'QuotaExceededError');
        },
    });
    act(() => result.current[1]('design', 'coral'));
    expect(color()).toBe('coral');
    restoreGlobals();

    act(() => result.current[1]('design', 'leaf'));
    expect(color()).toBe('leaf');
    expect(JSON.parse(localStorage.getItem(CATEGORY_FIELDS_KEY) ?? '{}')).toEqual({ design: 'leaf' });
});
