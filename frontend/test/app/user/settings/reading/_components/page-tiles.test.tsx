// PageTiles: a Display setting's choices as one named radio group of little pages; Device says what it means now.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { PageTiles } from '../../../../../../src/app/user/settings/reading/_components/page-tiles';
import { resetMedia, setMedia } from '../../../../../helpers/media';

withDom();

afterEach(resetMedia);

describe('PageTiles', () => {
    test('one fieldset named Theme; Device says (Default) in its name and is checked', () => {
        render(<PageTiles setting="theme" value="auto" onChange={() => {}} />);

        expect(screen.getByRole('group', { name: 'Theme' }).tagName).toBe('FIELDSET');
        expect(screen.getByRole('radio', { name: /^Device \(Default\)/ }).matches(':checked')).toBe(true);
        expect(screen.getAllByRole('radio').length).toBe(3);
    });

    test('Device says Now light, or Now dark when the OS is dark', () => {
        setMedia('(prefers-color-scheme: dark)', false);

        const { unmount } = render(<PageTiles setting="theme" value="auto" onChange={() => {}} />);

        expect(screen.getByText('Now light')).toBeDefined();
        unmount();

        setMedia('(prefers-color-scheme: dark)', true);
        render(<PageTiles setting="theme" value="auto" onChange={() => {}} />);

        expect(screen.getByText('Now dark')).toBeDefined();
    });

    test('Standard warns when the device asks for more contrast', () => {
        setMedia('(prefers-contrast: more)', true);
        render(<PageTiles setting="contrast" value="auto" onChange={() => {}} />);

        expect(screen.getByText('Now high')).toBeDefined();
        expect(screen.getByRole('radio', { name: /^Standard Your device asks for more contrast; Standard turns that off here\./ })).toBeDefined();
    });

    test('Motion offers Device and Reduced, Device naming what the device does', () => {
        setMedia('(prefers-reduced-motion: reduce)', true);
        render(<PageTiles setting="motion" value="reduce" onChange={() => {}} />);

        expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['auto', 'reduce']);
        expect(screen.getByText('Now reduced motion')).toBeDefined();
        expect(screen.getByRole('radio', { name: /^Reduced/ }).matches(':checked')).toBe(true);
    });

    test('choosing Dark calls onChange with its value', () => {
        const onChange = mock();

        render(<PageTiles setting="theme" value="auto" onChange={onChange} />);
        fireEvent.click(screen.getByRole('radio', { name: /^Dark/ }));

        expect(onChange).toHaveBeenCalledWith('dark');
    });
});
