// SearchField: its × is there only with something to clear, and leaves the reader in the field.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { SearchField } from '../../../src/components/ui/search-field';

withDom();

function Search() {
    const [value, setValue] = useState('');

    return <SearchField id="search" label="Search feeds" value={value} onChange={setValue} />;
}

test('Clear Search empties the field and keeps the focus in it', () => {
    render(<Search />);

    const field = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search feeds' });

    expect(screen.queryByRole('button', { name: 'Clear Search' })).toBeNull();
    fireEvent.change(field, { target: { value: 'css' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear Search' }));

    expect(field.value).toBe('');
    expect(document.activeElement === field).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear Search' })).toBeNull();
});
