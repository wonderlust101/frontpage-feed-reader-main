// An article address that leads nowhere, as all three article routes say it. It never names the feed or the reason: that
// would tell anyone guessing a short id which feed the article is in.

import { MissingPage } from './missing-page';

export function ArticleNotFound() {
    return <MissingPage title="This article isn’t here" body="You may have unfollowed its feed, or its category was renamed or deleted." />;
}
