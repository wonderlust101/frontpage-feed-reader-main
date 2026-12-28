'use client';

// A first-time tip beside its control, a moment after the page has settled. It takes no focus and moves no page, and doing
// what it says closes it as Got It does.

import { usePathname } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { HintBubble, HintButton } from '@/features/hints/components/hint-bubble';
import { useControlLayer } from '@/features/hints/hooks/use-control-layer';
import { useControls } from '@/features/hints/hooks/use-controls';
import { useIsTyping } from '@/features/hints/hooks/use-is-typing';
import { tipFor, type TipPage } from '@/features/hints/tips';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { usePageLayout } from '../_hooks/use-page-layout';
import { usePathScope } from '../_hooks/use-reader-list';
import { useTour } from '../_hooks/use-tour';

// Also longer than it takes to bring a reader to the feed they picked in search.
export const TIP_AFTER_MS = 500;

export function TipGuide({ page }: { page: TipPage }) {
    const pathname = usePathname();
    const isPhone = useMediaQuery('(width < 40rem)', false);
    const pointer = useMediaQuery('(pointer: coarse)', false) ? 'touch' : 'mouse';
    const scope = usePathScope(pathname) ?? { kind: 'all' };
    const { pageName, own } = usePageLayout(scope);
    const { closeTip } = useTour();
    const [readyAt, setReadyAt] = useState<string | null>(null);
    // Add Feed's own field has the focus from the start: its tip goes at the first letter instead.
    const isBusy = useIsTyping() && page !== 'add-feed';
    const isSettled = useControls(pathname, null) !== null;
    const listId = scope.kind === 'all' ? null : scope.id;
    const { target, title, text } = tipFor(page, { name: pageName, isPhone });

    function close() {
        closeTip(page);
    }

    useEffect(() => {
        if (!isSettled || isBusy)
            return;

        const timer = setTimeout(() => setReadyAt(pathname), TIP_AFTER_MS);

        return () => clearTimeout(timer);
    }, [isSettled, isBusy, pathname]);

    useControlLayer(page === 'feed' ? target : null, (isOpen) => {
        if (isOpen)
            close();
    });

    // Another layout on the same category, however it was picked.
    const lookedAt = useRef({ listId, own });
    const look = useEffectEvent(() => {
        const was = lookedAt.current;

        lookedAt.current = { listId, own };

        if (page === 'category' && was.listId === listId && was.own !== own)
            close();
    });

    useEffect(() => look(), [listId, own]);

    const heardInput = useEffectEvent((event: Event) => {
        if (page === 'add-feed' && event.target instanceof HTMLElement && event.target.dataset.tour === target)
            close();
    });

    useEffect(() => {
        const listener = (event: Event) => heardInput(event);

        document.addEventListener('input', listener);

        return () => document.removeEventListener('input', listener);
    }, []);

    return isSettled && readyAt === pathname && (
        <HintBubble id={`${page}-${pathname}`} target={target} keepClear={(control) => control.closest('form')} title={title} text={text[pointer]} onEscape={close}>
            <HintButton onClick={close}>Got It</HintButton>
        </HintBubble>
    );
}
