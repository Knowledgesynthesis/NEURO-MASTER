import type { CaseFile } from './types';
import { DOMAINS } from './all';

export const CASES: CaseFile[] = DOMAINS.flatMap((d) => d.cases);
