// FieldPicker as a menu waits for Enter, Space or a pointer's pick, so arrowing past colours saves none; in a form
// (`saves="on-change"`) the checked swatch is the value at once. Enter never submits a form around it.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { FieldPicker } from '../../../../src/features/categories/components/field-picker';

withDom();

function picker(saves?: 'on-pick' | 'on-change') {
    const onChange = mock(() => {});

    render(
        <form>
            <FieldPicker name="color" legend="Music" value="coral" onChange={onChange} saves={saves} />
        </form>,
    );

    return { onChange };
}

// What an arrow key does in a browser: the next radio takes the focus and a click, while the key is down.
function arrowTo(name: string) {
    fireEvent.keyDown(screen.getByRole('radio', { checked: true }), { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('radio', { name }));
    fireEvent.keyUp(screen.getByRole('radio', { name }), { key: 'ArrowRight' });
}

describe('FieldPicker', () => {
    test('as a menu, arrowing to a colour doesn’t save it; Enter does', () => {
        const { onChange } = picker();

        arrowTo('Leaf');
        expect(onChange).not.toHaveBeenCalled();

        fireEvent.keyDown(screen.getByRole('radio', { name: 'Leaf' }), { key: 'Enter' });
        expect(onChange).toHaveBeenCalledWith('leaf');
    });

    // Voice control and screen readers press a control with a click alone: no pointer, no key.
    test('as a menu, a click from any tool saves, after an arrow key too', () => {
        const { onChange } = picker();

        fireEvent.click(screen.getByRole('radio', { name: 'Sky' }));
        expect(onChange).toHaveBeenCalledWith('sky');

        arrowTo('Leaf');
        fireEvent.click(screen.getByRole('radio', { name: 'Leaf' }));
        expect(onChange).toHaveBeenLastCalledWith('leaf');
    });

    test('in a form, arrowing to a colour is the choice', () => {
        const { onChange } = picker('on-change');

        arrowTo('Leaf');

        expect(onChange).toHaveBeenCalledWith('leaf');
        expect(screen.queryByText(/Enter saves it/)).toBeNull();
    });

    test('Enter on a swatch never submits the form around it', () => {
        picker('on-change');

        // fireEvent answers false when the event's default (here, the form's implicit submit) was prevented.
        expect(fireEvent.keyDown(screen.getByRole('radio', { name: 'Leaf' }), { key: 'Enter' })).toBe(false);
    });
});
