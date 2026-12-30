// TryAgainButton and TryAgainNote with useTryAgain: busy but never disabled, and only tries that failed are counted.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { MIN_BUSY_MS } from '@/lib/min-busy';
import { TryAgainButton, TryAgainNote } from '@/components/feedback/try-again';
import { withDom } from '../../helpers/dom';

let settle: () => void = () => {};
let tries = 0;

// A read that ends when the test says so.
function held() {
    tries += 1;

    return new Promise<void>((resolve) => {
        settle = resolve;
    });
}

function Retry({ hasFailed = true }: { hasFailed?: boolean }) {
    const { state, run } = useTryAgain(hasFailed);

    return (
        <>
            <TryAgainButton isBusy={state.isBusy} onTryAgain={() => run(held)} />
            <TryAgainNote state={state} />
        </>
    );
}

async function failOnce() {
    fireEvent.click(screen.getByRole('button'));
    await act(async () => {
        settle();
        await new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20));
    });
}

describe('trying again', () => {
    withDom();

    test('is busy but never disabled, and a second click while it runs does nothing', async () => {
        tries = 0;
        render(<Retry />);

        const button = screen.getByRole('button', { name: 'Try Again' });

        fireEvent.click(button);
        expect(screen.getByRole('button', { name: 'Trying…' }) === button).toBe(true);
        expect(button.getAttribute('aria-busy')).toBe('true');
        expect(button.hasAttribute('disabled')).toBe(false);

        fireEvent.click(button);
        await act(async () => {
            settle();
            await new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20));
        });

        expect(tries).toBe(1);
        expect(button.getAttribute('aria-busy')).toBeNull();
        expect(screen.getByRole('status').textContent).toMatch(/^Still a no-show\. We tried again at .+\.$/);
    });

    test('says nothing until a try has failed, then counts them, and keeps its words while the next one runs', async () => {
        render(<Retry />);
        expect(screen.getByRole('status').textContent).toBe('');

        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('status').textContent).toBe('');
        await act(async () => {
            settle();
            await new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20));
        });

        await failOnce();
        await failOnce();
        expect(screen.getByRole('status').textContent).toBe('Still a no-show after 3 tries. Give it a few minutes.');

        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('status').textContent).toContain('3 tries');
        await act(async () => {
            settle();
            await new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20));
        });
    });

    test('starts over once the read has worked, so a later error isn’t blamed for old tries', async () => {
        const { rerender } = render(<Retry />);

        await failOnce();
        rerender(<Retry hasFailed={false} />);
        rerender(<Retry />);

        expect(screen.getByRole('status').textContent).toBe('');
    });
});
