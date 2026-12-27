// "Show 5 New Articles" with its ×, one Lemon piece: on the first day's line, and at the foot of the screen on a phone. Its
// places, sizes and dead areas are in components.css.

import { Icon } from '@/components/ui/icon';
import { newArticlesLabel, type NewArticles } from '../new-articles';

interface NewArticlesButtonProps {
    news: NewArticles;
    onShow: () => void;
    onDismiss: () => void;
}

export function NewArticlesButton({ news, onShow, onDismiss }: NewArticlesButtonProps) {
    return (
        <div className="new-articles">
            <div className="new-articles-frame">
                <span aria-hidden="true" onClick={takeTap} className="new-articles-guard" />
                <button type="button" onClick={onShow} className="new-articles-show">
                    <Icon name="move-up" size="text" />
                    <span>{newArticlesLabel(news)}</span>
                </button>
                <button type="button" aria-label="Dismiss" title="Dismiss. It stays away until you open this list again." onClick={onDismiss} className="new-articles-dismiss">
                    <Icon name="close" size="text" />
                </button>
            </div>
        </div>
    );
}

// Phones move a tap to the nearest thing that hears it. With a handler of its own, beside the buttons and not around them,
// that is the guard for a tap between or just past them.
function takeTap() {}
