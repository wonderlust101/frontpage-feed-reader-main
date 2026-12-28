// happy-dom loads no images yet calls each one done, which a failed one is. With this they are still on their way, until a test fires
// load or error.

import { afterEach, beforeEach } from 'bun:test';

export function withImagesOnTheirWay() {
    const real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete')!;

    beforeEach(() => void Object.defineProperty(HTMLImageElement.prototype, 'complete', { get: () => false, configurable: true }));
    afterEach(() => void Object.defineProperty(HTMLImageElement.prototype, 'complete', real));
}
