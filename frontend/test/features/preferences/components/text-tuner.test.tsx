// TextTuner: four disclosure buttons and one open panel, placed in the DOM where its layout reads it (after its own row
// in the list, after the fourth tab when they sit across), so Tab order matches the screen.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { TextTuner } from '../../../../src/features/preferences/components/text-tuner';
import type { TextSetting, TextValues } from '../../../../src/features/preferences/reading-settings';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';

withDom();

const VALUES: TextValues = { size: 'auto', face: 'lexend', spacing: 'loose', length: 'auto' };

let resize: (() => void) | undefined;
let observed: HTMLElement | undefined;

beforeEach(() => {
    setGlobal('ResizeObserver', class {
        constructor(callback: () => void) {
            resize = callback;
        }

        observe(element: HTMLElement) {
            observed = element;
        }

        disconnect() {}
    });
});

afterEach(() => {
    restoreGlobals();
    resize = undefined;
    observed = undefined;
});

function renderTuner(open: TextSetting, layout: 'fit' | 'open-first' = 'fit', onOpenChange = mock()) {
    return render(<TextTuner open={open} onOpenChange={onOpenChange} layout={layout} values={VALUES} onChange={() => {}} />);
}

// The tuner measures `widthPx` at 16px text.
function measure(widthPx: number) {
    act(() => {
        if (!observed)
            return;

        observed.style.fontSize = '16px';
        observed.getBoundingClientRect = () => ({ width: widthPx }) as DOMRect;
        resize?.();
    });
}

// The tuner's direct children in DOM order: each tab's name, and "panel" for the open panel.
function domOrder(container: HTMLElement) {
    return [...(container.querySelector('.text-tuner-grid')?.children ?? [])].map((child) =>
        child.tagName === 'BUTTON' ? child.querySelector('.text-tuner-short')?.textContent : 'panel',
    );
}

describe('TextTuner', () => {
    test('in the list the open panel follows its own row', () => {
        const { container } = renderTuner('face');

        measure(250);

        expect(domOrder(container)).toEqual(['Size', 'Typeface', 'panel', 'Spacing', 'Length']);
    });

    test('in tabs the open panel follows the fourth tab', () => {
        const { container } = renderTuner('face');

        measure(400);

        expect(domOrder(container)).toEqual(['Size', 'Typeface', 'Spacing', 'Length', 'panel']);
    });

    test('moving between layouts keeps the panel (and focus in it) rather than remounting it', () => {
        const { container } = renderTuner('face');
        const panel = container.querySelector('.text-tuner-panel');

        measure(400);
        measure(250);

        expect(container.querySelector('.text-tuner-panel') === panel).toBe(true);
    });

    test('a focused choice keeps focus when the panel moves to the tabs layout', () => {
        renderTuner('size');
        measure(250);

        const radio = screen.getByRole('radio', { name: '125%' });

        // A browser blurs a focused element whose ancestor is moved; happy-dom doesn't, so this move does it the browser's way.
        const { appendChild, insertBefore } = Node.prototype;

        function blurMoved(node: Node) {
            if (node.isConnected && document.activeElement instanceof HTMLElement && node.contains(document.activeElement))
                document.activeElement.blur();
        }

        Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
            blurMoved(node);

            return appendChild.call(this, node) as T;
        };
        Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
            blurMoved(node);

            return insertBefore.call(this, node, child) as T;
        };

        try {
            radio.focus();
            measure(400);
        } finally {
            Object.assign(Node.prototype, { appendChild, insertBefore });
        }

        expect(document.activeElement === radio).toBe(true);
    });

    test('open-first puts the open row on top and never lays out as tabs', () => {
        const { container } = renderTuner('length', 'open-first');

        measure(400);

        expect(domOrder(container)).toEqual(['Length', 'panel', 'Size', 'Typeface', 'Spacing']);
        expect(container.querySelector('.text-tuner')?.getAttribute('data-layout')).toBe('open-first');
    });

    test('opening a row calls onOpenChange and only one panel exists', () => {
        const onOpenChange = mock();
        const { container } = renderTuner('size', 'fit', onOpenChange);

        fireEvent.click(screen.getByRole('button', { name: /^Spacing/ }));

        expect(onOpenChange).toHaveBeenCalledWith('spacing');
        expect(container.querySelectorAll('.text-tuner-panel').length).toBe(1);
    });

    test('the open row is expanded and controls the panel; the panel holds that setting\'s radio group', () => {
        const { container } = renderTuner('spacing');
        const open = screen.getByRole('button', { name: /^Spacing/ });

        expect(open.getAttribute('aria-expanded')).toBe('true');
        expect(open.getAttribute('aria-controls')).toBe(container.querySelector('.text-tuner-panel')?.id ?? '');
        expect(screen.getByRole('button', { name: /^Size/ }).getAttribute('aria-expanded')).toBe('false');
        expect(screen.getByRole('group', { name: 'Line spacing' })).toBeDefined();
    });

    test('each row shows its value', () => {
        renderTuner('size');

        expect(screen.getByRole('button', { name: /^Typeface/ }).textContent).toContain('Lexend');
        expect(screen.getByRole('button', { name: /^Spacing/ }).textContent).toContain('Loose');
    });

    test('a long typeface carries its first word for tabs, so it fits a quarter-width tab', () => {
        render(<TextTuner open="size" onOpenChange={() => {}} layout="fit" values={{ ...VALUES, face: 'atkinson' }} onChange={() => {}} />);

        const tab = screen.getByRole('button', { name: /^Typeface/ });

        expect(tab.querySelector('.text-tuner-long')?.textContent).toBe('Atkinson Hyperlegible');
        expect(tab.querySelector('.text-tuner-tabbed')?.textContent).toBe('Atkinson');
    });
});
