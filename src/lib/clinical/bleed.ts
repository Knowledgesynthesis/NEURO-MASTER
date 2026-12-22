import type { SelfTest } from './types';

/* Domain bleed: pure math for the ICH, SAH and CVT tools.
   Every rule here is checked in /mnt/project-files/neuro-work/verified-bleed.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── Hematoma volume (Kothari 1996) */
/** ABC/2 in mL (cm3): A, B, C in cm. */
export function abc2(a: number, b: number, c: number) {
  return r1((clamp(a, 0, 20) * clamp(b, 0, 20) * clamp(c, 0, 20)) / 2);
}
/** Exact ellipsoid volume (pi/6)ABC; ABC/2 takes pi as 3. */
export function ellipsoid(a: number, b: number, c: number) {
  return r1((Math.PI / 6) * clamp(a, 0, 20) * clamp(b, 0, 20) * clamp(c, 0, 20));
}
/** Kothari slice weight: area >75% of the largest slice = 1, 25-75% = 0.5, <25% = 0. */
export function sliceWeight(fractionOfLargest: number) {
  const f = clamp(fractionOfLargest, 0, 1);
  return f > 0.75 ? 1 : f >= 0.25 ? 0.5 : 0;
}
/** C in cm from the per-slice area fractions and slice thickness in mm. */
export function sliceC(fractions: number[], thicknessMm: number) {
  const n = fractions.reduce((s, f) => s + sliceWeight(f), 0);
  return r1((n * clamp(thicknessMm, 0, 20)) / 10);
}

/** Area of each slice as a fraction of the largest. Regular = ellipsoid cross-sections; irregular = lobulated, deterministic. */
export function sliceProfile(n: number, shape: 'regular' | 'irregular') {
  const k = Math.round(clamp(n, 1, 16));
  const raw = Array.from({ length: k }, (_, i) => {
    const z = k === 1 ? 0 : ((i + 0.5) / k) * 2 - 1;
    const base = Math.max(0.05, 1 - z * z);
    return shape === 'regular' ? base : base * (0.55 + 0.45 * Math.abs(Math.sin(1.7 * i + 0.6)));
  });
  const max = Math.max(...raw);
  return raw.map((v) => Math.round((v / max) * 100) / 100);
}
/** Planimetric volume (mL): sum of slice areas x thickness, largest slice area = pi/4 x A x B (cm2). */
export function planimetric(a: number, b: number, fractions: number[], thicknessMm: number) {
  const maxArea = (Math.PI / 4) * clamp(a, 0, 20) * clamp(b, 0, 20);
  return r1(fractions.reduce((s, f) => s + clamp(f, 0, 1) * maxArea, 0) * (clamp(thicknessMm, 0, 20) / 10));
}

/* ───────────── ICH score (Hemphill 2001) */
export interface IchInput { gcs: number; volume: number; ivh: boolean; infratentorial: boolean; age: number }
export function ichScore(x: IchInput) {
  const g = clamp(Math.round(x.gcs), 3, 15);
  const items = {
    gcs: g <= 4 ? 2 : g <= 12 ? 1 : 0,
    volume: clamp(x.volume, 0, 500) >= 30 ? 1 : 0,
    ivh: x.ivh ? 1 : 0,
    infratentorial: x.infratentorial ? 1 : 0,
    age: clamp(x.age, 0, 120) >= 80 ? 1 : 0,
  };
  return { items, total: items.gcs + items.volume + items.ivh + items.infratentorial + items.age };
}
/** 30-day mortality (%) by ICH score in the derivation cohort; no patient scored 6. */
export const ICH_MORTALITY: (number | null)[] = [0, 13, 26, 72, 97, 100, null];

/* ───────────── Reversal dosing */
/** Kcentra label for VKA reversal: INR 2-<4 25 U/kg (max 2500), 4-6 35 U/kg (max 3500), >6 50 U/kg (max 5000). */
export function pccVka(inr: number, kg: number) {
  const i = clamp(inr, 0, 20);
  const w = clamp(kg, 0, 300);
  if (i < 1.4) return { perKg: 0, max: 0, dose: 0, capped: false, band: 'INR <1.4: no PCC needed for the INR' };
  if (i < 2) return { perKg: 25, max: 2500, dose: Math.round(Math.min(25 * w, 2500)), capped: 25 * w > 2500, band: 'INR 1.4-1.9: below the label bands; NCS/SCCM suggests the lowest dose' };
  const [perKg, max, band] = i < 4 ? [25, 2500, 'INR 2 to <4'] as const : i <= 6 ? [35, 3500, 'INR 4-6'] as const : [50, 5000, 'INR >6'] as const;
  return { perKg, max, dose: Math.round(Math.min(perKg * w, max)), capped: perKg * w > max, band };
}
/** NCS/SCCM 2016: 4F-PCC or aPCC 50 U/kg for factor Xa inhibitor ICH (no maximum stated). */
export function pccFxa(kg: number) {
  return Math.round(50 * clamp(kg, 0, 300));
}
/** Protamine for UFH: 1 mg per 100 units given in the previous 2-3 h, single dose max 50 mg. */
export function protamineUfh(unitsLast3h: number) {
  const raw = clamp(unitsLast3h, 0, 1e6) / 100;
  return { mg: r1(Math.min(raw, 50)), capped: raw > 50 };
}
/** Protamine for enoxaparin: 1 mg per mg if given within 8 h, 0.5 mg per mg if >8 h; max 50 mg. */
export function protamineEnox(mg: number, hoursSince: number) {
  const per = clamp(hoursSince, 0, 1000) <= 8 ? 1 : 0.5;
  const raw = clamp(mg, 0, 1000) * per;
  return { mg: r1(Math.min(raw, 50)), per, capped: raw > 50 };
}

/* ───────────── ICH blood pressure (2026 AHA/ASA): reach 130-140 within 30-60 min if SBP 140-220 */
/** Planned SBP over minutes: exponential approach to the goal with time constant tau (min). */
export function sbpPlan(start: number, goal: number, tauMin: number, minutes: number[]) {
  const s = clamp(start, 80, 300);
  const g = clamp(goal, 80, 300);
  const t = clamp(tauMin, 1, 600);
  return minutes.map((m) => [m, r1(g + (s - g) * Math.exp(-clamp(m, 0, 1e4) / t))] as [number, number]);
}
/** Minutes until the plan first comes within 5 mmHg of the goal (0 if already there). */
export function minutesToGoal(start: number, goal: number, tauMin: number) {
  const s = clamp(start, 80, 300), g = clamp(goal, 80, 300), t = clamp(tauMin, 1, 600);
  if (s - g <= 5) return 0;
  return Math.round(t * Math.log((s - g) / 5));
}
/** Percent fall in SBP during the first 60 min of the plan. */
export function firstHourDrop(start: number, goal: number, tauMin: number) {
  const s = clamp(start, 80, 300);
  const at60 = sbpPlan(start, goal, tauMin, [60])[0][1];
  return Math.round(((s - at60) / s) * 100);
}

/* ───────────── SAH grading */
/** WFNS: I GCS 15; II 13-14 no motor deficit; III 13-14 with deficit; IV 7-12; V 3-6. */
export function wfns(gcs: number, motorDeficit: boolean) {
  const g = clamp(Math.round(gcs), 3, 15);
  if (g === 15) return 1;
  if (g >= 13) return motorDeficit ? 3 : 2;
  if (g >= 7) return 4;
  return 5;
}
/** Modified Fisher (Frontera 2006): 0 none, 1 thin no IVH, 2 thin + IVH, 3 thick no IVH, 4 thick + IVH. */
export function modifiedFisher(sah: 'none' | 'thin' | 'thick', ivh: boolean) {
  if (sah === 'none') return ivh ? 2 : 0;
  if (sah === 'thin') return ivh ? 2 : 1;
  return ivh ? 4 : 3;
}
/** Lindegaard ratio = MCA mean velocity / extracranial ICA mean velocity. */
export function lindegaard(mca: number, ica: number) {
  const i = clamp(ica, 0, 400);
  return i > 0 ? Math.round((clamp(mca, 0, 400) / i) * 100) / 100 : 0;
}
export type TcdGrade = 'normal' | 'hyperemia' | 'mild' | 'moderate' | 'severe';
export function tcdGrade(mca: number, ratio: number): TcdGrade {
  if (mca > 200 || ratio > 6) return 'severe';
  if (mca >= 120 && ratio >= 3) return mca > 130 ? 'moderate' : 'mild';
  if (mca >= 120) return 'hyperemia';
  return 'normal';
}

/* ───────────── PHASES (Greving 2014) */
export interface PhasesInput { population: 'na-eu' | 'japan' | 'finland'; htn: boolean; age70: boolean; sizeMm: number; earlierSah: boolean; site: 'ica' | 'mca' | 'other' }
export function phases(x: PhasesInput) {
  const s = clamp(x.sizeMm, 0, 60);
  const items = {
    population: x.population === 'finland' ? 5 : x.population === 'japan' ? 3 : 0,
    htn: x.htn ? 1 : 0,
    age: x.age70 ? 1 : 0,
    size: s >= 20 ? 10 : s >= 10 ? 6 : s >= 7 ? 3 : 0,
    earlierSah: x.earlierSah ? 1 : 0,
    site: x.site === 'other' ? 4 : x.site === 'mca' ? 2 : 0,
  };
  return { items, total: items.population + items.htn + items.age + items.size + items.earlierSah + items.site };
}
/** 5-year rupture risk (%) by PHASES total. */
export function phasesRisk(total: number) {
  const t = clamp(Math.round(total), 0, 22);
  const table: Record<number, number> = { 3: 0.7, 4: 0.9, 5: 1.3, 6: 1.7, 7: 2.4, 8: 3.2, 9: 4.3, 10: 5.3, 11: 7.2 };
  if (t <= 2) return 0.4;
  if (t >= 12) return 17.8;
  return table[t] ?? 0.4;
}

/* ───────────── Self-tests (hand-worked) */
export const TESTS: SelfTest[] = [
  ['ABC/2: A 4, B 3, C 2 cm = 12 mL', abc2(4, 3, 2), 12, 0.01],
  ['Ellipsoid pi/6 x 4 x 3 x 2 = 12.6 mL', ellipsoid(4, 3, 2), 12.6, 0.05],
  ['Kothari slices [1, .9, .6, .3, .1] x 5 mm = 3 slices = 1.5 cm', sliceC([1, 0.9, 0.6, 0.3, 0.1], 5), 1.5, 0.01],
  ['ICH score GCS 10, 35 mL, IVH, supratentorial, age 82 = 4', ichScore({ gcs: 10, volume: 35, ivh: true, infratentorial: false, age: 82 }).total, 4, 0],
  ['ICH score GCS 4, 50 mL, IVH, infratentorial, 85 y = 6', ichScore({ gcs: 4, volume: 50, ivh: true, infratentorial: true, age: 85 }).total, 6, 0],
  ['ICH score GCS 15, 10 mL, none, 60 y = 0', ichScore({ gcs: 15, volume: 10, ivh: false, infratentorial: false, age: 60 }).total, 0, 0],
  ['PCC INR 3, 80 kg: 25 U/kg = 2000 U', pccVka(3, 80).dose, 2000, 0],
  ['PCC INR 5, 80 kg: 35 U/kg = 2800 U', pccVka(5, 80).dose, 2800, 0],
  ['PCC INR 7.5, 120 kg capped at 5000 U', pccVka(7.5, 120).dose, 5000, 0],
  ['FXa: 4F-PCC 50 U/kg x 70 kg = 3500 U', pccFxa(70), 3500, 0],
  ['Protamine: UFH 1000 U/h x 3 h = 3000 U -> 30 mg', protamineUfh(3000).mg, 30, 0.01],
  ['Protamine: 8000 U -> 80 mg capped at 50 mg', protamineUfh(8000).mg, 50, 0.01],
  ['Protamine: enoxaparin 60 mg 10 h ago -> 30 mg', protamineEnox(60, 10).mg, 30, 0.01],
  ['WFNS GCS 13 no deficit = II', wfns(13, false), 2, 0],
  ['WFNS GCS 14 with hemiparesis = III', wfns(14, true), 3, 0],
  ['Modified Fisher thick + IVH = 4', modifiedFisher('thick', true), 4, 0],
  ['Lindegaard 180/45 = 4.0', lindegaard(180, 45), 4, 0.001],
  ['PHASES NA, HTN, 72 y, 8 mm, MCA = 1+1+3+2 = 7', phases({ population: 'na-eu', htn: true, age70: true, sizeMm: 8, earlierSah: false, site: 'mca' }).total, 7, 0],
  ['PHASES 7 -> 5-year risk 2.4%', phasesRisk(7), 2.4, 0.001],
  ['SBP plan 190 -> 135 with tau 15 min within 5 mmHg by 36 min', minutesToGoal(190, 135, 15), 36, 1],
];
