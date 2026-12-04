import { describe, expect, test } from 'bun:test';
import { deleteCategory, updateCategory, type Library } from '../../../../src/app/design-system/_data/demo-library';
import { found } from '../../../helpers/reader';

const LIBRARY: Library = {
    categories: [
        { id: 'frontend', name: 'Frontend', fieldId: 'coral', feeds: ['CSS-Tricks', 'web.dev'] },
        { id: 'design', name: 'Design', fieldId: 'sky', feeds: ['Sidebar.io'] },
    ],
    uncategorized: ['Hacker News Best'],
};

describe('updateCategory', () => {
    test('changes only the named category', () => {
        const updated = updateCategory(LIBRARY, 'design', { name: 'UX', fieldId: 'rose' });

        expect(updated.categories[1]).toEqual({ id: 'design', name: 'UX', fieldId: 'rose', feeds: ['Sidebar.io'] });
        expect(updated.categories[0]).toBe(LIBRARY.categories[0]);
    });
});

describe('deleteCategory', () => {
    test('moves its feeds to Uncategorized', () => {
        expect(deleteCategory(LIBRARY, 'frontend')).toEqual({
            categories: [found(LIBRARY.categories[1])],
            uncategorized: ['Hacker News Best', 'CSS-Tricks', 'web.dev'],
        });
    });

    test('leaves the library alone for an unknown id', () => {
        expect(deleteCategory(LIBRARY, 'nope')).toEqual(LIBRARY);
    });
});
