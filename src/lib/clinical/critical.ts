import type { SelfTest } from './types';

/* Domain `critical`: headache, intracranial pressure, coma and brain death, head injury.
   Pure functions only (no React). Checked values: /mnt/project-files/neuro-work/verified-critical.md */

export const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── Perfusion and osmolality */

/** Cerebral perfusion pressure, mmHg. */
export const cpp = (map: number, icp: number) => map - icp;

/** Calculated serum osmolality, mOsm/kg (Na mmol/L, glucose mg/dL, BUN mg/dL). */
export const calcOsm = (na: number, glucoseMgDl: number, bunMgDl: number) => 2 * na + glucoseMgDl / 18 + bunMgDl / 2.8;

/** Osmolar gap = measured - calculated. */
export const osmGap = (measured: number, na: number, glucoseMgDl: number, bunMgDl: number) => measured - calcOsm(na, glucoseMgDl, bunMgDl);

/* ───────────── Hyperosmolar doses */

/** Sodium content of a NaCl solution, mmol per mL (58.44 g/mol). */
export const naPerMl = (percent: number) => (percent * 10) / 58.44;
/** Ideal osmolarity of a NaCl solution, mOsm/L (two particles per NaCl). */
export const salineOsm = (percent: number) => 2 * naPerMl(percent) * 1000;

export interface Dose { value: number; unit: string; capped: boolean; note: string }

/** Mannitol 0.25-1 g/kg (BTF 2016). Returns grams and mL of 20% solution (0.2 g/mL). */
export function mannitol(weightKg: number, gPerKg: number) {
  const w = clamp(weightKg, 1, 250);
  const g = clamp(gPerKg, 0.25, 1);
  const grams = w * g;
  return { grams: r1(grams), ml20: Math.round(grams / 0.2), gPerKg: g };
}

/** 3% saline bolus 2-5 mL/kg (pediatric BTF 2019). For adults the tool caps one bolus at 250 mL (local-practice cap, flagged in the UI). */
export function saline3(weightKg: number, mlPerKg: number, child: boolean): Dose {
  const w = clamp(weightKg, 1, 250);
  const per = clamp(mlPerKg, 2, 5);
  const raw = w * per;
  const cap = child ? Infinity : 250;
  const v = Math.min(raw, cap);
  return { value: Math.round(v), unit: 'mL', capped: raw > cap, note: `${per} mL/kg` };
}

/** 23.4% saline: children 0.5 mL/kg, max 30 mL (pediatric BTF 2019); adults 30 mL via central line (NCS 2020: 30-60 mL studied). */
export function saline234(weightKg: number, child: boolean): Dose {
  if (!child) return { value: 30, unit: 'mL', capped: false, note: 'fixed adult dose, central line' };
  const raw = clamp(weightKg, 1, 250) * 0.5;
  return { value: r1(Math.min(raw, 30)), unit: 'mL', capped: raw > 30, note: '0.5 mL/kg, max 30 mL' };
}

/* ───────────── Monro-Kellie volume-pressure model (schematic, not patient-specific) */

/** Exponential volume-pressure curve: ICP = base + a(e^(E·ΔV) − 1). */
export function icpFromVolume(dV: number, baseIcp = 10, elastance = 0.08, a = 1) {
  const v = clamp(dV, -30, 70);
  return Math.max(0, baseIcp + a * (Math.exp(elastance * v) - 1));
}
/** Slope dP/dV (mmHg per mL) at the operating point: the elastance the bedside sees. */
export function icpSlope(dV: number, elastance = 0.08, a = 1) {
  return a * elastance * Math.exp(elastance * clamp(dV, -30, 70));
}
/** Pressure-volume index: volume that raises pressure tenfold in a pure exponential model, mL. */
export const pvi = (elastance: number) => Math.LN10 / Math.max(0.001, elastance);

/* ───────────── ICP pulse waveform (P1, P2, P3) */

const gauss = (t: number, mu: number, s: number) => Math.exp(-((t - mu) ** 2) / (2 * s * s));

/** Relative peak heights. compliance 1 = normal (P1 > P2 > P3), 0 = exhausted (P2 > P1). */
export function pulsePeaks(compliance: number) {
  const c = clamp(compliance, 0, 1);
  return { p1: 1, p2: 0.65 + (1 - c) * 0.75, p3: 0.45 - (1 - c) * 0.1 };
}

/** One cardiac cycle of the ICP pulse, normalized time 0..1. */
export function icpPulse(t: number, compliance: number) {
  const c = clamp(compliance, 0, 1);
  const p = pulsePeaks(c);
  return p.p1 * gauss(t, 0.12, 0.045) + p.p2 * gauss(t, 0.3, 0.07 + (1 - c) * 0.03) + p.p3 * gauss(t, 0.52, 0.06) - 0.18 * c * gauss(t, 0.42, 0.025);
}

/**
 * ICP trace in mmHg: mean ICP + pulse (amplitude grows as compliance falls) + optional slow waves.
 * 'B' = rhythmic oscillation about 1 per minute; 'A' = plateau wave to about 55 mmHg lasting ~12 min.
 */
export function icpTrace(seconds: number, samples: number, meanIcp: number, compliance: number, hr: number, slow: 'none' | 'B' | 'A') {
  const n = Math.round(clamp(samples, 2, 4000));
  const c = clamp(compliance, 0, 1);
  const amp = 2 + (1 - c) * 10;
  const period = 60 / clamp(hr, 30, 200);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * seconds;
    const phase = (t % period) / period;
    let base = meanIcp;
    if (slow === 'B') base += 8 * Math.sin((2 * Math.PI * t) / 60);
    if (slow === 'A') {
      const m = t / 60;
      const rise = 1 / (1 + Math.exp(-(m - 3) * 4));
      const fall = 1 / (1 + Math.exp((m - 15) * 4));
      base += Math.max(0, 55 - meanIcp) * rise * fall;
    }
    pts.push([t, base + amp * (icpPulse(phase, c) - 0.45)]);
  }
  return pts;
}

/** Slow ICP trend in minutes (mean pressure only), for Lundberg waves. */
export function icpTrend(minutes: number, samples: number, meanIcp: number, slow: 'none' | 'B' | 'A') {
  const n = Math.round(clamp(samples, 2, 2000));
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const m = (i / (n - 1)) * minutes;
    let v = meanIcp;
    if (slow === 'B') v += 10 * Math.max(0, Math.sin(2 * Math.PI * m)) ** 2; // about 1 per minute
    if (slow === 'A') v += Math.max(0, 55 - meanIcp) * (1 / (1 + Math.exp(-(m - 4) * 3))) * (1 / (1 + Math.exp((m - 16) * 3)));
    pts.push([m, v]);
  }
  return pts;
}

/* ───────────── Coma scales */

export const gcsTotal = (e: number, v: number, m: number) => clamp(e, 1, 4) + clamp(v, 1, 5) + clamp(m, 1, 6);
/** GCS-Pupils = GCS minus pupil reactivity score (0 both react, 1 one unreactive, 2 both unreactive). Range 1-15. */
export const gcsP = (gcs: number, prs: number) => gcs - clamp(prs, 0, 2);
export const fourTotal = (e: number, m: number, b: number, r: number) => clamp(e, 0, 4) + clamp(m, 0, 4) + clamp(b, 0, 4) + clamp(r, 0, 4);
/** TBI severity band by GCS after resuscitation. */
export const tbiSeverity = (gcs: number): 'mild' | 'moderate' | 'severe' => (gcs >= 13 ? 'mild' : gcs >= 9 ? 'moderate' : 'severe');

/* ───────────── Apnea test */

/** pH from Henderson-Hasselbalch at a fixed bicarbonate. */
export const phFrom = (paco2: number, hco3: number) => 6.1 + Math.log10(Math.max(1, hco3) / (0.03 * Math.max(1, paco2)));
/** PaCO2 needed for a positive test: >=60 mmHg and >=20 mmHg above baseline (2023 guideline). */
export const apneaTarget = (baseline: number) => Math.max(60, baseline + 20);
/** Minutes to reach the target at a constant rise rate (mmHg/min; observed range 0.5-10.5). */
export const minutesToTarget = (baseline: number, rate: number) => (apneaTarget(baseline) - baseline) / clamp(rate, 0.5, 10.5);

/* ───────────── Head-injury CT rules */

export interface CchrIn { gcs2h15: boolean; openDepressed: boolean; basal: boolean; vomit2: boolean; age65: boolean; amnesia30: boolean; dangerous: boolean }
export function cchr(x: CchrIn) {
  const high = [!x.gcs2h15 && 'GCS <15 at 2 h', x.openDepressed && 'suspected open or depressed skull fracture', x.basal && 'sign of basal skull fracture', x.vomit2 && 'vomiting 2 or more times', x.age65 && 'age 65 or older'].filter(Boolean) as string[];
  const medium = [x.amnesia30 && 'retrograde amnesia >30 min', x.dangerous && 'dangerous mechanism'].filter(Boolean) as string[];
  return { high, medium, ct: high.length + medium.length > 0 };
}
export interface NocIn { headache: boolean; vomiting: boolean; age60: boolean; intox: boolean; stm: boolean; trauma: boolean; seizure: boolean }
export function noc(x: NocIn) {
  const fired = [x.headache && 'headache', x.vomiting && 'vomiting', x.age60 && 'age >60 y', x.intox && 'drug or alcohol intoxication', x.stm && 'short-term memory deficit', x.trauma && 'trauma above the clavicles', x.seizure && 'seizure'].filter(Boolean) as string[];
  return { fired, ct: fired.length > 0 };
}

/** BTF 2016 SBP floor by age (Level III): >=100 mmHg at 50-69 y; >=110 mmHg at 15-49 y or >70 y. */
export const btfSbp = (age: number) => (age >= 50 && age <= 69 ? 100 : 110);

/* ───────────── Headache calendar (one 30-day month) */

export interface DayMark { headache: boolean; migrainous: boolean; triptan: boolean; simple: boolean; opioid: boolean }
export function calendarSummary(days: DayMark[]) {
  const hd = days.filter((d) => d.headache).length;
  const mig = days.filter((d) => d.headache && d.migrainous).length;
  const trip = days.filter((d) => d.triptan).length;
  const simple = days.filter((d) => d.simple).length;
  const opi = days.filter((d) => d.opioid).length;
  const acuteDays = days.filter((d) => d.triptan || d.simple || d.opioid).length;
  const tripOver = trip >= 10;
  const opiOver = opi >= 10;
  const simpleOver = simple >= 15;
  const comboDays = days.filter((d) => [d.triptan, d.simple, d.opioid].filter(Boolean).length > 0).length;
  const multiOver = !tripOver && !opiOver && !simpleOver && comboDays >= 10 && [trip, simple, opi].filter((n) => n > 0).length >= 2;
  const overuse = tripOver || opiOver || simpleOver || multiOver;
  return { hd, mig, trip, simple, opi, acuteDays, tripOver, opiOver, simpleOver, multiOver, overuse, chronicMigraine: hd >= 15 && mig >= 8, moh: hd >= 15 && overuse };
}

/* ───────────── ICHD-3 classifier */

export interface IchdIn {
  attacks: number; durationH: number; age: number;
  unilateral: boolean; pulsating: boolean; intensity: 'mild' | 'moderate' | 'severe'; aggravated: boolean;
  nausea: boolean; photo: boolean; phono: boolean;
  auraSymptoms: number; auraChars: number;
  orbital: boolean; autonomic: boolean; restless: boolean; perDay: number;
}
export function ichd(x: IchdIn) {
  const modSev = x.intensity !== 'mild';
  const pain = [x.unilateral, x.pulsating, modSev, x.aggravated].filter(Boolean).length;
  const assoc = x.nausea || (x.photo && x.phono);
  const minH = x.age < 18 ? 2 : 4;
  const durMin = x.durationH * 60;
  const mwoa = { A: x.attacks >= 5, B: x.durationH >= minH && x.durationH <= 72, C: pain >= 2, D: assoc };
  const mwa = { A: x.attacks >= 2, B: x.auraSymptoms >= 1, C: x.auraChars >= 3 };
  const cluster = { A: x.attacks >= 5, B: x.orbital && x.unilateral && x.intensity === 'severe' && durMin >= 15 && durMin <= 180, C: x.autonomic || x.restless, D: x.perDay >= 0.5 && x.perDay <= 8 };
  const tthC = [!x.unilateral, !x.pulsating, x.intensity !== 'severe', !x.aggravated].filter(Boolean).length;
  const tth = { A: x.attacks >= 10, B: durMin >= 30 && x.durationH <= 168, C: tthC >= 2, D: !x.nausea && !(x.photo && x.phono) };
  const all = (o: Record<string, boolean>) => Object.values(o).every(Boolean);
  return { pain, tthC, mwoa, mwa, cluster, tth, isMwoa: all(mwoa), isMwa: all(mwa), isCluster: all(cluster), isTth: all(tth) };
}


/* ───────────── Coma localization (schematic teaching model) */

export type Level = 'hemispheres' | 'diencephalon' | 'midbrain' | 'pons' | 'medulla' | 'metabolic';
export interface ComaIn {
  pupils: 'small-reactive' | 'midposition-fixed' | 'pinpoint' | 'unilateral-dilated' | 'normal-reactive';
  occ: 'intact' | 'absent' | 'dysconjugate';
  corneal: boolean;
  motor: 'localizes' | 'decorticate' | 'decerebrate' | 'none';
  breathing: 'normal' | 'cheyne-stokes' | 'cnh' | 'apneustic' | 'ataxic' | 'apnea';
}
/** Deepest level implied by each finding; the lowest level wins. Returns level index 0-5 and reasons. */
const LEVELS: Level[] = ['metabolic', 'hemispheres', 'diencephalon', 'midbrain', 'pons', 'medulla'];
export function comaLevel(x: ComaIn) {
  const hits: { level: Level; why: string }[] = [];
  const pupil: Record<ComaIn['pupils'], [Level, string]> = {
    'normal-reactive': ['hemispheres', 'Reactive pupils: midbrain light reflex intact; consider bihemispheric or toxic-metabolic coma.'],
    'small-reactive': ['diencephalon', 'Small reactive pupils: diencephalic (sympathetic) involvement or metabolic coma.'],
    'midposition-fixed': ['midbrain', 'Midposition fixed pupils: midbrain (both sympathetic and parasympathetic pathways lost).'],
    'pinpoint': ['pons', 'Pinpoint pupils: pons (or opioids, organophosphates).'],
    'unilateral-dilated': ['midbrain', 'Unilateral dilated fixed pupil: third-nerve compression, usually uncal herniation.'],
  };
  hits.push({ level: pupil[x.pupils][0], why: pupil[x.pupils][1] });
  if (x.occ === 'absent') hits.push({ level: 'pons', why: 'Absent oculocephalic responses: pontine gaze pathways (or deep sedation) lost.' });
  else if (x.occ === 'dysconjugate') hits.push({ level: 'midbrain', why: 'Dysconjugate responses: third-nerve or MLF lesion in the midbrain or pons.' });
  else hits.push({ level: 'hemispheres', why: 'Full conjugate oculocephalic responses: brainstem from midbrain to pons is intact.' });
  if (!x.corneal) hits.push({ level: 'pons', why: 'Absent corneal reflex: pontine arc (CN V in, CN VII out).' });
  const motor: Record<ComaIn['motor'], [Level, string]> = {
    localizes: ['hemispheres', 'Localizing to pain: corticospinal pathways working.'],
    decorticate: ['diencephalon', 'Decorticate (arm flexion, leg extension): hemispheres or diencephalon, upper brainstem spared.'],
    decerebrate: ['midbrain', 'Decerebrate (extension, internal rotation): midbrain or upper pons.'],
    none: ['pons', 'No motor response: lower brainstem, deep sedation, or spinal injury.'],
  };
  hits.push({ level: motor[x.motor][0], why: motor[x.motor][1] });
  const br: Record<ComaIn['breathing'], [Level, string]> = {
    normal: ['hemispheres', 'Regular breathing: no breathing-pattern clue.'],
    'cheyne-stokes': ['diencephalon', 'Cheyne-Stokes: bilateral hemispheric or diencephalic dysfunction.'],
    cnh: ['midbrain', 'Central neurogenic hyperventilation (over 25/min): midbrain or upper pons.'],
    apneustic: ['pons', 'Apneustic breathing (inspiratory pauses): pons.'],
    ataxic: ['medulla', 'Ataxic (Biot) breathing: medulla; apnea is close.'],
    apnea: ['medulla', 'Apnea: medullary respiratory centers.'],
  };
  hits.push({ level: br[x.breathing][0], why: br[x.breathing][1] });
  const deepest = hits.reduce((m, h) => Math.max(m, LEVELS.indexOf(h.level)), 1);
  const metabolicHint = x.pupils !== 'unilateral-dilated' && x.pupils !== 'midposition-fixed' && x.occ === 'intact' && x.corneal;
  return { level: LEVELS[deepest], index: deepest, hits, metabolicHint };
}

/* ───────────── Apnea test simulation */

/**
 * PaCO2 during apnea: a faster first minute, then a steady rise (mmHg/min).
 * Observed rates vary from 0.5 to 10.5 mmHg/min and are not linear; this is a teaching model.
 */
export function apneaPaco2(baseline: number, rate: number, minutes: number) {
  const r = clamp(rate, 0.5, 10.5);
  const m = clamp(minutes, 0, 30);
  const firstMin = Math.min(m, 1) * r * 2;
  return baseline + firstMin + Math.max(0, m - 1) * r;
}
/** Minutes until the apnea PaCO2 target is reached, in the two-phase model. */
export function apneaMinutes(baseline: number, rate: number) {
  const r = clamp(rate, 0.5, 10.5);
  const need = apneaTarget(baseline) - baseline;
  return need <= 2 * r ? need / (2 * r) : 1 + (need - 2 * r) / r;
}

/* ───────────── Concussion return to sport */

export const RTS_STEPS = ['1', '2A', '2B', '3', '4', '5', '6'] as const;
/** Next step index after a day at step i with a given symptom response (Amsterdam 2022). */
export function rtsNext(i: number, response: 'none' | 'mild' | 'more') {
  const k = Math.round(clamp(i, 0, 6));
  if (response === 'none' || response === 'mild') return Math.min(6, k + 1);
  if (k <= 3) return k; // steps 1-3: stop for the day, retry the same step next day
  return 3; // steps 4-6: back to step 3
}

/* ───────────── Self-tests (hand-worked) */
export const TESTS: SelfTest[] = [
  ['cc CPP: MAP 80, ICP 25 = 55 mmHg', cpp(80, 25), 55, 0],
  ['cc GCS E2 V3 M5 = 10', gcsTotal(2, 3, 5), 10, 0],
  ['cc GCS-P: GCS 6 with both pupils unreactive = 4', gcsP(6, 2), 4, 0],
  ['cc FOUR E1 M2 B4 R1 = 8', fourTotal(1, 2, 4, 1), 8, 0],
  ['cc mannitol 1 g/kg x 70 kg = 70 g', mannitol(70, 1).grams, 70, 0],
  ['cc mannitol 70 g as 20% = 350 mL', mannitol(70, 1).ml20, 350, 0],
  ['cc 23.4% NaCl = 4.0 mmol Na/mL', naPerMl(23.4), 4.004, 0.01],
  ['cc 23.4% child 20 kg = 10 mL', saline234(20, true).value, 10, 0],
  ['cc 23.4% child 80 kg capped at 30 mL', saline234(80, true).value, 30, 0],
  ['cc 3% saline 15 kg x 5 mL/kg = 75 mL', saline3(15, 5, true).value, 75, 0],
  ['cc calc osm Na 140, glucose 180, BUN 28 = 300', calcOsm(140, 180, 28), 300, 0.01],
  ['cc osmolar gap 320 - 300 = 20', osmGap(320, 140, 180, 28), 20, 0.01],
  ['cc pH at PaCO2 40, HCO3 24 = 7.40', phFrom(40, 24), 7.401, 0.002],
  ['cc apnea target from baseline 40 = 60', apneaTarget(40), 60, 0],
  ['cc apnea target from baseline 45 = 65', apneaTarget(45), 65, 0],
  ['cc minutes 40 -> 60 at 3 mmHg/min = 6.67', minutesToTarget(40, 3), 6.667, 0.01],
  ['cc BTF SBP floor age 55 = 100', btfSbp(55), 100, 0],
  ['cc BTF SBP floor age 30 = 110', btfSbp(30), 110, 0],
  ['cc PVI at E 0.1/mL = 23 mL', pvi(0.1), 23.03, 0.05],
  ['cc apnea model: 40 + 2x3 + 4x3 at 5 min = 58', apneaPaco2(40, 3, 5), 58, 0.001],
  ['cc apnea model minutes 40 -> 60 at 3/min = 5.67', apneaMinutes(40, 3), 5.667, 0.01],
  ['cc coma level: pinpoint pupils = pons (index 4)', comaLevel({ pupils: 'pinpoint', occ: 'intact', corneal: true, motor: 'localizes', breathing: 'normal' }).index, 4, 0],
  ['cc coma level: ataxic breathing = medulla (index 5)', comaLevel({ pupils: 'normal-reactive', occ: 'intact', corneal: true, motor: 'localizes', breathing: 'ataxic' }).index, 5, 0],
  ['cc RTS: symptoms at step 5 -> step 3 (index 3)', rtsNext(5, 'more'), 3, 0],
  ['cc RTS: mild at 2A -> 2B (index 2)', rtsNext(1, 'mild'), 2, 0],
  ['cc TBI severity GCS 10 = moderate', tbiSeverity(10) === 'moderate' ? 1 : 0, 1, 0],
  ['cc CCHR: age 65 alone -> CT', cchr({ gcs2h15: true, openDepressed: false, basal: false, vomit2: false, age65: true, amnesia30: false, dangerous: false }).ct ? 1 : 0, 1, 0],
];
