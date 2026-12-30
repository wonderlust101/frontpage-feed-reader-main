// VerifyEmailNotice: its link, and Dismiss, which is remembered for this reader and hands focus to this page's title.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { VerifyEmailNotice } from '../../../../src/features/auth/components/verify-email-notice';
import { isVerifyDismissedInBrowser, verifyDismissedCookie } from '../../../../src/features/auth/verify-dismissed';

withDom();

afterEach(() => {
    restoreGlobals();
    document.cookie = 'frontpage-verify-dismissed=; max-age=0; path=/';
});

const notice = () => screen.queryByRole('region', { name: 'Email confirmation' });

describe('VerifyEmailNotice', () => {
    test('says why, and links to verification', () => {
        render(<VerifyEmailNotice userId="reader-a" />);

        expect(notice()?.textContent).toContain('So we can reach you for things like password resets.');
        expect(screen.getByRole('link', { name: 'Confirm Email' }).getAttribute('href')).toBe('/verify-email');
        expect(screen.queryByRole('status')).toBeNull();
    });

    test("Dismiss hides it, remembers this reader, and focuses this page's title, not a hidden page's", () => {
        render(
            <>
                <div hidden>
                    <h1 tabIndex={-1}>Design</h1>
                </div>
                <div>
                    <VerifyEmailNotice userId="reader-a" />
                    <h1 tabIndex={-1}>Front Page</h1>
                </div>
            </>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Dismiss email reminder' }));

        expect(notice()).toBeNull();
        expect(isVerifyDismissedInBrowser('reader-a')).toBe(true);
        expect(document.activeElement?.textContent).toBe('Front Page');
    });

    test('a page cached before Dismiss stays quiet; another reader still sees theirs', () => {
        document.cookie = verifyDismissedCookie('reader-a');

        const { unmount } = render(<VerifyEmailNotice userId="reader-a" />);

        expect(notice()).toBeNull();
        unmount();

        render(<VerifyEmailNotice userId="reader-b" />);
        expect(notice()).not.toBeNull();
    });

    test("is in the server's HTML, where there is no document", () => {
        setGlobal('document', undefined);

        expect(renderToString(<VerifyEmailNotice userId="reader-a" />)).toContain('Confirm your email');
    });
});
