// A browser DOM (happy-dom) for every frontend test, loaded with `bun test --preload` (package.json): React DOM checks for
// a DOM once, when it loads, and Bun loads it before any test file's own code runs, so registering later is too late.

import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { installMedia } from './media';

GlobalRegistrator.register({ url: 'http://localhost:3000/user' });
installMedia();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
