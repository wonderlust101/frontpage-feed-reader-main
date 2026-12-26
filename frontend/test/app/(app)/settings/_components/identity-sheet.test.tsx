// IdentitySheet: Settings' home sticker sheet. The decal shows the reader's initials, the name and email follow, and
// Sign Out sits inside the sheet.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { IdentitySheet, SheetIdentityFallback, SheetIdentityView } from '../../../../../src/app/(app)/settings/_components/identity-sheet';

withDom();

const READER = { name: 'Sergei Borja', email: 'sergei@example.test' };

function renderSheet(reader = READER) {
    return render(
        <IdentitySheet>
            <SheetIdentityView {...reader} />
        </IdentitySheet>,
    );
}

describe('IdentitySheet', () => {
    test('the decal shows the initials, hidden from assistive tech', () => {
        renderSheet();

        const decal = document.querySelector('[data-decal]');

        expect(decal?.textContent).toBe('SB');
        expect(decal?.closest('[aria-hidden="true"]') !== null).toBe(true);
    });

    test('the name at title size, then the email; neither is a heading (the region names the sheet)', () => {
        renderSheet();

        expect(screen.getByText('Sergei Borja').classList.contains('text-title')).toBe(true);
        expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'sergei@example.test') !== null).toBe(true);
        expect(screen.queryByRole('heading') === null).toBe(true);
    });

    test('a blank name shows the email before the @ instead of an empty line', () => {
        renderSheet({ ...READER, name: '   ' });

        expect(screen.getByText('sergei').classList.contains('text-title')).toBe(true);
    });

    test('an email with no @ is shown whole', () => {
        renderSheet({ ...READER, email: 'local-only' });

        expect(screen.getByText('local-only').tagName).toBe('P');
    });

    test('Sign out sits inside the sheet, with no link: the rest is on the Account page', () => {
        renderSheet();

        const sheet = screen.getByRole('region', { name: 'Account' });

        expect(within(sheet).getByRole('button', { name: 'Sign Out' }) !== null).toBe(true);
        expect(within(sheet).queryAllByRole('link')).toHaveLength(0);
    });

    test('while the session is read, the fallback holds the decal slot and the lines without any reader data', () => {
        render(
            <IdentitySheet>
                <SheetIdentityFallback />
            </IdentitySheet>,
        );

        expect(document.querySelector('[data-decal]') === null).toBe(true);
        expect(document.querySelector('.id-slot') !== null).toBe(true);
        expect(screen.queryByText('Sergei Borja') === null).toBe(true);
    });
});
