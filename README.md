# Neuro Master

Interactive neurology for students, residents and clinicians, checked against primary sources in December 2026.

**Live:** https://neuro-master.vercel.app

## What is inside
- 30 topics in 9 pillars: localization (lesion localization, spinal cord and roots, cranial nerves, eyes and pupils), stroke and bleeds (acute ischemic stroke, stroke syndromes, TIA and secondary prevention, intracerebral hemorrhage, subarachnoid hemorrhage, cerebral venous thrombosis), seizures (classification and EEG, status epilepticus, epilepsy treatment), neuroimmunology (multiple sclerosis, NMOSD and MOGAD), neuromuscular (Guillain-Barre syndrome, myasthenia gravis, nerve, muscle and motor neuron disease), CNS infection (meningitis, encephalitis), cognition and movement (delirium, dementia, Parkinson disease and tremor), headache and neurocritical care (headache, intracranial pressure, coma and brain death, head injury) and child neurology (febrile seizures, epilepsy syndromes, the floppy infant, pediatric head injury).
- 123 interactive tools: a neuraxis lesion localizer, spinal cord cross-section syndromes, dermatome map and ISNCSCI grader, eye-movement and visual-field simulators, NIHSS, thrombolysis and thrombectomy selectors, ASPECTS and CT perfusion mismatch, vascular territory and brainstem syndrome maps, ABC/2 and anticoagulant reversal, SAH grades and the vasospasm course, a running status epilepticus clock, a generated EEG with 10 patterns, the 2024 McDonald and IPND/MOGAD engines, nerve conduction and repetitive stimulation traces, EGRIS and mEGOS, a CSF interpreter and empiric antibiotic builder, CAM and 4AT, biomarker staging and anti-amyloid eligibility, the levodopa therapeutic window, ICHD-3 classifier, the Monro-Kellie curve and ICP waveform, GCS/FOUR, a brain death checklist and apnea test, CT head rules, PECARN and pediatric head circumference.
- 300 board-style questions, 60 branching cases, 433 flashcards and a formulas page.
- Every fact links to its source; the Sources page lists what was read only as an abstract or summary.

## Develop
```
npm ci
npm run dev
npm run build   # type check, content integrity check (sources, tool keys, math self-tests), then Vite build
```
Stack: Vite 5, React 18, TypeScript, Tailwind, zustand, react-router, vite-plugin-pwa. Content lives in `src/content/domains/*.ts`, tools in `src/components/tools/*.tsx`, formulas and waveform generators in `src/lib/clinical/*.ts`.
