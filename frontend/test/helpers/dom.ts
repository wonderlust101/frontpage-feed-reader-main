// Cleanup for the test files that render with Testing Library: the DOM itself comes from the preload in bunfig.toml
// (test/helpers/register-dom.ts), and each test's render is unmounted after it (Bun has no global afterEach for Testing
// Library to hook into).

import { act, cleanup } from '@testing-library/react';
import { afterEach } from 'bun:test';

export function withDom() {
    afterEach(cleanup);
}

// Lets the stubbed answers come in and show. It waits for turns, not for a time: a busy machine makes each turn longer, where
// a time would be over before the answer is in.
export async function settle() {
    await act(async () => {
        for (let turn = 0; turn < 10; turn++)
            await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

// happy-dom computes no `display`, so an accessible name spaces out every element inside it ("CSS-Trick s") where a browser
// joins inline ones. Matches a name, ignoring spaces.
export function nameIgnoringSpaces(name: string) {
    return (accessibleName: string) => accessibleName.replaceAll(' ', '') === name.replaceAll(' ', '');
}
