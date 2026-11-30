// categoryErrorMessage: one line of copy for every way a category request can fail; isNameProblem: whose fault it is.

import { MAX_CATEGORIES, MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { categoryErrorMessage, isNameProblem } from '../../../src/features/categories/category-errors';

describe('categoryErrorMessage', () => {
    test('blames the connection only when the browser is offline', () => {
        expect(categoryErrorMessage({ status: 0, retryable: true, offline: true })).toContain("You're offline");
        expect(categoryErrorMessage({ status: 0, retryable: true })).toContain("Can't reach Frontpage");
    });

    test('names a taken name', () => {
        expect(categoryErrorMessage({ status: 409, code: 'category_name_taken', retryable: false })).toBe('You already have a category with this name.');
    });

    test('names the category limit', () => {
        expect(categoryErrorMessage({ status: 409, code: 'category_limit_reached', retryable: false })).toContain(String(MAX_CATEGORIES));
    });

    test('says a restored category can no longer come back', () => {
        expect(categoryErrorMessage({ status: 409, code: 'category_exists', retryable: false })).toBe("This category can't be brought back any more.");
    });

    test('says the category is gone', () => {
        expect(categoryErrorMessage({ status: 404, code: 'category_not_found', retryable: false })).toBe('This category was deleted, maybe in another tab.');
    });

    test('names the length limit for a bad name', () => {
        expect(categoryErrorMessage({ status: 400, code: 'bad_request', retryable: false })).toContain(String(MAX_CATEGORY_NAME_LENGTH));
    });

    test('falls back to a general message for server errors and unknown codes', () => {
        const fallback = 'Something went wrong on our end. Try again in a moment.';

        expect(categoryErrorMessage({ status: 500, code: 'internal_error', retryable: true })).toBe(fallback);
        expect(categoryErrorMessage({ status: 418, retryable: false })).toBe(fallback);
    });
});

describe('isNameProblem', () => {
    test('a taken or malformed name is the name’s own problem', () => {
        expect(isNameProblem({ status: 409, code: 'category_name_taken', retryable: false })).toBe(true);
        expect(isNameProblem({ status: 400, code: 'bad_request', retryable: false })).toBe(true);
    });

    test('the server, the connection and the limit are not', () => {
        expect(isNameProblem({ status: 500, retryable: true })).toBe(false);
        expect(isNameProblem({ status: 0, retryable: true, offline: true })).toBe(false);
        expect(isNameProblem({ status: 409, code: 'category_limit_reached', retryable: false })).toBe(false);
    });
});
