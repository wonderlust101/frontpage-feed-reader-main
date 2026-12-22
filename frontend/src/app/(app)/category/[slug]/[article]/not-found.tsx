// An article in this list that leads nowhere: feed unfollowed, list gone with no way on, or an address that isn't one.
// It never names the feed or the reason: that would tell anyone guessing a short id which feed the article is in.

import { MissingPage } from '../../../_components/missing-page';

export default function ArticleNotFound() {
    return <MissingPage title="This article isn’t here" body="You may have unfollowed its feed, or its category was renamed or deleted." />;
}
