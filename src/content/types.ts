// Content model. Every factual statement in /content carries source ids (see sources.ts).

export type SourceId = string;

export interface Source {
  id: SourceId;
  label: string;
  year: number;
  url: string;
  /** set when the item was read only in summary or not in full text */
  note?: string;
}

/** A fact card on a topic page. */
export interface Fact {
  title: string;
  /** one to three short sentences or a compact list (lines starting "- ") */
  body: string;
  src: SourceId[];
  /** marks practice that differs between guidelines (AAN, AHA/ASA, ESO, NICE) or countries */
  varies?: boolean;
  /** marks something that changed recently or is pending */
  updated?: string;
}

export interface Topic {
  id: string;
  name: string;
  short: string;
  pillar: Pillar;
  hue: number;
  icon: string;
  oneLiner: string;
  bigIdeas: string[];
  /** interactive tool keys rendered on the page, in order */
  tools: string[];
  facts: Fact[];
  traps: string[];
}

export type Pillar = 'foundations' | 'stroke' | 'seizures' | 'immune' | 'neuromuscular' | 'infection' | 'cognition' | 'critical' | 'children';

export interface Question {
  id: string;
  topic: string;
  stem: string;
  choices: string[];
  answer: number;
  why: string;
  src: SourceId[];
}

export interface CaseStep {
  prompt: string;
  data?: { label: string; value: string; flag?: 'high' | 'low' }[];
  choices: { text: string; correct?: boolean; feedback: string }[];
}

export interface CaseFile {
  id: string;
  topic: string;
  title: string;
  setting: string;
  steps: CaseStep[];
  takeaway: string;
  src: SourceId[];
}

/** One domain file's content, merged by the aggregators. */
export interface Domain {
  sources: Source[];
  topics: Topic[];
  questions: Question[];
  flashcards: Flashcard[];
  cases: CaseFile[];
  /** items a learner might lean on that were not confirmed in full primary text */
  notConfirmed: string[];
}

export interface Flashcard {
  id: string;
  topic: string;
  front: string;
  back: string;
}
