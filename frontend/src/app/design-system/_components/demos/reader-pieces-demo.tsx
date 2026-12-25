// The reader view's pieces that stand alone: the Postmark (both reveal modes) and the media cards (audio, video with and without a poster).
// The neighbour window lives in app/(app)/_components, which this route can't import, so it isn't shown here.

import { Postmark } from '@/components/ui/postmark';
import { Specimen } from '../sections/doc-section';
import oranges from '../../_assets/oranges.jpg';

const CARD_META = 'Audio · this player can’t play inside Frontpage';
const VIDEO_META = 'Video · this player can’t play inside Frontpage';
const LINK = 'target="_blank" rel="noopener noreferrer nofollow"';

// The markup the backend writes for a player that can't play here; .article-body styles it.
const AUDIO_CARD = `<a href="https://open.spotify.com/x" data-media="audio" ${LINK}><strong>Listen on spotify.com</strong> <span>${CARD_META}</span></a>`;
const VIDEO_NO_POSTER = `<figure data-media="video"><a href="https://www.dailymotion.com/video/x" data-media="video" ${LINK}><strong>Watch on dailymotion.com</strong> <span>${VIDEO_META}</span></a></figure>`;
const videoWithPoster = (src: string) =>
    `<figure data-media="video"><img src="${src}" alt="" loading="lazy"><a href="https://www.dailymotion.com/video/x" data-media="video" ${LINK}><strong>Watch on dailymotion.com</strong> <span>${VIDEO_META}</span></a></figure>`;

export function PostmarkDemo() {
    return (
        <Specimen
            title="Postmark"
            stage="frame"
            description="Opens the original in a new tab. Always shown in the reader’s byline and in media cards. On a row it hides by opacity only, so it stays in the Tab order: it shows on hover, on keyboard focus anywhere in the row and always on touch. Hover or Tab into the second row."
        >
            <div className="flex flex-wrap items-center gap-8">
                <div className="flex items-center gap-3">
                    <Postmark href="https://example.com/" />
                    <span className="text-meta text-muted">reveal=&quot;always&quot;</span>
                </div>
                <div className="group/row flex items-center gap-3 rounded-panel border border-edge px-4 py-3">
                    <Postmark href="https://example.com/" reveal="row" />
                    <span className="text-meta text-muted">reveal=&quot;row&quot;</span>
                </div>
            </div>
        </Specimen>
    );
}

export function MediaCardDemo() {
    return (
        <Specimen
            title="Media Cards"
            stage="frame"
            description="A player that can’t play inside Frontpage becomes a card that opens it on its own site, led by the Postmark. Audio, a video with a poster (the card along the poster’s foot) and a video without one (the card centred in a 16:9 tone). The poster is a sample picture."
        >
            <div className="article-body flex flex-col gap-6">
                <div dangerouslySetInnerHTML={{ __html: AUDIO_CARD }} />
                <div dangerouslySetInnerHTML={{ __html: videoWithPoster(oranges.src) }} />
                <div dangerouslySetInnerHTML={{ __html: VIDEO_NO_POSTER }} />
            </div>
        </Specimen>
    );
}
