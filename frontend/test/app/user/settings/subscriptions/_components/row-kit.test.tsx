// StatusMark: Settings' row says the same health words as the article byline.

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { StatusMark, SubscribedDate } from '../../../../../../src/app/user/settings/subscriptions/_components/row-kit';
import { subscription } from '../../../../../helpers/reader';

const base = subscription('s', 'f', 'Title', null);

describe('StatusMark', () => {
    test('an address-broken feed says Address broken', () => {
        const lastError = { code: 'http_4xx' as const, message: 'm', upstreamStatus: 404, retryable: false };

        expect(render(<StatusMark feed={{ ...base, health: 'error', lastError }} />).container.textContent).toBe('Address broken');
    });

    test('a dead feed says Stopped working, and an error feed with no last error says Can\'t reach', () => {
        expect(render(<StatusMark feed={{ ...base, health: 'dead' }} />).container.textContent).toBe('Stopped working');
        expect(render(<StatusMark feed={{ ...base, health: 'error', lastError: null }} />).container.textContent).toBe("Can't reach");
    });

    test('a quiet feed says Quiet lately, and a working feed has no mark', () => {
        expect(render(<StatusMark feed={{ ...base, health: 'stale' }} />).container.textContent).toBe('Quiet lately');
        expect(render(<StatusMark feed={{ ...base, health: 'active' }} />).container.textContent).toBe('');
    });
});

describe('SubscribedDate', () => {
    test('reads month first, as "Dec 5, 2020"', () => {
        const { container } = render(<SubscribedDate createdAt="2020-12-05T12:00:00Z" />);

        expect(container.textContent).toBe('Dec 5, 2020');
    });
});
