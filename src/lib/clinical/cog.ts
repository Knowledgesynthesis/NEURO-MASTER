import type { SelfTest } from './types';

/* Domain cog: delirium screens, dementia criteria engines, anti-amyloid eligibility and MRI calendars,
   the MDS Parkinson criteria, a levodopa pharmacokinetic window model and tremor signal generator.
   Every rule here is checked in /mnt/project-files/neuro-work/verified-cog.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ═════════════════════════ Delirium */

/** CAM (Inouye 1990): feature 1 AND 2 AND (3 OR 4). */
export function camPositive(f: { acuteFluct: boolean; inattention: boolean; disorganized: boolean; altered: boolean }) {
  return f.acuteFluct && f.inattention && (f.disorganized || f.altered);
}

/** CAM-ICU (Ely 2001 worksheet). RASS -4/-5: stop and reassess later. */
export type CamIcuOut = { state: 'unable' | 'positive' | 'negative'; f1: boolean; f2: boolean; f3: boolean; f4: boolean };
export function camIcu(rass: number, f1: boolean, letterErrors: number, thinkingErrors: number): CamIcuOut {
  const r = Math.round(clamp(rass, -5, 4));
  const f2 = clamp(letterErrors, 0, 10) > 2;
  const f3 = r !== 0;
  const f4 = clamp(thinkingErrors, 0, 5) > 1;
  if (r <= -4) return { state: 'unable', f1, f2: false, f3, f4: false };
  return { state: f1 && f2 && (f3 || f4) ? 'positive' : 'negative', f1, f2, f3, f4 };
}

export const RASS: { v: number; name: string; desc: string }[] = [
  { v: 4, name: 'Combative', desc: 'Overtly combative or violent; immediate danger to staff.' },
  { v: 3, name: 'Very agitated', desc: 'Pulls or removes tubes or catheters; aggressive.' },
  { v: 2, name: 'Agitated', desc: 'Frequent non-purposeful movement; fights the ventilator.' },
  { v: 1, name: 'Restless', desc: 'Anxious, but movements not aggressive or vigorous.' },
  { v: 0, name: 'Alert and calm', desc: 'Alert and calm.' },
  { v: -1, name: 'Drowsy', desc: 'Not fully alert; sustained eye opening and eye contact to voice for more than 10 s.' },
  { v: -2, name: 'Light sedation', desc: 'Briefly awakens with eye contact to voice, less than 10 s.' },
  { v: -3, name: 'Moderate sedation', desc: 'Movement or eye opening to voice, but no eye contact.' },
  { v: -4, name: 'Deep sedation', desc: 'No response to voice; movement or eye opening to physical stimulation.' },
  { v: -5, name: 'Unarousable', desc: 'No response to voice or physical stimulation.' },
];
export function rassLevel(v: number) {
  const r = Math.round(clamp(v, -5, 4));
  return RASS.find((x) => x.v === r) ?? RASS[4];
}

/** 4AT (the4at.com, CC BY 4.0). Alertness 0/4, AMT4 0/1/2, months backwards 0/1/2, acute change 0/4. */
export function fourAT(a: { alert: number; amt4: number; months: number; acute: number }) {
  const alert = a.alert >= 4 ? 4 : 0;
  const amt4 = Math.round(clamp(a.amt4, 0, 2));
  const months = Math.round(clamp(a.months, 0, 2));
  const acute = a.acute >= 4 ? 4 : 0;
  const total = alert + amt4 + months + acute;
  const band = total >= 4 ? 'delirium' : total >= 1 ? 'cognitive' : 'unlikely';
  return { total, band } as const;
}

/* ═════════════════════════ Dementia */

/** DLB (McKeith 2017). Probable: >=2 core, or 1 core + >=1 indicative biomarker. Possible: 1 core alone, or biomarker(s) alone. */
export function dlbStatus(dementia: boolean, core: number, indicative: number) {
  const c = Math.round(clamp(core, 0, 4));
  const b = Math.round(clamp(indicative, 0, 3));
  if (!dementia) return 'not-met' as const;
  if (c >= 2 || (c >= 1 && b >= 1)) return 'probable' as const;
  if (c === 1 || b >= 1) return 'possible' as const;
  return 'not-met' as const;
}

/** bvFTD (Rascovsky 2011): possible = 3 of 6; probable adds functional decline AND imaging; definite = pathology or mutation. */
export function bvftdStatus(features: number, functionalDecline: boolean, imaging: boolean, pathologyOrGene: boolean) {
  const n = Math.round(clamp(features, 0, 6));
  if (n < 3) return 'not-met' as const;
  if (pathologyOrGene) return 'definite' as const;
  if (functionalDecline && imaging) return 'probable' as const;
  return 'possible' as const;
}

/** Alzheimer's Association 2024: biological stage from amyloid and tau PET. */
export type TauPet = 'none' | 'mtl' | 'moderate' | 'high' | 'unknown';
export function aaBioStage(core1Abnormal: boolean, tauPet: TauPet) {
  if (!core1Abnormal) return { stage: '–', ad: false } as const;
  switch (tauPet) {
    case 'none': return { stage: 'A', ad: true } as const;
    case 'mtl': return { stage: 'B', ad: true } as const;
    case 'moderate': return { stage: 'C', ad: true } as const;
    case 'high': return { stage: 'D', ad: true } as const;
    default: return { stage: '?', ad: true } as const;
  }
}

/** Anti-amyloid eligibility checks drawn from the appropriate-use recommendations (Cummings 2023; Rabinovici 2025) and labels. */
export interface AmyloidInput {
  drug: 'lecanemab' | 'donanemab';
  stage: 'mci' | 'mild' | 'moderate' | 'severe' | 'normal';
  mmse: number;
  amyloid: 'pos' | 'neg' | 'unknown';
  apoe: 'non' | 'het' | 'hom' | 'unknown';
  microbleeds: number;
  siderosis: boolean;
  macrohemorrhage: boolean;
  anticoag: boolean;
  region: 'us' | 'eu';
}
export function amyloidEligibility(x: AmyloidInput) {
  const stops: string[] = [];
  const cautions: string[] = [];
  const mm = Math.round(clamp(x.mmse, 0, 30));
  const lo = x.drug === 'lecanemab' ? 22 : 20;
  const mb = Math.round(clamp(x.microbleeds, 0, 50));
  if (x.stage === 'normal') stops.push('Cognitively unimpaired: treatment is for symptomatic MCI or mild dementia only.');
  if (x.stage === 'moderate' || x.stage === 'severe') stops.push('Moderate or severe dementia: outside the label and trial population.');
  if (mm < lo) stops.push(`MMSE ${mm} is below the AUR range (${lo}-30).`);
  if (x.amyloid === 'neg') stops.push('Amyloid negative: no target for an anti-amyloid antibody.');
  if (x.amyloid === 'unknown') stops.push('Confirm amyloid by PET or CSF before starting (label).');
  if (mb > 4) stops.push(`${mb} microhemorrhages: more than 4 excludes.`);
  if (x.siderosis) stops.push('Superficial siderosis on MRI.');
  if (x.macrohemorrhage) stops.push('Prior macrohemorrhage over 10 mm.');
  if (x.anticoag) stops.push(x.drug === 'lecanemab' ? 'On anticoagulation: the lecanemab AUR says these patients should not receive it.' : 'On anticoagulation: higher hemorrhage risk; the AURs advise against treatment.');
  if (x.apoe === 'unknown') cautions.push('Test APOE genotype before starting (boxed warning).');
  if (x.apoe === 'hom') {
    if (x.region === 'eu') stops.push('EU authorisation excludes APOE e4 homozygotes.');
    else cautions.push(`APOE e4 homozygote: highest ARIA risk (${x.drug === 'lecanemab' ? '45%' : '55%'} any ARIA in the label trial); shared decision with extra MRI vigilance.`);
  }
  if (x.apoe === 'het') cautions.push(`APOE e4 heterozygote: intermediate ARIA risk (${x.drug === 'lecanemab' ? '19%' : '36%'} any ARIA).`);
  if (mb >= 2 && mb <= 4 && x.drug === 'donanemab') cautions.push('2-4 microhemorrhages raised ARIA risk in the donanemab trial.');
  return { eligible: stops.length === 0, stops, cautions };
}

/** MRI calendars: infusion number -> week of treatment. */
export function mriWeeks(drug: 'lecanemab' | 'donanemab', highRisk: boolean) {
  if (drug === 'lecanemab') return [3, 5, 7, 14].map((n) => ({ infusion: n, week: (n - 1) * 2 }));
  const list = highRisk ? [2, 3, 4, 7, 12] : [2, 3, 4, 7];
  return list.map((n) => ({ infusion: n, week: (n - 1) * 4 }));
}
export function infusionWeeks(drug: 'lecanemab' | 'donanemab', upTo = 30) {
  const step = drug === 'lecanemab' ? 2 : 4;
  const out: number[] = [];
  for (let w = 0; w <= upTo; w += step) out.push(w);
  return out;
}
export function donanemabDose(infusion: number) {
  const n = Math.round(clamp(infusion, 1, 100));
  return n === 1 ? 350 : n === 2 ? 700 : n === 3 ? 1050 : 1400;
}

/** Illustrative cognitive trajectories (0-30 score-like scale) over years. Shapes only, not normative data. */
export type Traj = 'aging' | 'mci' | 'ad' | 'dlb' | 'vascular' | 'nph' | 'delirium';
export function trajectory(kind: Traj, years: number): number {
  const t = clamp(years, 0, 10);
  switch (kind) {
    case 'aging': return 29 - 0.12 * t;
    case 'mci': return 28 - 0.25 * t - 0.12 * Math.max(0, t - 4) ** 1.3;
    case 'ad': return Math.max(0, 28 - 0.25 * t - 0.09 * t * t);
    case 'dlb': return Math.max(0, 27 - 1.6 * t + 2.2 * Math.sin(t * 7.3) * Math.min(1, t));
    case 'vascular': {
      const steps = [2, 4.5, 7.2].filter((s) => t >= s).length;
      return Math.max(0, 28 - 0.15 * t - 4 * steps);
    }
    case 'nph': return t < 6 ? 27 - 1.4 * t : 27 - 1.4 * 6 + 5.5 * (1 - Math.exp(-(t - 6) * 3)) - 0.2 * (t - 6);
    case 'delirium': {
      const dip = 13 * Math.exp(-(((t - 3) / 0.25) ** 2));
      return 28.5 - 0.12 * t - dip - (t > 3.3 ? 2.5 : 0);
    }
  }
}

/* ═════════════════════════ Parkinson disease */

/** MDS 2015: clinically established = no exclusion, >=2 supportive, no red flags; probable = no exclusion, red flags <=2 and counterbalanced by an equal number of supportive criteria. */
export function mdsStatus(parkinsonism: boolean, exclusions: number, redFlags: number, supportive: number) {
  const ex = Math.round(clamp(exclusions, 0, 9));
  const rf = Math.round(clamp(redFlags, 0, 10));
  const sp = Math.round(clamp(supportive, 0, 4));
  if (!parkinsonism) return 'no-parkinsonism' as const;
  if (ex > 0) return 'excluded' as const;
  if (rf === 0 && sp >= 2) return 'established' as const;
  if (rf <= 2 && sp >= rf) return 'probable' as const;
  return 'not-met' as const;
}

/** Levodopa one-compartment oral model (Bateman). Units are relative (1 = peak of one 100 mg IR dose). */
export interface LdOpts { doseMg: number; intervalH: number; doses: number; comt: boolean; maob: boolean; form: 'ir' | 'cr' | 'infusion' }
const KE = Math.LN2 / 1.5; // carbidopa-levodopa t1/2 ~1.5 h (label)
export function ldParams(form: LdOpts['form'], comt: boolean) {
  const ka = form === 'cr' ? 1.0 : 4.0;
  const ke = comt ? KE / 1.5 : KE;
  const f = form === 'cr' ? 0.7 : 1;
  return { ka, ke, f };
}
export function tmaxOf(ka: number, ke: number) {
  if (Math.abs(ka - ke) < 1e-6) return 1 / ka;
  return Math.log(ka / ke) / (ka - ke);
}
const NORM = (() => {
  const { ka, ke } = ldParams('ir', false);
  const tm = tmaxOf(ka, ke);
  return (ka / (ka - ke)) * (Math.exp(-ke * tm) - Math.exp(-ka * tm));
})();
export function singleDose(t: number, doseMg: number, form: LdOpts['form'], comt: boolean) {
  if (t < 0) return 0;
  const { ka, ke, f } = ldParams(form, comt);
  const c = ((f * ka) / (ka - ke)) * (Math.exp(-ke * t) - Math.exp(-ka * t));
  return (clamp(doseMg, 0, 400) / 100) * (c / NORM);
}
/** Plasma level at time t (hours after the first morning dose). */
export function levodopaLevel(t: number, o: LdOpts) {
  if (t < 0) return 0;
  if (o.form === 'infusion') {
    // 24-h subcutaneous infusion at steady state: the same daily levodopa delivered as a flat level
    const daily = clamp(o.doseMg, 0, 400) * Math.round(clamp(o.doses, 1, 10));
    const ke = o.comt ? KE / 1.5 : KE;
    const rate = daily / 16 / 100;
    return (rate / ke / NORM) * 1.15;
  }
  const n = Math.round(clamp(o.doses, 1, 10));
  const iv = clamp(o.intervalH, 1, 8);
  let c = 0;
  for (let k = 0; k < n; k++) c += singleDose(t - k * iv, o.doseMg, o.form, o.comt);
  return c;
}
/** Therapeutic window by disease stage (1 = early, 5 = advanced): OFF threshold rises, dyskinesia threshold falls. */
export function windowFor(stage: number, maob: boolean) {
  const s = clamp(stage, 1, 5);
  const off = 0.25 + 0.14 * (s - 1) - (maob ? 0.06 : 0);
  const dysk = 3.2 - 0.5 * (s - 1);
  return { offT: Math.max(0.05, off), dyskT: Math.max(off + 0.15, dysk) };
}
export function levodopaDay(o: LdOpts, stage: number, hours = 16, step = 0.05) {
  const w = windowFor(stage, o.maob);
  const pts: [number, number][] = [];
  let on = 0, off = 0, dysk = 0, peak = 0, tPeak = 0;
  const N = Math.round(hours / step);
  for (let i = 0; i <= N; i++) {
    const t = i * step;
    const c = levodopaLevel(t, o);
    pts.push([t, c]);
    if (c > peak) { peak = c; tPeak = t; }
    if (i === N) break;
    if (c < w.offT) off += step; else if (c > w.dyskT) dysk += step; else on += step;
  }
  return { pts, on: r2(on), off: r2(off), dysk: r2(dysk), peak: r2(peak), tPeak: r2(tPeak), ...w };
}

/* ───────────── Tremor signal generator (deterministic) */
function rng(seed: number) {
  let s = ((Math.floor(fin(seed, 1)) % 2147483647) + 2147483647) % 2147483647 || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
export interface TremorSpec { hz: number; amp: number; jitter: number; noise: number; envelope?: (t: number) => number; drift?: (t: number) => number }
/** Accelerometer-like trace sampled at fs Hz for dur seconds. */
export function tremorSignal(spec: TremorSpec, dur = 4, fs = 200, seed = 11) {
  const r = rng(seed);
  const F = clamp(fs, 20, 1000);
  const n = Math.round(clamp(dur, 0.5, 20) * F);
  const dt = 1 / F;
  const out: [number, number][] = [];
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    const f = Math.max(0.2, (spec.drift ? spec.drift(t) : spec.hz) + spec.jitter * (r() - 0.5));
    phase += 2 * Math.PI * f * dt;
    const env = spec.envelope ? spec.envelope(t) : 1;
    out.push([t, spec.amp * env * Math.sin(phase) + spec.noise * (r() - 0.5)]);
  }
  return out;
}
/** Frequency estimate from upward zero crossings (after removing the mean), ignoring crossings closer than minGap s. */
export function estimateHz(sig: [number, number][], minGap = 0.04) {
  if (sig.length < 3) return 0;
  const mean = sig.reduce((s, p) => s + p[1], 0) / sig.length;
  const ups: number[] = [];
  for (let i = 1; i < sig.length; i++) {
    const a = sig[i - 1][1] - mean, b = sig[i][1] - mean;
    if (a < 0 && b >= 0) {
      const t = sig[i - 1][0] + (sig[i][0] - sig[i - 1][0]) * (-a / (b - a || 1));
      if (!ups.length || t - ups[ups.length - 1] >= minGap) ups.push(t);
    }
  }
  if (ups.length < 2) return 0;
  return r2((ups.length - 1) / (ups[ups.length - 1] - ups[0]));
}

/* ═════════════════════════ Self-tests (hand-worked) */
const irDay: LdOpts = { doseMg: 100, intervalH: 4, doses: 4, comt: false, maob: false, form: 'ir' };
export const TESTS: SelfTest[] = [
  ['CAM 1+2+3 = delirium', camPositive({ acuteFluct: true, inattention: true, disorganized: true, altered: false }) ? 1 : 0, 1, 0],
  ['CAM 1+2+4 = delirium', camPositive({ acuteFluct: true, inattention: true, disorganized: false, altered: true }) ? 1 : 0, 1, 0],
  ['CAM 1+2 alone = not delirium', camPositive({ acuteFluct: true, inattention: true, disorganized: false, altered: false }) ? 1 : 0, 0, 0],
  ['CAM 1+3+4 without inattention = not delirium', camPositive({ acuteFluct: true, inattention: false, disorganized: true, altered: true }) ? 1 : 0, 0, 0],
  ['CAM-ICU RASS -4 = unable to assess', camIcu(-4, true, 5, 3).state === 'unable' ? 1 : 0, 1, 0],
  ['CAM-ICU RASS -2, 3 letter errors, feature 1 = positive', camIcu(-2, true, 3, 0).state === 'positive' ? 1 : 0, 1, 0],
  ['CAM-ICU RASS 0, 2 letter errors = negative (needs >2)', camIcu(0, true, 2, 4).state === 'negative' ? 1 : 0, 1, 0],
  ['4AT all abnormal = 4+2+2+4 = 12', fourAT({ alert: 4, amt4: 2, months: 2, acute: 4 }).total, 12, 0],
  ['4AT AMT4 1 mistake + months 1 = 2', fourAT({ alert: 0, amt4: 1, months: 1, acute: 0 }).total, 2, 0],
  ['4AT acute change alone = 4 (delirium band)', fourAT({ alert: 0, amt4: 0, months: 0, acute: 4 }).band === 'delirium' ? 1 : 0, 1, 0],
  ['DLB 2 core = probable', dlbStatus(true, 2, 0) === 'probable' ? 1 : 0, 1, 0],
  ['DLB 1 core + 1 indicative = probable', dlbStatus(true, 1, 1) === 'probable' ? 1 : 0, 1, 0],
  ['DLB biomarker alone = possible, never probable', dlbStatus(true, 0, 3) === 'possible' ? 1 : 0, 1, 0],
  ['bvFTD 3 of 6 = possible', bvftdStatus(3, false, false, false) === 'possible' ? 1 : 0, 1, 0],
  ['bvFTD 2 of 6 = not met', bvftdStatus(2, true, true, false) === 'not-met' ? 1 : 0, 1, 0],
  ['bvFTD 4 + decline + imaging = probable', bvftdStatus(4, true, true, false) === 'probable' ? 1 : 0, 1, 0],
  ['MDS 0 red flags, 2 supportive = established', mdsStatus(true, 0, 0, 2) === 'established' ? 1 : 0, 1, 0],
  ['MDS 1 red flag, 3 supportive = probable (established needs no red flags)', mdsStatus(true, 0, 1, 3) === 'probable' ? 1 : 0, 1, 0],
  ['MDS 2 red flags, 1 supportive = not met', mdsStatus(true, 0, 2, 1) === 'not-met' ? 1 : 0, 1, 0],
  ['MDS 3 red flags, 4 supportive = not met', mdsStatus(true, 0, 3, 4) === 'not-met' ? 1 : 0, 1, 0],
  ['MDS any absolute exclusion = excluded', mdsStatus(true, 1, 0, 4) === 'excluded' ? 1 : 0, 1, 0],
  ['Levodopa IR tmax 0.61 h (ka 4/h, t1/2 1.5 h)', r2(tmaxOf(4, Math.LN2 / 1.5)), 0.61, 0.02],
  ['Single 100 mg IR dose peaks at 1.0 relative unit', r2(singleDose(tmaxOf(4, Math.LN2 / 1.5), 100, 'ir', false)), 1, 0.01],
  ['First-dose peak time within 0.5-1 h', levodopaDay({ ...irDay, doses: 1 }, 1).tPeak, 0.6, 0.11],
  ['Lecanemab MRI before 14th infusion = week 26', mriWeeks('lecanemab', false)[3].week, 26, 0],
  ['Donanemab 3rd infusion = 1050 mg', donanemabDose(3), 1050, 0],
  ['Tremor generator 5 Hz -> estimate 5 Hz', estimateHz(tremorSignal({ hz: 5, amp: 1, jitter: 0, noise: 0 }, 4, 200, 3)), 5, 0.15],
  ['Tremor generator 10 Hz with noise -> about 10 Hz', estimateHz(tremorSignal({ hz: 10, amp: 1, jitter: 0.2, noise: 0.1 }, 4, 400, 5)), 10, 0.5],
];
