// /sign-in's tab title follows its heading: "Password changed" after a reset, so it is right in the first HTML. Its form
// is told where the reader was going.

import { describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import '../../../helpers/navigation';

mock.module('server-only', () => ({}));

const { default: SignInPage, generateMetadata } = await import('../../../../src/app/(auth)/sign-in/page');

describe('sign-in metadata', () => {
    test.each([
        [{}, 'Sign In'],
        [{ reset: '1' }, 'Password Changed'],
        [{ ended: '1' }, 'You Were Signed Out'],
    ])('%p is titled %p', async (params, title) => {
        expect(await generateMetadata({ searchParams: Promise.resolve(params) })).toEqual({ title });
    });
});

describe('where signing in leads', () => {
    type Part = ReactElement<object, (props: object) => Promise<ReactElement<{ next: string; arrival: string | null }>>>;

    // The frame, a <Suspense> in it, and in that the part that reads the address.
    async function form(params: Record<string, string>) {
        const frame = SignInPage({ searchParams: Promise.resolve(params) } as never) as ReactElement<{ children: ReactElement<{ children: Part }> }>;
        const part = frame.props.children.props.children;

        return (await part.type(part.props)).props;
    }

    test.each([
        ['back to where they were', { next: '/settings/account?open=password' }, '/settings/account?open=password'],
        ['to the front page, asked for nothing', {}, '/all'],
        ['to the front page, not to another site', { next: 'https://evil.example' }, '/all'],
    ])('%s', async (_, params, next) => {
        expect(await form(params)).toEqual({ next, arrival: null });
    });
});
