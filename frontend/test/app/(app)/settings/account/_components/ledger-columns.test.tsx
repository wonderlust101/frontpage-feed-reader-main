// The Account page's two columns: which rows go in which, in the order Tab follows, loaded or still loading.

import { withDom } from '../../../../../helpers/dom';
import { renderAccountPage } from '../../../../../helpers/account-page';
import { AccountSkeleton } from '../../../../../../src/app/(app)/settings/account/_components/account-skeleton';
import { cleanup, render } from '@testing-library/react';
import { expect, test } from 'bun:test';

withDom();

// Each column's row names, in document order.
function columns() {
    return [...document.querySelectorAll('.ledger-columns > .ledger-box > .ledger')].map((list) => [...list.querySelectorAll('h2')].map((heading) => heading.textContent));
}

test('Name, Email and Password are in the first column, Devices and then Delete account in the second', () => {
    renderAccountPage();

    expect(columns()).toEqual([['Name', 'Email', 'Password'], ['Devices', 'Delete account']]);
});

test('the loading shape has the same columns, unread by a screen reader', () => {
    const { container } = render(<AccountSkeleton />);

    expect(columns()).toEqual([['Name', 'Email', 'Password'], ['Devices', 'Delete account']]);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
});

test('the loading shape holds a button’s place where each row’s button comes, so nothing moves as the page loads', () => {
    renderAccountPage();

    const loaded = lastWords();

    cleanup();
    render(<AccountSkeleton />);

    expect(loaded).toEqual(['Edit Name', 'Change Email', 'Change Password']);
    expect(lastWords()).toEqual(loaded);
});

// What each row of the first column ends with.
function lastWords() {
    return [...document.querySelectorAll('.ledger-columns > :first-child .ledger-row')].map((ledgerRow) => ledgerRow.lastElementChild?.textContent);
}
