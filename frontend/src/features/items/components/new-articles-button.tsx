// "Show 5 New Articles" with its ×, one Lemon piece: on the first day's line, or at the foot of the screen (on a phone, and
// where the day doesn't fit beside it). Its places, sizes, dead areas and motion are in components.css.

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useNewArticlesPlace } from '../hooks/use-new-articles-place';
import { newArticlesCount, type NewArticles } from '../new-articles';

interface NewArticlesButtonProps {
    news: NewArticles;
    // Up already before the reader left the list: it doesn't come in again.
    isBack?: boolean;
    onShow: () => void;
    onDismiss: () => void;
}

export function NewArticlesButton({ news, isBack = false, onShow, onDismiss }: NewArticlesButtonProps) {
    const placeRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    // In as it mounts, and only then: left to CSS, it would come in again whenever Next shows its page again.
    const [moving, setMoving] = useState<'in' | 'out' | null>(isBack ? null : 'in');
    // `from`: the lower count it is rolling up from.
    const [roll, setRoll] = useState<{ from: NewArticles | null; to: NewArticles }>({ from: null, to: news });

    if (roll.to.count !== news.count)
        setRoll({ from: news.count > roll.to.count ? roll.to : null, to: news });

    useNewArticlesPlace(placeRef);

    const leave = useEffectEvent(onDismiss);
    const isLeaving = moving === 'out';

    // Out first, then the page hears of it: at once where nothing moves.
    useEffect(() => {
        if (!isLeaving || !frameRef.current)
            return;

        let isStopped = false;

        void Promise.allSettled(frameRef.current.getAnimations().map((animation) => animation.finished)).then(() => {
            if (!isStopped)
                leave();
        });

        return () => {
            isStopped = true;
        };
    }, [isLeaving]);

    return (
        <div ref={placeRef} className="new-articles">
            <div
                ref={frameRef}
                data-moving={moving ?? undefined}
                onAnimationEnd={(event) => {
                    // Its own, not its number's.
                    if (moving === 'in' && event.target === event.currentTarget)
                        setMoving(null);
                }}
                className="new-articles-frame"
            >
                <span aria-hidden="true" onClick={takeTap} className="new-articles-guard" />
                <button type="button" onClick={onShow} onAnimationEnd={() => setRoll({ from: null, to: news })} className="new-articles-show">
                    <Rolling to={news.count} old={roll.from && <Icon name="move-up" size="text" />}>
                        <Icon name="move-up" size="text" />
                    </Rolling>
                    <span>
                        Show{' '}
                        <Rolling to={news.count} old={roll.from && newArticlesCount(roll.from)}>{newArticlesCount(news)}</Rolling>
                        {news.count === 1 ? ' New Article' : ' New Articles'}
                    </span>
                </button>
                <button
                    type="button"
                    aria-label="Dismiss new articles"
                    title="Dismiss. It stays away until you open this list again."
                    onClick={() => setMoving('out')}
                    className="new-articles-dismiss"
                >
                    <Icon name="close" size="text" />
                </button>
            </div>
        </div>
    );
}

// Phones move a tap to the nearest thing that hears it. With a handler of its own, beside the buttons and not around them,
// that is the guard for a tap between or just past them.
function takeTap() {}

// While there is an `old`, it rolls up out of sight as what's new comes up into its place.
function Rolling({ to, old, children }: { to: number; old: ReactNode; children: ReactNode }) {
    return (
        <span className="new-articles-roll">
            {old && <span key={`before ${to}`} aria-hidden="true" data-rolling="out">{old}</span>}
            <span key={to} data-rolling={old ? 'in' : undefined}>{children}</span>
        </span>
    );
}
