// A mood's round sticker: its icon on its color (--mood, set by what it stands on), always leaning the same way.

import type { MoodId } from '@frontpage/shared/catalogue';
import { Icon } from '@/components/ui/icon';

const LEANS: Record<MoodId, string> = {
    'feed-me': '-2.7deg',
    'teach-me': '1.8deg',
    'pretty-things': '-1.8deg',
    'have-fun': '2.7deg',
    'catch-me-up': '-2.7deg',
    'get-nerdy': '1.8deg',
};

export function MoodSticker({ mood }: { mood: MoodId }) {
    return (
        <span aria-hidden="true" className="mood-sticker" style={{ '--lean': LEANS[mood] }}>
            <Icon name={`mood-${mood}`} />
        </span>
    );
}
