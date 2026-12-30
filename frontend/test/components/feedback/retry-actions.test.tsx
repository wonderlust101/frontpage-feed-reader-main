// Try again on an error page: busy for at least a moment and until a new error or the page arrives, "still not working"
// after a failed retry (counting repeats), focus kept on a fresh page, one log per error, nothing of the error on screen.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, mock, setSystemTime, spyOn, test } from 'bun:test';
import { HiccupLine, RetryActions } from '../../../src/components/feedback/retry-actions';

withDom();

const logged = spyOn(console, 'error').mockImplementation(() => {});

// Every file shares the console.
afterAll(() => logged.mockRestore());

let page = 0;

// A click is remembered per address, so each test starts on an address of its own (the DOM setup's own afterEach
// sends every test back to /feed).
beforeEach(() => window.history.pushState({}, '', `/page-${++page}`));

afterEach(() => {
    logged.mockClear();
    setSystemTime();
});

// The failed line, once the busy label's minimum hold has passed.
async function failedLine(): Promise<string> {
    await waitFor(() => expect((screen.getByRole('status').textContent ?? '') !== '').toBe(true), { timeout: 2000 });

    return screen.getByRole('status').textContent ?? '';
}

function setUp(error: unknown = new Error('first')) {
    const retry = mock(() => {});
    const view = render(<RetryActions error={error} retry={retry} />);

    return { retry, view, button: screen.getByRole('button') };
}

describe('RetryActions', () => {
    test('offers Try again and retries on a click', () => {
        const { retry, button } = setUp();

        expect(button.getAttribute('aria-busy')).toBeNull();
        fireEvent.click(button);
        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('stays busy while the same error is on screen', () => {
        const error = new Error('first');
        const { retry, view, button } = setUp(error);

        fireEvent.click(button);
        view.rerender(<RetryActions error={error} retry={retry} />);
        fireEvent.click(button);

        expect(button.getAttribute('aria-busy')).toBe('true');
        // Still focusable (a disabled button would drop the focus), and a second click doesn't retry again.
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(retry).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status').textContent).toBe('');
    });

    test('a retry that fails at once still shows Trying… for a moment', () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        view.rerender(<RetryActions error={new Error('second')} retry={() => {}} />);

        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(screen.getByRole('status').textContent).toBe('');
    });

    test('a new error after a retry says it is still not working, and when', async () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        view.rerender(<RetryActions error={new Error('second')} retry={() => {}} />);

        expect(await failedLine()).toMatch(/^Still a no-show\. We tried again at .+\.$/);
        expect(button.getAttribute('aria-busy')).toBeNull();
    });

    test('a second failure counts the tries and says what to do', async () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        view.rerender(<RetryActions error={new Error('second')} retry={() => {}} />);
        await failedLine();
        fireEvent.click(button);
        view.rerender(<RetryActions error={new Error('third')} retry={() => {}} />);

        await waitFor(() => expect((screen.getByRole('status').textContent ?? '').includes('twice')).toBe(true), { timeout: 2000 });
        expect(screen.getByRole('status').textContent).toMatch(/^Still a no-show\. We’ve tried again twice, last at .+\. Give it a few minutes\.$/);
        // The page drawn after it no longer says to try again.
        expect(render(<HiccupLine />).container.textContent).toBe('That’s a hiccup on our side, and trying again isn’t helping yet.');
    });

    test('a fresh error page drawn after a failed retry says it is still not working, with the focus on Try again', async () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        button.blur();
        // Next's boundary throws the old page away and draws a new one in the same commit; a new key does the same.
        view.rerender(<RetryActions key="fresh" error={new Error('second')} retry={() => {}} />);

        expect((await failedLine()).startsWith('Still a no-show.')).toBe(true);
        expect(document.activeElement === screen.getByRole('button')).toBe(true);
    });

    test('an error on another address after a click starts idle', () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        window.history.pushState({}, '', '/somewhere-else');
        view.rerender(<RetryActions key="fresh" error={new Error('second')} retry={() => {}} />);

        expect(screen.getByRole('status').textContent).toBe('');
    });

    test('an error more than 30 seconds after the click starts idle', () => {
        const { view, button } = setUp();

        fireEvent.click(button);
        setSystemTime(new Date(Date.now() + 31_000));
        view.rerender(<RetryActions key="fresh" error={new Error('later')} retry={() => {}} />);

        expect(screen.getByRole('status').textContent).toBe('');
    });

    test('keeps the status line in place before anything fails', () => {
        const { view } = setUp();

        expect(screen.getByRole('status').textContent).toBe('');
        // The unseen sample keeps the line's room, so the sentence's arrival moves nothing.
        expect(view.container.querySelector('p[aria-hidden="true"]')?.textContent?.startsWith('Still a no-show.')).toBe(true);
    });

    test('never shows the error message, digest or stack', async () => {
        const error = Object.assign(new Error('db password=hunter2'), { digest: 'digest-4217' });
        const { view, button } = setUp(error);

        fireEvent.click(button);
        view.rerender(<RetryActions error={Object.assign(new Error('db password=hunter2'), { digest: 'digest-9001' })} retry={() => {}} />);
        await failedLine();

        const text = view.container.textContent ?? '';

        expect(text.includes('hunter2')).toBe(false);
        expect(text.includes('digest')).toBe(false);
        expect(text.includes('at Object')).toBe(false);
    });

    test('logs each error once', () => {
        const { view } = setUp();

        expect(logged).toHaveBeenCalledTimes(1);
        view.rerender(<RetryActions error={new Error('second')} retry={() => {}} />);
        expect(logged).toHaveBeenCalledTimes(2);
    });

    test('shows the way on beside Try again', () => {
        render(
            <RetryActions error={new Error('x')} retry={() => {}}>
                <a href="#all-items">Go to Front Page</a>
            </RetryActions>,
        );

        expect(screen.getByRole('link').textContent).toBe('Go to Front Page');
    });
});
