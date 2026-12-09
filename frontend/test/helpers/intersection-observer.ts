// An IntersectionObserver a test drives: install it with setGlobal, then intersect() calls every connected observer
// as the browser would when its target comes into view (intersect(false): leaves it). Disconnected ones stay quiet.

export class FakeIntersectionObserver {
    static made: FakeIntersectionObserver[] = [];
    readonly callback: IntersectionObserverCallback;
    readonly options: IntersectionObserverInit | undefined;
    readonly targets: Element[] = [];
    isConnected = true;

    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.callback = callback;
        this.options = options;
        FakeIntersectionObserver.made.push(this);
    }

    observe(target: Element) {
        this.targets.push(target);
    }

    unobserve() {}

    disconnect() {
        this.isConnected = false;
    }

    takeRecords(): IntersectionObserverEntry[] {
        return [];
    }
}

export function intersect(isIntersecting = true) {
    for (const observer of FakeIntersectionObserver.made.filter((entry) => entry.isConnected)) {
        const entries = observer.targets.map((target) => ({ isIntersecting, target }) as IntersectionObserverEntry);

        observer.callback(entries, observer as unknown as IntersectionObserver);
    }
}

export function resetIntersections() {
    FakeIntersectionObserver.made = [];
}
