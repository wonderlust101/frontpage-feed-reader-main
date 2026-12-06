// AddFeedButton opens the reader's add-feed dialog (from the drawer, the drawer closes first; outside the reader's shell,
// nothing); Ctrl K's Add feed focuses the Search button first, for the dialog to return to.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { addFeedCommand, AddFeedButton, AddFeedContext, type AddFeedOptions } from '../../../../src/app/user/_components/add-feed';

withDom();

describe('AddFeedButton', () => {
    test('opens the dialog on the category it names, or the page’s own', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <AddFeedButton />
                <AddFeedButton categoryId="design" variant="secondary" />
                <AddFeedButton variant="icon" />
            </AddFeedContext>,
        );
        screen.getAllByRole('button', { name: 'Add feed' }).forEach((button) => fireEvent.click(button));

        // The phone header's icon is named too.
        expect(opened).toEqual([{ categoryId: undefined }, { categoryId: 'design' }, { categoryId: undefined }]);
    });

    test('in the drawer, the drawer closes before the dialog opens', () => {
        const drawerOpenWhenOpened: boolean[] = [];

        render(
            <AddFeedContext value={() => drawerOpenWhenOpened.push(document.querySelector('dialog')?.open ?? false)}>
                <dialog>
                    <AddFeedButton />
                </dialog>
            </AddFeedContext>,
        );
        document.querySelector('dialog')?.showModal();
        fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

        expect(drawerOpenWhenOpened).toEqual([false]);
    });

    test('Ctrl K’s Add feed puts focus on the Search button first, for the dialog to return to', () => {
        const focusedWhenOpened: (Element | null)[] = [];
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <button type="button" className="search-trigger">
                Search
            </button>,
        );
        addFeedCommand((options) => {
            focusedWhenOpened.push(document.activeElement);
            opened.push(options);
        }).run();

        expect(focusedWhenOpened).toEqual([screen.getByRole('button', { name: 'Search' })]);
        // No options: the page's own category and an empty address.
        expect(opened).toEqual([undefined]);
    });

    test('outside the reader’s shell it does nothing', () => {
        render(<AddFeedButton />);

        expect(() => fireEvent.click(screen.getByRole('button', { name: 'Add feed' }))).not.toThrow();
    });
});
