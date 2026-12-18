// Segments: a setting's few choices as one named radio group, its default marked (Default).

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { Segments } from '../../../../src/features/preferences/components/segments';

withDom();

describe('Segments', () => {
    test('one fieldset named by the full name, one radio per choice', () => {
        render(<Segments setting="spacing" value="auto" onChange={() => {}} />);

        expect(screen.getByRole('group', { name: 'Line spacing' }).tagName).toBe('FIELDSET');
        expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['tight', 'auto', 'loose']);
    });

    test('the default says (Default) in its name, and the value is checked', () => {
        render(<Segments setting="room" value="spacious" onChange={() => {}} />);

        expect(screen.getByRole('radio', { name: 'Comfortable (Default)' }).matches(':checked')).toBe(false);
        expect(screen.getByRole('radio', { name: 'Roomy' }).matches(':checked')).toBe(true);
    });

    test('choosing Wide calls onChange with its value', () => {
        const onChange = mock();

        render(<Segments setting="length" value="auto" onChange={onChange} />);
        fireEvent.click(screen.getByRole('radio', { name: 'Wide' }));

        expect(onChange).toHaveBeenCalledWith('wide');
    });
});
