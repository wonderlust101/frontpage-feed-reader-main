// Settings' inline rename reopened after a refusal: it holds what was typed, says why, and saves the typed name.

import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { InlineRename } from '../../../../../../src/app/user/settings/subscriptions/_components/inline-rename';

withDom();

describe('InlineRename', () => {
    test('reopens with the typed name and the reason, and saves that name', () => {
        const saved: string[] = [];

        const { getByLabelText, getByRole } = render(<InlineRename label="Rename Design" initial="Design" draft="Film" initialError="You already have a category called that." maxLength={50} onSave={async (name) => void saved.push(name)} onDone={() => {}} />);

        const field = getByLabelText('Rename Design');

        expect((field as HTMLInputElement).value).toBe('Film');
        expect(getByRole('alert').textContent).toContain('You already have a category called that.');

        fireEvent.submit(field.closest('form') as HTMLFormElement);

        expect(saved).toEqual(['Film']);
    });
});
