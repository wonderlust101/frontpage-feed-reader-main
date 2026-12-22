// A feed link that leads nowhere: unsubscribed (perhaps in another tab), or never followed. It stays inside the shell,
// so the way home is right there as well as here.

import { MissingPage } from '../../_components/missing-page';

export default function FeedNotFound() {
    return <MissingPage title="This feed isn’t here" body="You may have unsubscribed from it, or it was renamed, or the link is wrong." />;
}
