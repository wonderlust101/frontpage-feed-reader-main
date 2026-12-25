// A category link that leads nowhere: renamed or deleted (perhaps in another tab), or never the reader's. It stays inside
// the shell, so the way home is right there as well as here, and the reader's other categories are offered.

import { CategoryPicks } from '../../_components/category-picks';
import { MissingPage } from '../../_components/missing-page';

export default function CategoryNotFound() {
    return <MissingPage kind="category"><CategoryPicks /></MissingPage>;
}
