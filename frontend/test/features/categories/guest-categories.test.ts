import { describe, expect, test } from 'bun:test';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { categoryFieldById } from '../../../src/features/categories/fields';
import { GUEST_CATEGORIES, guestCategoryColor } from '../../../src/features/categories/guest-categories';
import { guestCategoryHref } from '../../../src/lib/routes';

describe('guestCategoryHref', () => {
    test("is the category's page under /guest/c/", () => {
        expect<string>(guestCategoryHref('programming')).toBe('/guest/c/programming');
    });

    test('gives every guest category its own href', () => {
        const hrefs = GUEST_CATEGORIES.map((category) => guestCategoryHref(category.id));

        expect(new Set(hrefs).size).toBe(GUEST_CATEGORIES.length);
    });
});

describe('guestCategoryColor', () => {
    test("is the guest's saved choice when there is one, else the preset's field", () => {
        expect(guestCategoryColor({ id: 'design', preset: 'sky' })).toBe('var(--category-design, var(--color-field-sky))');
    });
});

describe('GUEST_CATEGORIES', () => {
    test("has the catalogue's 16 categories in order", () => {
        expect(GUEST_CATEGORIES).toHaveLength(16);
        expect(GUEST_CATEGORIES.map((category) => category.id)).toEqual(CATALOGUE.map((category) => category.id));
    });

    test('every preset is a known field', () => {
        const unknown = CATALOGUE.filter((category) => categoryFieldById(category.preset) === undefined);

        expect(unknown).toEqual([]);
        expect<string[]>(GUEST_CATEGORIES.map((category) => category.preset)).toEqual(CATALOGUE.map((category) => category.preset));
    });

    test("sources are the catalogue's feed titles", () => {
        expect(GUEST_CATEGORIES.flatMap((category) => category.sources)).toEqual(CATALOGUE.flatMap((category) => category.feeds.map((feed) => feed.title)));
    });
});
