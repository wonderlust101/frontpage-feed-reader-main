// An article address on Discover that leads nowhere: the Missing page. It never names the feed, as the other ones don't.

import { READER_FRAME } from '../../../_components/reader-route';
import { DiscoverGone } from '../../_components/unfollowed-reader';

export default function ArticleNotFound() {
    return (
        <div className={READER_FRAME}>
            <DiscoverGone />
        </div>
    );
}
