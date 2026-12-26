// Calls back when someone is about to go where extra room in the page would be in the way. Off the page: the browser notes how
// far it was scrolled, and with the room in that, Back would lead elsewhere. To its end: that is measured before the move.

export function whenMovingOn(letGo: () => void, signal: AbortSignal) {
    window.addEventListener('pagehide', letGo, { signal });
    window.addEventListener(
        'keydown',
        ({ key, metaKey }) => {
            if (key === 'End' || (key === 'ArrowDown' && metaKey))
                letGo();
        },
        { signal },
    );
    // Before Next's own click handler moves on.
    document.addEventListener(
        'click',
        ({ target }) => {
            if (target instanceof Element && target.closest("a[href]:not([href^='#'])"))
                letGo();
        },
        { signal, capture: true },
    );
}
