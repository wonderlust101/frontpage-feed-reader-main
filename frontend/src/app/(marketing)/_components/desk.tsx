// The stickers themselves, in the order of DESK. Out of sight until sticker-story.ts has found each a place.

import { Icon } from '@/components/ui/icon';
import { QuietPicture } from '@/features/items/components/quiet-picture';
import { DESK, type DeskSticker } from '../_data/desk';
import { SAMPLE_FIELDS, sampleArticles } from '../_data/sample-front-page';
import { FeedTab } from './feed-tab';

export function Desk() {
    return (
        <div className="landing-desk" aria-hidden="true" inert>
            {DESK.map((sticker, index) => (
                <span key={index} className="landing-piece">
                    <Face sticker={sticker} />
                </span>
            ))}
        </div>
    );
}

function Face({ sticker }: { sticker: DeskSticker }) {
    if (sticker.kind === 'tab')
        return <FeedTab name={sticker.feed} />;

    if (sticker.kind === 'story') {
        const [article] = sampleArticles([sticker.article]);
        const { id, title, source, category } = article!;

        return (
            <span className="landing-story">
                <QuietPicture seed={id} color={SAMPLE_FIELDS[category]} sticker={{ feedId: source, title: source, iconUrl: null }} ratio="3/2" />
                <strong>{sticker.title ?? title}</strong>
                <em>{source}</em>
            </span>
        );
    }

    const size = { width: `${sticker.size}em`, height: `${sticker.size}em` };

    if (sticker.kind === 'letter') {
        return (
            <span className="landing-letter" style={size}>
                <b>{sticker.letter}</b>
            </span>
        );
    }

    return (
        <span className="landing-topic" style={{ ...size, background: sticker.field }}>
            <Icon name={sticker.icon} />
        </span>
    );
}
