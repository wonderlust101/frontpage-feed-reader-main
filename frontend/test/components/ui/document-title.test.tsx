// DocumentTitle: sets the tab title while mounted and puts the page's back on unmount, unless something else (the next
// page after a soft navigation) has retitled the tab since.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { DocumentTitle } from '../../../src/components/ui/document-title';

withDom();

beforeEach(() => {
    document.title = 'Page · Frontpage';
});

describe('DocumentTitle', () => {
    test('sets the title and restores the page title on unmount', () => {
        const { unmount } = render(<DocumentTitle title="Check Your Inbox" />);

        expect(document.title).toBe('Check Your Inbox · Frontpage');

        unmount();

        expect(document.title).toBe('Page · Frontpage');
    });

    test('leaves a title someone else set after it', () => {
        const { unmount } = render(<DocumentTitle title="Check Your Inbox" />);

        document.title = 'Sign in · Frontpage';
        unmount();

        expect(document.title).toBe('Sign in · Frontpage');
    });

    test('a new title, then unmount, restores the page title', () => {
        const { rerender, unmount } = render(<DocumentTitle title="A" />);

        rerender(<DocumentTitle title="B" />);

        expect(document.title).toBe('B · Frontpage');

        unmount();

        expect(document.title).toBe('Page · Frontpage');
    });
});
