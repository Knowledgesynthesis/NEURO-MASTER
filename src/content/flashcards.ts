import type { Flashcard } from './types';
import { DOMAINS } from './all';

export const FLASHCARDS: Flashcard[] = DOMAINS.flatMap((d) => d.flashcards);
