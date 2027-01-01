// The other side of drawings.ts.

import { answerJobs } from '../side-process';
import type { DrawingJob } from './drawings';
import { iconFrom, resizeImage } from './process';

answerJobs(({ source, resize }: DrawingJob) => (resize ? resizeImage(source, resize).catch(() => null) : iconFrom(source)));
