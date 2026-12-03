// A browser DOM (happy-dom) for the test files that call withDom(). Bun runs every file in one process and loads this
// module once, so each file registers the DOM for itself and takes it away after, leaving pure tests DOM-free.

import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, afterEach, beforeAll } from 'bun:test';

// Testing Library looks for a document as it loads, which is before any beforeAll runs.
register();

export function withDom() {
    beforeAll(register);

    // Unmounts what each test rendered (Bun has no global afterEach for Testing Library to hook into).
    afterEach(async () => {
        const { cleanup } = await import('@testing-library/react');

        cleanup();
    });

    afterAll(async () => {
        // React may still have work queued; it needs the window to finish.
        await new Promise((resolve) => setTimeout(resolve, 0));
        await GlobalRegistrator.unregister();
    });
}

function register() {
    if (GlobalRegistrator.isRegistered)
        return;

    GlobalRegistrator.register({ url: 'http://localhost:3000/user' });
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
}
