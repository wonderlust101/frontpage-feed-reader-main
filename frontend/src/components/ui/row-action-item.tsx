'use client';

// One entry of a row's "⋯" menu (RowActions): an item, a link, inline choices, a step into a submenu or panel, or a rule.

import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import type { RowAction } from './row-actions';
import { RowChoices } from './row-choices';
import { TwoLineLabel } from './two-line-label';

interface RowActionItemProps {
    action: RowAction;
    // The menu's id prefix for a hint's element, which describes its item.
    hintId: string;
    onSelect: (action: Extract<RowAction, { kind: 'item' }>) => void;
    // Opens a submenu or panel by its key.
    onOpenStep: (key: string) => void;
    close: () => void;
}

export const ITEM_CLASSES =
    'flex min-h-8 w-full items-center gap-2.5 rounded-toggle px-2.5 text-left text-ui font-medium transition-[scale,background-color] duration-150 ease-out hover:bg-ground-2 active:not-aria-disabled:scale-97 focus-visible:bg-ground-2 aria-disabled:cursor-not-allowed aria-disabled:text-muted aria-disabled:hover:bg-transparent pointer-coarse:min-h-11';

// Names wrap to a second line rather than being cut, so two long names that start alike stay apart. A choice's shows
// whole, however long ("Same as … (Media)"): it can't be chosen unread.
const ITEM_LABEL = 'line-clamp-2 min-w-0 flex-1 py-1 leading-snug [overflow-wrap:anywhere]';
const CHOICE_LABEL = 'min-w-0 flex-1 py-1 leading-snug [overflow-wrap:anywhere]';

export function RowActionItem({ action, hintId, onSelect, onOpenStep, close }: RowActionItemProps) {
    if (action.kind === 'separator')
        return <div role="separator" className="mx-1 my-1 border-t border-edge" />;

    const lead = action.lead ?? (action.icon && <Icon name={action.icon} size="inline" />);

    switch (action.kind) {
        case 'item':
            return (
                <button
                    type="button"
                    role={action.current === undefined ? 'menuitem' : 'menuitemradio'}
                    aria-checked={action.current}
                    aria-disabled={action.disabled || undefined}
                    aria-haspopup={action.opensDialog ? 'dialog' : undefined}
                    aria-keyshortcuts={action.shortcut}
                    // With a hint, the label alone names the item; the hint describes it.
                    aria-label={action.hint ? action.label : undefined}
                    aria-describedby={action.hint ? `${hintId}${action.key}` : undefined}
                    onClick={() => onSelect(action)}
                    className={`${ITEM_CLASSES} ${action.tone === 'danger' ? 'font-semibold text-error' : ''}`}
                >
                    {lead}
                    {action.hint ? (
                        <TwoLineLabel label={action.label} line={action.hint} id={`${hintId}${action.key}`} className="text-muted" />
                    ) : (
                        <span className={action.current === undefined ? ITEM_LABEL : CHOICE_LABEL}>{action.label}</span>
                    )}
                    {action.current && <Icon name="mark-read" size="inline" />}
                    {action.shortcut && (
                        <kbd className="rounded-tag border border-edge px-1.5 font-sans text-meta font-semibold whitespace-nowrap text-ink-2 pointer-coarse:hidden">
                            {keyLabel(action.shortcut)}
                        </kbd>
                    )}
                </button>
            );
        case 'link':
            return action.external ? (
                <a
                    role="menuitem"
                    href={action.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                        action.onOpen?.();
                        close();
                    }}
                    onAuxClick={(event) => event.button === 1 && action.onOpen?.()}
                    className={ITEM_CLASSES}
                >
                    {lead}
                    {action.site ? (
                        <TwoLineLabel label={action.label} line={action.site} className="text-ink-2 [overflow-wrap:anywhere]" />
                    ) : (
                        <span className={ITEM_LABEL}>{action.label}</span>
                    )}
                    <span className="sr-only"> (opens in a new tab)</span>
                </a>
            ) : (
                <Link role="menuitem" href={action.href} onClick={close} className={ITEM_CLASSES}>
                    {lead}
                    <span className={ITEM_LABEL}>{action.label}</span>
                </Link>
            );
        case 'choices':
            // Inline, one press away: the sheet names the row ("Layout for Photos"), the popover needs only "Layout".
            return (
                <RowChoices label={action.label}>
                    {action.items.map((item) => (
                        <RowActionItem key={item.key} action={item} hintId={hintId} onSelect={onSelect} onOpenStep={onOpenStep} close={close} />
                    ))}
                </RowChoices>
            );
        case 'submenu':
        case 'panel':
            return (
                <button
                    type="button"
                    role="menuitem"
                    aria-haspopup={action.kind === 'panel' ? 'dialog' : 'menu'}
                    data-opens={action.key}
                    onClick={() => onOpenStep(action.key)}
                    className={ITEM_CLASSES}
                >
                    {lead}
                    <span className={ITEM_LABEL}>{action.label}</span>
                    {action.kind === 'panel' ? action.aside : <Icon name="next" size="inline" className="text-ink-2" />}
                </button>
            );
    }
}

// A shortcut as aria-keyshortcuts names it ("Alt+ArrowUp"), as a reader reads it ("Alt ↑").
function keyLabel(shortcut: string): string {
    return shortcut.replace('ArrowUp', '↑').replace('ArrowDown', '↓').replaceAll('+', ' ');
}
