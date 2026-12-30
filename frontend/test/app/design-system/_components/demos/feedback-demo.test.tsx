// The two messages with a timer wait for their button: shown on load, they would be gone before anyone scrolls to them.

import { withDom } from '../../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { ToastDemo } from '../../../../../src/app/design-system/_components/demos/feedback-demo';
import { SignedOutToastDemo } from '../../../../../src/app/design-system/_components/demos/guest-states-demo';

withDom();

test.each([
    ['Marked as read', 'Mark All Read', <ToastDemo key="done" />],
    ['Signed out', 'Show the Message', <SignedOutToastDemo key="out" />],
])('“%s” shows once %s is pressed', (lead, button, demo) => {
    render(demo);
    expect(screen.queryByText(lead)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(screen.getByText(lead)).toBeTruthy();
});
