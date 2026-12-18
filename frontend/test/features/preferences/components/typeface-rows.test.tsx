// TypefaceRows: the faces as one named radio group, Onest marked (Default); a face that fails to load shows in Onest with
// a warning and Try again, which downloads it afresh from the page's own @font-face rule.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { TypefaceRows } from '../../../../src/features/preferences/components/typeface-rows';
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

describe('TypefaceRows', () => {
    test('one fieldset named Typeface, Onest says (Default) in its name', () => {
        stubFonts({ loads: true });
        render(<TypefaceRows value="auto" onChange={() => {}} />);

        expect(screen.getByRole('group', { name: 'Typeface' }).tagName).toBe('FIELDSET');
        expect(screen.getByRole('radio', { name: /^Onest \(Default\)/ }).matches(':checked')).toBe(true);
        expect(screen.getAllByRole('radio').length).toBe(3);
    });

    test('each face is named by its name alone and described by its help line', () => {
        stubFonts({ loads: true });
        render(<TypefaceRows value="auto" onChange={() => {}} />);

        const lexend = screen.getByRole('radio', { name: 'Lexend' });

        expect(screen.getByRole('radio', { name: 'Onest (Default)' })).toBeDefined();
        expect(document.getElementById(lexend.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Wide and open. Some readers with dyslexia find it steadier.');
    });

    test('choosing Lexend calls onChange with its value', () => {
        stubFonts({ loads: true });

        const onChange = mock();

        render(<TypefaceRows value="auto" onChange={onChange} />);
        fireEvent.click(screen.getByRole('radio', { name: /^Lexend/ }));

        expect(onChange).toHaveBeenCalledWith('lexend');
    });

    test('a face that loads shows no warning', async () => {
        const fonts = stubFonts({ loads: true });

        render(<TypefaceRows value="atkinson" onChange={() => {}} />);

        await waitFor(() => expect(fonts.load).toHaveBeenCalledWith('1em "Atkinson"'));
        expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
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
        render(<TypefaceRows value="lexend" onChange={() => {}} />);

        await screen.findByText("Couldn't load Lexend. The sample and articles show in Onest until it loads.");
        expect(document.documentElement.hasAttribute('data-face-fallback')).toBe(true);
        expect(screen.getByRole('radio', { name: /^Lexend/ }).closest('label')?.className).toContain('font-(family-name:--font-onest)');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        });

        await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull());
        expect(loaded).toHaveBeenCalledTimes(1);
        expect(document.documentElement.hasAttribute('data-face-fallback')).toBe(false);
    });
});
