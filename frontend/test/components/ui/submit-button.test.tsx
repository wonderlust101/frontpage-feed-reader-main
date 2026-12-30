// SubmitButton at work: it keeps the focus, says it is busy, and lets nothing be sent twice.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, mock, test } from 'bun:test';
import { SubmitButton } from '../../../src/components/ui/submit-button';

withDom();

test('busy, it keeps the focus and sends nothing more', () => {
    const onSubmit = mock((event: { preventDefault: () => void }) => event.preventDefault());
    const form = (pending: boolean) => <form onSubmit={onSubmit}><SubmitButton pending={pending} pendingLabel="Signing In…">Sign In</SubmitButton></form>;
    const { rerender } = render(form(false));
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Sign In' });

    button.focus();
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(form(true));
    expect(button.disabled).toBe(false);
    expect(document.activeElement === button).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');

    // Enter in a field presses it as well.
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
});
