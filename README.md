# Cardio Master

Interactive cardiology for students, residents and clinicians, checked against primary sources in December 2026.

**Live:** https://cardio-master.vercel.app

## What is inside
- 25 topics in 8 pillars: foundations (cardiac cycle, hemodynamics, heart sounds), ECG, rhythm (tachycardias, bradycardias and blocks, atrial fibrillation), coronary (chest pain and troponin, ACS, risk and lipids), heart failure and shock, vascular (hypertension, aorta, PAD, DVT, PE), valves and pericardium (valve disease, endocarditis, pericardial disease) and children (congenital heart disease, Kawasaki disease and MIS-C, the pediatric heart).
- 104 interactive tools: a Wiggers diagram and pressure-volume loops from one elastance model, a pulmonary artery catheter float, Frank-Starling and Guyton curves, a phonocardiogram with murmur maneuvers, a generated 12-lead ECG and rhythm strips with ladder diagrams, STEMI territory maps, the ESC 0/1 h troponin algorithm, PREVENT risk, a GDMT builder, SCAI shock staging, BP and emergency trajectories, ADD-RS, ABI, Wells, PERC, YEARS, PESI and the 2026 PE categories, continuity-equation and PISA Doppler, Duke-ISCVID, pulsus paradoxus, fetal circulation, CCHD screening, Kawasaki z-scores and AAP 2017 pediatric BP tables.
- 250 board-style questions, 50 branching cases, 361 flashcards and a formulas page.
- Every fact links to its source; the Sources page lists what was read only as an abstract or summary.

## Develop
```
npm ci
npm run dev
npm run build   # type check, content integrity check (sources, tool keys, math self-tests), then Vite build
```
Stack: Vite 5, React 18, TypeScript, Tailwind, zustand, react-router, vite-plugin-pwa. Content lives in `src/content/domains/*.ts`, tools in `src/components/tools/*.tsx`, formulas and waveform generators in `src/lib/clinical/*.ts`.
