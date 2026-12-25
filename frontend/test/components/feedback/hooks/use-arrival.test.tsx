// useArrival: an entrance plays once, as its element first shows; not when it is drawn again, nor when Next brings a hidden
// page back, nor under reduced motion.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { Activity } from 'react';
import { useArrival } from '../../../../src/components/feedback/hooks/use-arrival';

withDom();

afterEach(() => {
    delete document.documentElement.dataset.motion;
});

function Box({ arrive }: { arrive: () => void }) {
    return <div ref={useArrival<HTMLDivElement>(arrive)} />;
}

describe('useArrival', () => {
    test('plays once, however often it is drawn, hidden and shown', () => {
        const arrive = mock(() => {});
        const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Box arrive={arrive} /></Activity>;
        const { rerender } = render(page('visible'));

        rerender(page('visible'));
        rerender(page('hidden'));
        rerender(page('visible'));

        expect(arrive).toHaveBeenCalledTimes(1);
    });

    test('plays nothing under reduced motion', () => {
        const arrive = mock(() => {});

        document.documentElement.dataset.motion = 'reduce';
        render(<Box arrive={arrive} />);

        expect(arrive).toHaveBeenCalledTimes(0);
    });
});
