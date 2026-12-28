// A feed as a sticker with a check box on its corner: pressed on with an ink edge and a tilt of its own when it is on, flat inside a
// dashed line when it is off, its icon in full color either way.

import type { DiscoverFeed } from '@frontpage/shared';
import { Fragment, useRef } from 'react';
import { FeedIcon } from '@/components/ui/feed-icon';
import { tiltFor } from '@/components/ui/feed-sticker';
import { feedInitial } from '@/components/ui/feed-tile';
import { pressDown } from '../press-on';
import { PickBox } from './pick-box';
import './feed-pick.css';

// Where "freeCodeCamp" may break when it doesn't fit.
const INNER_CAPITAL = /(?<=[a-z])(?=[A-Z])/;

export function FeedPick({ feed, isOn, onToggle }: { feed: DiscoverFeed; isOn: boolean; onToggle: () => void }) {
    const face = useRef<HTMLSpanElement>(null);
    const letter = feedInitial(feed.title);

    function toggle() {
        onToggle();

        if (!isOn && face.current)
            pressDown(face.current);
    }

    return (
        <label className="feed-pick" style={{ '--lean': `${tiltFor(feed.title)}deg` }}>
            <PickBox checked={isOn} onChange={toggle} />
            <span ref={face} aria-hidden="true" data-on={isOn || undefined} className="feed-pick-face">
                <span className="feed-pick-icon">{feed.iconUrl ? <FeedIcon key={feed.iconUrl} src={feed.iconUrl} letter={letter} /> : letter}</span>
            </span>
            <span className="feed-pick-name">
                {feed.title.split(INNER_CAPITAL).map((part, index) => (
                    <Fragment key={index}>
                        {index > 0 && <wbr />}
                        {part}
                    </Fragment>
                ))}
                {feed.isBusy && (
                    <>
                        {' '}
                        <span className="feed-pick-busy">Posts a Lot</span>
                    </>
                )}
            </span>
        </label>
    );
}
