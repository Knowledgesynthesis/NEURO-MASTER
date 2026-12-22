import type { Pillar, Topic } from './types';
import { DOMAINS } from './all';

export const PILLARS: Record<Pillar, { name: string; blurb: string; hue: number }> = {
  foundations: { name: 'Localization', blurb: 'Lesion localization, spinal cord, cranial nerves and eye movements', hue: 265 },
  stroke: { name: 'Stroke and bleeds', blurb: 'Acute ischemic stroke, stroke syndromes, prevention, ICH, SAH and venous thrombosis', hue: 350 },
  seizures: { name: 'Seizures', blurb: 'Classification and EEG, status epilepticus, epilepsy care', hue: 45 },
  immune: { name: 'Neuroimmunology', blurb: 'Multiple sclerosis, NMOSD and MOGAD', hue: 200 },
  neuromuscular: { name: 'Neuromuscular', blurb: 'Guillain-Barre syndrome, myasthenia gravis, nerve, muscle and motor neuron disease', hue: 160 },
  infection: { name: 'CNS infection', blurb: 'Meningitis, CSF and encephalitis, infectious and autoimmune', hue: 120 },
  cognition: { name: 'Cognition and movement', blurb: 'Delirium, dementia, Parkinson disease and tremor', hue: 290 },
  critical: { name: 'Headache and neurocritical care', blurb: 'Headache, intracranial pressure, coma and brain death, head injury', hue: 25 },
  children: { name: 'Child neurology', blurb: 'Febrile seizures, epilepsy syndromes, the floppy infant, pediatric head injury', hue: 140 },
};

export const PILLAR_ORDER: Pillar[] = ['foundations', 'stroke', 'seizures', 'immune', 'neuromuscular', 'infection', 'cognition', 'critical', 'children'];

/** Topics in teaching order: grouped by pillar, domain order within a pillar. */
export const TOPICS: Topic[] = PILLAR_ORDER.flatMap((p) => DOMAINS.flatMap((d) => d.topics).filter((t) => t.pillar === p));
export const TOPIC: Record<string, Topic> = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
