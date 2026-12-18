// SizeLadder: one radio group named Text size, five steps, 100% marked (Default).

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { SizeLadder } from '../../../../src/features/preferences/components/size-ladder';

withDom();

describe('SizeLadder', () => {
    test('one fieldset named Text size with five radios', () => {
        render(<SizeLadder value="auto" onChange={() => {}} />);

        const group = screen.getByRole('group', { name: 'Text size' });

        expect(group.tagName).toBe('FIELDSET');
        expect(screen.getAllByRole('radio').length).toBe(5);
    });

    test('100% says (Default) in its name; the other steps only reserve its line', () => {
        render(<SizeLadder value="125" onChange={() => {}} />);

        expect(screen.getByRole('radio', { name: '100% (Default)' })).toBeDefined();
        expect(screen.getByRole('radio', { name: '125%' }).matches(':checked')).toBe(true);
        expect(screen.getAllByText('(Default)', { exact: false }).length).toBe(5);
    });

    test("choosing 150% calls onChange('150')", () => {
        const onChange = mock();

        render(<SizeLadder value="auto" onChange={onChange} />);
        fireEvent.click(screen.getByRole('radio', { name: '150%' }));

        expect(onChange).toHaveBeenCalledWith('150');
    });

    test('its radios share one name, so the browser gives the group one Tab stop and arrow keys', () => {
        render(<SizeLadder value="auto" onChange={() => {}} />);

        const names = new Set(screen.getAllByRole<HTMLInputElement>('radio').map((radio) => radio.name));

        expect(names.size).toBe(1);
    });
});
