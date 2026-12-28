// A mood's round sticker: its icon on its color (--mood, set by what it stands on), always leaning the same way.

import type { MoodId } from '@frontpage/shared/catalogue';
import { MoodIcon } from '@/components/ui/catalogue-icons';

const LEANS: Record<MoodId, string> = {
    'feed-me': '-2.7deg',
    'teach-me': '1.8deg',
    'pretty-things': '-1.8deg',
    'have-fun': '2.7deg',
    'catch-me-up': '-2.7deg',
    'get-nerdy': '1.8deg',
};

// `flies`: it is one of those that move between the photos and the strip (mood-flight.ts).
export function MoodSticker({ mood, flies = false }: { mood: MoodId; flies?: boolean }) {
    return (
        <span aria-hidden="true" data-flies={flies ? mood : undefined} className="mood-sticker" style={{ '--lean': LEANS[mood] }}>
            <MoodIcon mood={mood} />
        </span>
    );
}
