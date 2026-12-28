// An article's picture when it has none, or its own failed: the quiet pattern in its category's colour with its feed's
// sticker, in the box a loaded picture has. ItemPicture draws the inside itself, so its box stays put when an image fails.

import { FeedSticker } from '@/components/ui/feed-sticker';
import { QuietPattern } from './quiet-pattern';

export interface QuietPictureProps {
    // The article's id: its pattern and its sticker's lean.
    seed: string;
    // The article's category colour as CSS; null for no colour (stone), which draws ink lines.
    color: string | null;
    sticker: { feedId: string; title: string; iconUrl: string | null };
    // A Media row or a card, or a text card's band. (A phone's Media band is cropped by its cell, not set here.)
    ratio: '3/2' | '9/2';
    // A card's sticker grows with the card; a Media row's keeps the byline's size.
    stickerSize?: 'byline' | 'card';
}

// The box every picture of a ratio shares, so nothing moves as one loads or fails.
export const PICTURE_BOX = {
    '3/2': 'item-picture relative overflow-hidden rounded-control aspect-[3/2]',
    '9/2': 'item-picture relative overflow-hidden rounded-control aspect-[9/2]',
};

// The pattern's height on the 300-wide box it is drawn on.
const PATTERN_HEIGHT = { '3/2': 200, '9/2': (300 * 2) / 9 };

export function QuietPicture(props: QuietPictureProps) {
    return (
        <div data-state="none" className={PICTURE_BOX[props.ratio]} style={{ '--picture-field': props.color ?? undefined }}>
            <QuietFill {...props} />
        </div>
    );
}

export function QuietFill({ seed, color, sticker, ratio, stickerSize = 'byline' }: QuietPictureProps) {
    return (
        <>
            <QuietPattern seed={seed} height={PATTERN_HEIGHT[ratio]} isInk={color === null} />
            <span data-picture-sticker className="absolute right-3 bottom-3 flex">
                <FeedSticker feedId={sticker.feedId} title={sticker.title} iconUrl={sticker.iconUrl} size={stickerSize} seed={seed} />
            </span>
        </>
    );
}
