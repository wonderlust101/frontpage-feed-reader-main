// Cleanup for the test files that render with Testing Library: the DOM itself comes from the preload in bunfig.toml
// (test/helpers/register-dom.ts), and each test's render is unmounted after it (Bun has no global afterEach for Testing
// Library to hook into).

import { cleanup } from '@testing-library/react';
import { afterEach } from 'bun:test';

export function withDom() {
    afterEach(cleanup);
}

// happy-dom computes no `display`, so an accessible name spaces out every element inside it ("CSS-Trick s") where a browser
// joins inline ones. Matches a name, ignoring spaces.
export function nameIgnoringSpaces(name: string) {
    return (accessibleName: string) => accessibleName.replaceAll(' ', '') === name.replaceAll(' ', '');
}
