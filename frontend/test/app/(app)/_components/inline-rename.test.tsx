// InlineRename: Settings' field reopened after a refusal holds what was typed, says why and saves the typed name; given
// a place for them (the list header's counts line), its buttons and error go there.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { InlineRename } from '../../../../src/app/(app)/_components/inline-rename';

withDom();

describe('InlineRename', () => {
    test('reopens with the typed name and the reason, and saves that name', async () => {
        const saved: string[] = [];

        const { getByLabelText, getByRole } = render(<InlineRename label="Rename Design" initial="Design" draft="Film" initialError="You already have a category called that." maxLength={50} onSave={async (name) => void saved.push(name)} onDone={() => {}} />);

        const field = getByLabelText('Rename Design');

        expect((field as HTMLInputElement).value).toBe('Film');
        expect(getByRole('alert').textContent).toContain('You already have a category called that.');

        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        expect(saved).toEqual(['Film']);
    });

    test('Escape while composing text only cancels the word', () => {
        let cancelled = 0;

        render(<InlineRename label="Rename Design" initial="Design" maxLength={50} onSave={async () => undefined} onDone={() => {}} onCancel={() => (cancelled += 1)} />);
        fireEvent.keyDown(screen.getByLabelText('Rename Design'), { key: 'Escape', isComposing: true });
        expect(cancelled).toBe(0);

        fireEvent.keyDown(screen.getByLabelText('Rename Design'), { key: 'Escape' });
        expect(cancelled).toBe(1);
    });

    test('with a footer, Save, Cancel and the error are drawn there; Save submits, Escape and Cancel cancel', async () => {
        const footer = document.createElement('div');
        const saved: string[] = [];
        let done = 0;
        let cancelled = 0;

        document.body.append(footer);
        render(
            <InlineRename
                label="Rename Design"
                initial="Design"
                maxLength={50}
                footer={footer}
                onSave={async (name) => {
                    saved.push(name);

                    return 'You already have a category called that.';
                }}
                onDone={() => (done += 1)}
                onCancel={() => (cancelled += 1)}
            />,
        );

        const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename Design' });

        fireEvent.change(field, { target: { value: 'Film' } });
        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));

        expect(saved).toEqual(['Film']);
        expect(footer.contains(screen.getByRole('alert'))).toBe(true);
        expect(footer.contains(screen.getByRole('button', { name: 'Cancel' }))).toBe(true);
        expect(field.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);

        fireEvent.keyDown(screen.getByRole('button', { name: 'Save' }), { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(cancelled).toBe(2);
        expect(done).toBe(0);
        footer.remove();
    });
});
