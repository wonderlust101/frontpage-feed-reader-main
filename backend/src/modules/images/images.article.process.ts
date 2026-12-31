// The other side of images.article.ts.

import { answerJobs } from '../../lib/side-process';
import { prepareHere, type ArticleJob } from './images.article';

answerJobs(({ storedHtml, options }: ArticleJob) => prepareHere(storedHtml, options));
