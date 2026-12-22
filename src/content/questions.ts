import type { Question } from './types';
import { DOMAINS } from './all';

export const QUESTIONS: Question[] = DOMAINS.flatMap((d) => d.questions);
