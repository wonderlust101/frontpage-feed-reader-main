// The Popover API as far as the shell's menus use it, which happy-dom 21.0.4 lacks: open and close, the toggle event,
// popovertarget buttons and :popover-open in selectors. Light dismiss and the browser's own focus moves are FRR-52's.

const OPEN = 'data-popover-open';

type SelectorMethod = (this: unknown, selector: string) => unknown;

function setOpen(element: HTMLElement, open: boolean) {
    if (element.hasAttribute(OPEN) === open)
        return;

    element.toggleAttribute(OPEN, open);
    element.dispatchEvent(Object.assign(new Event('toggle'), { newState: open ? 'open' : 'closed', oldState: open ? 'closed' : 'open' }));
}

Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
        setOpen(this, true);
    },
    hidePopover(this: HTMLElement) {
        setOpen(this, false);
    },
    togglePopover(this: HTMLElement, force?: boolean) {
        const open = force ?? !this.hasAttribute(OPEN);

        setOpen(this, open);

        return open;
    },
});

// A button's popovertarget opens or closes the popover it names, as a browser does on its click.
document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button[popovertarget]') : null;
    const target = button && document.getElementById(button.getAttribute('popovertarget') ?? '');

    if (target instanceof HTMLElement)
        target.togglePopover();
});

// :popover-open is read as the attribute above, wherever a selector is taken. Patched where each method really lives,
// found from a live node: happy-dom's `document` isn't an instance of the global Document.
const patched = new Set<string>();

for (const [node, names] of [
    [document.createElement('div'), ['matches', 'closest', 'querySelector', 'querySelectorAll']],
    [document, ['querySelector', 'querySelectorAll']],
    [document.createDocumentFragment(), ['querySelector', 'querySelectorAll']],
] as const) {
    for (const name of names) {
        let owner: object | null = Object.getPrototypeOf(node);

        while (owner && !Object.hasOwn(owner, name))
            owner = Object.getPrototypeOf(owner);

        const methods = owner as Record<string, SelectorMethod> | null;
        const original = methods?.[name];

        if (!methods || !original || patched.has(`${owner?.constructor.name}.${name}`))
            continue;

        patched.add(`${owner?.constructor.name}.${name}`);
        methods[name] = function (this: unknown, selector: string) {
            return original.call(this, selector.replaceAll(':popover-open', `[${OPEN}]`));
        };
    }
}
