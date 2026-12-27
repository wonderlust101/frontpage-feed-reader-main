// Waits until the browser has put the page back where it was left (a reload, Back). Room given to the page before that would
// put the reader somewhere else.

export async function scrollRestored(): Promise<void> {
    if (document.readyState !== 'complete' && wasHereBefore())
        await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));

    // The browser scrolls with the frame after that, and Next with the one a page from its cache appears in.
    await nextFrame();
    await nextFrame();
}

function wasHereBefore(): boolean {
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];

    return visit?.type === 'reload' || visit?.type === 'back_forward';
}

function nextFrame(): Promise<unknown> {
    return new Promise((resolve) => requestAnimationFrame(resolve));
}
