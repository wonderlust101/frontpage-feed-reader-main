// ReadingStatus: the Reading tile's live line, from this device's settings.

import { withDom } from '../../../../helpers/dom';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { ReadingStatus } from '../../../../../src/app/user/settings/_components/reading-status';
import { useReadingFace } from '../../../../../src/features/preferences/hooks/use-reader-preferences';
import { resetReadingSettings } from '../../../../helpers/reading-settings';

withDom();

afterEach(resetReadingSettings);

describe('ReadingStatus', () => {
    test('reads Onest · Text 100% · Device theme by default', () => {
        render(<ReadingStatus />);

        expect(screen.getByText('Onest · Text 100% · Device theme')).toBeDefined();
    });

    test("follows this device's settings", () => {
        function Both() {
            const [, setFace] = useReadingFace();

            return (
                <>
                    <button type="button" onClick={() => setFace('lexend')}>
                        Lexend
                    </button>
                    <ReadingStatus />
                </>
            );
        }

        render(<Both />);
        act(() => screen.getByRole('button').click());

        expect(screen.getByText('Lexend · Text 100% · Device theme')).toBeDefined();
    });

    test('is empty on the server, which can not know them', () => {
        expect(renderToString(<ReadingStatus />)).toBe('');
    });
});
