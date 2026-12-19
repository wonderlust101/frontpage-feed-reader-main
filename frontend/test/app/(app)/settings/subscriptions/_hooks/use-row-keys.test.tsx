// useRowKeys through the DOM: Settings' rows are one Tab stop, the arrow keys move focus between rows and controls,
// and the stop follows focus, survives rows coming and going, and moves when its control leaves the screen. The moves
// themselves are rowKeyTarget's, tested on their own.

import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, spyOn, test } from 'bun:test';
import { ROW_KEYS_HINT_ID, useRowKeys } from '../../../../../../src/app/(app)/settings/subscriptions/_hooks/use-row-keys';

withDom();

const HIDDEN = { display: 'none' };

// Each row: a box, a select and "⋯". Row c's controls are hidden, as a phone hides a column; `renaming` swaps a row's
// "⋯" for a rename form.
function Rows({ keys, renaming = null }: { keys: string[]; renaming?: string | null }) {
    const ref = useRowKeys<HTMLTableSectionElement>();

    return (
        <table>
            <tbody ref={ref}>
                {keys.map((key) => {
                    const style = key === 'c' ? HIDDEN : undefined;

                    return (
                        <tr key={key} data-row-key={key}>
                            <td>
                                <input type="checkbox" aria-label={`Select ${key}`} style={style} />
                            </td>
                            <td>
                                <select aria-label={`Category of ${key}`} style={style}>
                                    <option>Design</option>
                                </select>
                            </td>
                            <td>
                                {renaming === key ? (
                                    <form>
                                        <input aria-label="Name" />
                                        <button type="submit">Save</button>
                                    </form>
                                ) : (
                                    <button type="button" style={style}>
                                        Actions for {key}
                                    </button>
                                )}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function box(key: string): HTMLElement {
    return screen.getByRole('checkbox', { name: `Select ${key}` });
}

function select(key: string): HTMLElement {
    return screen.getByRole('combobox', { name: `Category of ${key}` });
}

function actions(key: string): HTMLElement {
    return screen.getByRole('button', { name: `Actions for ${key}` });
}

function tabStops(): Element[] {
    return Array.from(document.querySelectorAll('tbody input, tbody select, tbody button')).filter((control) => control.getAttribute('tabindex') !== '-1');
}

function press(key: string, init: KeyboardEventInit = {}): boolean {
    return fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });
}

describe('useRowKeys', () => {
    test('the rows are one Tab stop: the first row’s first control', () => {
        render(<Rows keys={['a', 'b', 'c', 'd']} />);

        expect(tabStops()).toEqual([box('a')]);
    });

    test('↓ keeps the column and passes over a row with nothing on screen; → and ← move within a row', () => {
        render(<Rows keys={['a', 'b', 'c', 'd']} />);
        act(() => select('a').focus());

        expect(press('ArrowDown')).toBe(false);
        expect(document.activeElement).toBe(select('b'));
        press('ArrowDown');
        expect(document.activeElement).toBe(select('d'));
        press('ArrowRight');
        expect(document.activeElement).toBe(actions('d'));
        press('ArrowLeft');
        press('ArrowLeft');
        expect(document.activeElement).toBe(box('d'));
        press('Home');
        expect(document.activeElement).toBe(box('a'));
    });

    test('the control last focused becomes the stop', () => {
        render(<Rows keys={['a', 'b']} />);
        act(() => actions('b').focus());

        expect(tabStops()).toEqual([actions('b')]);
    });

    test('a row added later is quieted, and the stop stays where it was', async () => {
        const { rerender } = render(<Rows keys={['a', 'b']} />);

        rerender(<Rows keys={['a', 'b', 'e']} />);

        await waitFor(() => expect(box('e').getAttribute('tabindex')).toBe('-1'));
        expect(tabStops()).toEqual([box('a')]);
    });

    test('when the stop’s row goes, the first row’s first control takes over', async () => {
        const { rerender } = render(<Rows keys={['a', 'b']} />);

        act(() => actions('b').focus());
        rerender(<Rows keys={['a']} />);

        await waitFor(() => expect(tabStops()).toEqual([box('a')]));
    });

    test('when the stop leaves the screen on a resize, the next control on screen takes over', () => {
        render(<Rows keys={['a', 'b']} />);

        box('a').style.display = 'none';
        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(tabStops()).toEqual([select('a')]);
    });

    test('a rename form in a row keeps its own Tab order and its keys', () => {
        render(<Rows keys={['a', 'b']} renaming="b" />);

        const save = screen.getByRole('button', { name: 'Save' });

        expect(save.getAttribute('tabindex')).toBeNull();
        act(() => save.focus());
        expect(press('ArrowDown')).toBe(true);
        expect(document.activeElement).toBe(save);
        expect(box('a').getAttribute('tabindex')).toBe('0');
    });

    test('arrows with Shift, Alt, Ctrl or ⌘ are left alone', () => {
        render(<Rows keys={['a', 'b']} />);
        act(() => select('a').focus());

        for (const modifier of ['shiftKey', 'altKey', 'ctrlKey', 'metaKey'])
            expect(press('ArrowDown', { [modifier]: true })).toBe(true);

        expect(document.activeElement).toBe(select('a'));
    });

    test('the stop carries the arrow-key hint, and hands it on with the stop', () => {
        render(<Rows keys={['a', 'b']} />);

        expect(box('a').getAttribute('aria-describedby')).toBe(ROW_KEYS_HINT_ID);
        act(() => actions('b').focus());
        expect([box('a').hasAttribute('aria-describedby'), actions('b').getAttribute('aria-describedby')]).toEqual([false, ROW_KEYS_HINT_ID]);
    });

    test('an arrow key brings the row it lands on into view, clear of the sticky header (its scroll margin)', () => {
        const scroll = spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});

        render(<Rows keys={['a', 'b']} />);
        act(() => select('a').focus());
        press('ArrowDown');

        expect(scroll.mock.contexts.at(-1)).toBe(document.querySelector('[data-row-key="b"]'));
        expect(scroll).toHaveBeenLastCalledWith({ block: 'nearest' });
        scroll.mockRestore();
    });

    test('entering select mode moves the stop to its row\'s box', async () => {
        const { container } = render(
            <div data-selecting="false">
                <Rows keys={['a', 'b']} />
            </div>,
        );

        act(() => actions('b').focus());
        container.querySelector('[data-selecting]')!.setAttribute('data-selecting', 'true');

        await waitFor(() => expect(tabStops()).toEqual([box('b')]));
    });
});
