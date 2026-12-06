'use client';

// "Add feed" anywhere in the reader's shell (the header, the drawer, Ctrl K, the empty states) opens one dialog, whose
// code loads ahead of the first open. Outside the reader's shell (its loading fallback) the button does nothing.

import dynamic from 'next/dynamic';
import { createContext, use, type MouseEvent } from 'react';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

// `categoryId`: the category to start on; left out, the page's own. `address`: the field's text to start with.
// `replaces`: a broken feed (its Add new address…), which the feed added can replace.
export interface AddFeedOptions {
    categoryId?: string | null;
    address?: string;
    replaces?: { subscriptionId: string; title: string };
}

export type OpenAddFeed = (options?: AddFeedOptions) => void;

export const AddFeedContext = createContext<OpenAddFeed>(() => {});

// The dialog's code, fetched once: as a pointer or focus reaches an Add feed button, so the click opens it at once.
const loadDialog = () => import('./add-feed-dialog');

export const AddFeedDialog = dynamic(() => loadDialog().then((module) => module.AddFeedDialog), { ssr: false });

// Ctrl K's "Add feed". The palette has closed by now, handing focus back to whatever had it before (often nothing), so
// focus goes to the palette's Search button first: the dialog records it, and returns there when it closes.
export function addFeedCommand(open: OpenAddFeed): ShellCommand {
    return {
        label: 'Add feed',
        icon: 'add-feed',
        keywords: ['new', 'follow', 'subscribe', 'rss', 'atom', 'site', 'blog'],
        run: () => {
            Array.from(document.querySelectorAll<HTMLElement>('.search-trigger'))
                .find((trigger) => trigger.checkVisibility())
                ?.focus();
            open();
        },
    };
}

interface AddFeedButtonProps {
    // `icon`: the phone header's, a quiet tool icon like the drawer's menu button beside it.
    variant?: 'primary' | 'secondary' | 'icon';
    categoryId?: string | null;
    className?: string;
}

export function AddFeedButton({ variant = 'primary', categoryId, className = '' }: AddFeedButtonProps) {
    const open = use(AddFeedContext);

    // In the drawer, the drawer closes first: the dialog opens over the page, and closing it returns to the menu button.
    function openDialog(event: MouseEvent<HTMLButtonElement>) {
        event.currentTarget.closest('dialog')?.close();
        open({ categoryId });
    }

    const handlers = { onClick: openDialog, onPointerEnter: () => void loadDialog(), onFocus: () => void loadDialog() };

    if (variant === 'icon') {
        return (
            <button type="button" aria-label="Add feed" title="Add feed" className={`tool-icon ${className}`} {...handlers}>
                <Icon name="add-feed" />
            </button>
        );
    }

    return (
        <Button variant={variant} className={className} {...handlers}>
            <Icon name="add-feed" />
            Add feed
        </Button>
    );
}
