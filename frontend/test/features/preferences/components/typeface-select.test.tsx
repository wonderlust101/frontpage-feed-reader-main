// TypefaceSelect: the faces as one named select; a face that fails to load shows in Onest with a warning and Try again,
// which downloads it afresh from the page's own @font-face rule.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { TypefaceSelect } from '../../../../src/features/preferences/components/typeface-select';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

withDom();

let fontRule: HTMLStyleElement;

// The page's fonts as next/font leaves them: a family name on <html> and an @font-face rule; `loads` is whether the
// browser manages to download them.
function stubFonts({ loads }: { loads: boolean }) {
    const fonts = { load: mock(async () => (loads ? [{}] : [])), add: mock() };

    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });

    return fonts;
}

beforeEach(() => {
    document.documentElement.style.setProperty('--font-lexend', '"Lexend", "Lexend Fallback"');
    document.documentElement.style.setProperty('--font-atkinson', '"Atkinson", "Atkinson Fallback"');
    fontRule = document.createElement('style');
    fontRule.textContent = '@font-face { font-family: "Lexend"; src: url(/media/lexend.woff2) format("woff2"); font-weight: 100 900; }';
    document.head.append(fontRule);
});

afterEach(() => {
    fontRule.remove();
    document.documentElement.removeAttribute('style');
    document.documentElement.removeAttribute('data-face-fallback');
    Reflect.deleteProperty(document, 'fonts');
    restoreGlobals();
});

describe('TypefaceSelect', () => {
    test('a select named Typeface, its options in table order, the chosen one selected', () => {
        render(<TypefaceSelect id="face" value="lexend" onChange={() => {}} />);

        const select = screen.getByRole('combobox', { name: 'Typeface' }) as HTMLSelectElement;

        expect([...select.options].map((option) => option.textContent)).toEqual(['Onest', 'Atkinson Hyperlegible', 'Lexend']);
        expect(select.value).toBe('lexend');
    });

    test('choosing a face calls onChange with its value', () => {
        const onChange = mock();

        render(<TypefaceSelect id="face" value="auto" onChange={onChange} />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Typeface' }), { target: { value: 'atkinson' } });

        expect(onChange).toHaveBeenCalledWith('atkinson');
    });

    test('a face that loads shows no warning', async () => {
        const fonts = stubFonts({ loads: true });

        render(<TypefaceSelect id="face" value="atkinson" onChange={() => {}} />);

        await waitFor(() => expect(fonts.load).toHaveBeenCalledWith('1em "Atkinson"'));
        expect(screen.queryByRole('button', { name: 'Try Again' })).toBeNull();
    });

    test('a failed face shows the warning and Try again, and Try again brings it back', async () => {
        stubFonts({ loads: false });

        const loaded = mock();

        setGlobal('FontFace', class {
            load = async () => {
                loaded();

                return this;
            };
        });
        render(<TypefaceSelect id="face" value="lexend" onChange={() => {}} />);

        await screen.findByText('Lexend didn’t load.');
        expect(screen.getByText(/Onest is filling in for now\./)).toBeTruthy();
        expect(document.documentElement.hasAttribute('data-face-fallback')).toBe(true);
        expect(screen.getByRole('combobox', { name: 'Typeface' }).closest('div.flex')?.className).toContain('font-(family-name:--font-onest)');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
        });

        await waitFor(() => expect(screen.queryByRole('button', { name: 'Try Again' })).toBeNull());
        expect(loaded).toHaveBeenCalledTimes(1);
        expect(document.documentElement.hasAttribute('data-face-fallback')).toBe(false);
    });
});
