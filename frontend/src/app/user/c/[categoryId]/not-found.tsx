// A category link that leads nowhere: deleted (perhaps in another tab), or never the reader's. It stays inside the
// shell, so the way home is right there as well as here.

import { MissingPage } from '../../_components/missing-page';

export default function CategoryNotFound() {
    return <MissingPage title="This category isn’t here" body="It may have been deleted, or the link is wrong." />;
}
