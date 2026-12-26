// How much of the top of the screen the bar takes, in px. Its height is a rem on :root (landing.css), 0px where there is none.
export function barHeight(): number {
    const page = getComputedStyle(document.documentElement);

    return parseFloat(page.getPropertyValue('--landing-bar-h')) * parseFloat(page.fontSize) || 0;
}
