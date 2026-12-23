// A category link that leads nowhere: renamed or deleted (perhaps in another tab), or never the reader's. It stays inside
// the shell, so the way home is right there as well as here, and the reader's other categories are offered.

import { CategoryPicks, PeeledHeader } from '../../_components/missing-category';
import { MissingPage } from '../../_components/missing-page';

export default function CategoryNotFound() {
    return (
        <MissingPage title="This category isn’t here" body="It may have been renamed or deleted, or the link is wrong." ghost={<PeeledHeader />}>
            <CategoryPicks />
        </MissingPage>
    );
}
