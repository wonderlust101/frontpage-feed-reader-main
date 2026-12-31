// Swaps a browser global (localStorage, IntersectionObserver, scrollY…) for a test and puts the original back:
// the DOM's own are read-only getters, so plain assignment fails.

type GlobalName = 'CSS' | 'document' | 'localStorage' | 'sessionStorage' | 'IntersectionObserver' | 'ResizeObserver' | 'FontFace' | 'scrollTo' | 'scrollY' | 'setTimeout' | 'requestAnimationFrame' | 'visualViewport' | 'IS_REACT_ACT_ENVIRONMENT';

const originals = new Map<GlobalName, PropertyDescriptor | undefined>();

export function setGlobal(name: GlobalName, value: unknown): void {
    if (!originals.has(name))
        originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));

    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

export function restoreGlobals(): void {
    for (const [name, descriptor] of originals) {
        if (descriptor)
            Object.defineProperty(globalThis, name, descriptor);
        else
            Reflect.deleteProperty(globalThis, name);
    }

    originals.clear();
}
