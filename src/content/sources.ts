import type { Source } from './types';
import { ALL_NOT_CONFIRMED, ALL_SOURCES } from './all';

export const SOURCES: Source[] = ALL_SOURCES;
export const SRC: Record<string, Source> = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

/** Items a learner might lean on that were not confirmed in full primary text. */
export const NOT_CONFIRMED: string[] = ALL_NOT_CONFIRMED;
