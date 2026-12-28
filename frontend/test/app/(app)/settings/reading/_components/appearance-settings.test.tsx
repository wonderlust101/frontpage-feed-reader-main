// AppearanceSettings: Theme as cards, Contrast and Motion as segments, each a named, described radio group; each help
// says what Device means right now.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { AppearanceSettings } from '../../../../../../src/app/(app)/settings/reading/_components/appearance-settings';
import { resetMedia, setMedia } from '../../../../../helpers/media';

withDom();

afterEach(resetMedia);

const VALUES = { theme: 'auto', contrast: 'auto', motion: 'auto' } as const;

describe('AppearanceSettings', () => {
    test('three radio groups, each named and described, Device checked', () => {
        render(<AppearanceSettings values={VALUES} onChange={() => {}} />);

        for (const name of ['Theme', 'Contrast', 'Motion']) {
            const group = screen.getByRole('radiogroup', { name });

            expect(group.getAttribute('aria-describedby')).toBeTruthy();
            expect(within(group).getByRole('radio', { name: 'Device' }).matches(':checked')).toBe(true);
        }

        expect(within(screen.getByRole('radiogroup', { name: 'Motion' })).getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['auto', 'reduce']);
    });

    test('the help says what Device means now, in one line', () => {
        setMedia('(prefers-color-scheme: dark)', true);
        setMedia('(prefers-reduced-motion: reduce)', true);
        render(<AppearanceSettings values={VALUES} onChange={() => {}} />);

        expect(screen.getByText(/It’s set to dark right now\.$/)).toBeDefined();
        expect(screen.getByText(/Your device is set to standard right now\.$/)).toBeDefined();
        expect(screen.getByText(/Your device is set to reduced motion right now\.$/)).toBeDefined();
    });

    test('Contrast says Standard turns off a device that asks for more', () => {
        setMedia('(prefers-contrast: more)', true);
        render(<AppearanceSettings values={VALUES} onChange={() => {}} />);

        expect(screen.getByText(/Your device is set to high right now\. Pick Standard to turn that off here\.$/)).toBeDefined();
    });

    test('a chosen theme card shows its check; choosing Dark calls onChange with its key and value', () => {
        const onChange = mock();

        render(<AppearanceSettings values={{ ...VALUES, theme: 'light' }} onChange={onChange} />);

        const light = screen.getByRole('radio', { name: 'Light' }).closest('label');

        expect(light?.className).toContain('bg-row-picked');
        expect(light?.querySelector('.bg-field-lemon')?.classList.contains('invisible')).toBe(false);

        fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
        expect(onChange).toHaveBeenCalledWith('theme', 'dark');
    });
});
