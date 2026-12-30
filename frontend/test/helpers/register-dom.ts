// A browser DOM (happy-dom) for every frontend test, loaded with `bun test --preload` (package.json): React DOM checks for
// a DOM once, when it loads, and Bun loads it before any test file's own code runs, so registering later is too late.

import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterEach } from 'bun:test';
// For its clean-up after every test: loaded by a test file, it would only clean up after that file's own.
import './auth-client';
import { installMedia } from './media';

GlobalRegistrator.register({ url: 'http://localhost:3000/feed' });
installMedia();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
// A failed expect(element).toBe(other) prints both. Without this Bun walks from there through the whole window: hundreds of
// megabytes for a small page, again on each try inside waitFor, until the computer runs out of memory.
Object.defineProperty(Node.prototype, Symbol.for('nodejs.util.inspect.custom'), {
    value(this: Node) {
        return (this instanceof Element ? this.outerHTML : `${this.nodeName} ${this.textContent ?? ''}`).slice(0, 200);
    },
});

// Once a test has drawn a page as the server does, React says this at every later draw, thousands of times a run: the two
// renderers only share this one process. Everything else is still printed.
const { error } = console;

console.error = (...args: unknown[]) => {
    if (!String(args[0]).startsWith('Detected multiple renderers'))
        error(...args);
};

// After React's own check for a DOM.
const { cleanup } = await import('@testing-library/react');

// What a file leaves on the page would hear the next one's events. After the file's own clean-up (withDom), so its order holds.
afterEach(cleanup);
// A clicked link navigates the shared window: every file starts back on /feed, whatever ran before it.
afterEach(() => history.replaceState(null, '', '/all'));
