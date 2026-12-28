// The touch tip on moving a row: not in the server's HTML, then until a row is moved or the tip is closed.

import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { useArrangeTip } from '../../../../src/app/(app)/_hooks/use-arrange-tip';
import { markArrangeTipSeen } from '../../../../src/app/(app)/_lib/arrange-tip';
import { withDom } from '../../../helpers/dom';

withDom();

afterEach(() => localStorage.clear());

function Tip() {
    return useArrangeTip() ? 'Tip' : 'None';
}

describe('useArrangeTip', () => {
    test('is not due on the server, then until it is closed', () => {
        expect(renderToString(<Tip />)).toBe('None');

        const { container } = render(<Tip />);

        expect(container.textContent).toBe('Tip');

        act(markArrangeTipSeen);

        expect(container.textContent).toBe('None');
    });
});
