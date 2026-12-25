// SizeStepper: − and + move one step along the five sizes; at either end the button stays focusable but does nothing.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { SizeStepper } from '../../../../src/features/preferences/components/size-stepper';

withDom();

const IDS = { labelId: 'size-name', helpId: 'size-help' };

function Labelled({ value, onChange }: { value: '90' | 'auto' | '200'; onChange: (value: string) => void }) {
    return (
        <>
            <h3 id="size-name">Text size</h3>
            <SizeStepper value={value} onChange={onChange} ids={IDS} />
        </>
    );
}

describe('SizeStepper', () => {
    test('a group named Text size showing the current size; − and + step down and up', () => {
        const onChange = mock();

        render(<Labelled value="auto" onChange={onChange} />);

        expect(screen.getByRole('group', { name: 'Text size' })).toBeDefined();
        expect(screen.getByRole('status').textContent).toBe('100%');

        fireEvent.click(screen.getByRole('button', { name: 'Smaller Text' }));
        fireEvent.click(screen.getByRole('button', { name: 'Larger Text' }));

        expect(onChange.mock.calls).toEqual([['90'], ['125']]);
    });

    test('at either end its button is aria-disabled and does nothing', () => {
        const onChange = mock();
        const { unmount } = render(<Labelled value="90" onChange={onChange} />);

        const smaller = screen.getByRole('button', { name: 'Smaller Text' });

        expect(smaller.getAttribute('aria-disabled')).toBe('true');
        fireEvent.click(smaller);
        unmount();

        render(<Labelled value="200" onChange={onChange} />);
        fireEvent.click(screen.getByRole('button', { name: 'Larger Text' }));

        expect(onChange).not.toHaveBeenCalled();
    });

    test('the size is a live region unless the caller says it already', () => {
        const { unmount } = render(<Labelled value="auto" onChange={() => {}} />);

        expect(screen.getByRole('status').getAttribute('aria-live')).toBeNull();
        unmount();

        render(
            <>
                <h3 id="size-name">Text size</h3>
                <SizeStepper value="auto" onChange={() => {}} ids={IDS} isSaidElsewhere />
            </>,
        );
        expect(screen.getByRole('status').getAttribute('aria-live')).toBe('off');
    });
});
