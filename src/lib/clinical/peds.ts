/* Pediatric neurology math: febrile seizure classification, Berg recurrence, neonatal and IESS dosing,
   PECARN head trauma, TEN-4-FACESp, WHO head circumference LMS z-scores, pediatric GCS, SMA type,
   and a deterministic pediatric EEG generator. Pure functions, no React.
   Checked facts: /mnt/project-files/neuro-work/verified-peds.md */
import type { SelfTest } from './types';

export const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── Febrile seizures (AAP 2008/2011) */
export interface FsInput {
  ageMonths: number; tempC: number; durationMin: number; focal: boolean; recur24h: boolean;
  cnsSigns: boolean; priorAfebrile: boolean; metabolic: boolean;
  meningealSigns: boolean; immunIncomplete: boolean; onAntibiotics: boolean;
}
export type FsKind = 'simple' | 'complex' | 'status' | 'not-fs';
export interface FsResult { kind: FsKind; why: string[]; lp: 'perform' | 'option' | 'not-routine'; lpWhy: string[] }

export function fsClassify(i: FsInput): FsResult {
  const why: string[] = [];
  const age = clamp(i.ageMonths, 0, 216);
  const t = clamp(i.tempC, 34, 43);
  const dur = clamp(i.durationMin, 0, 180);
  let excluded = false;
  if (age < 6 || age > 60) { excluded = true; why.push(`Age ${age} months is outside 6-60 months.`); }
  if (t < 38) { excluded = true; why.push(`Temperature ${t.toFixed(1)} °C is below 38.0 °C.`); }
  if (i.cnsSigns) { excluded = true; why.push('Signs of CNS infection: treat as meningitis or encephalitis until proven otherwise.'); }
  if (i.priorAfebrile) { excluded = true; why.push('A prior afebrile seizure excludes febrile seizure: this is epilepsy with a fever-provoked seizure.'); }
  if (i.metabolic) { excluded = true; why.push('A metabolic cause (for example hypoglycemia or hyponatremia) excludes febrile seizure.'); }
  const lpWhy: string[] = [];
  let lp: FsResult['lp'] = 'not-routine';
  if (i.meningealSigns || i.cnsSigns) { lp = 'perform'; lpWhy.push('Meningeal signs or symptoms of concern: perform LP.'); }
  else {
    if (age >= 6 && age <= 12 && i.immunIncomplete) { lp = 'option'; lpWhy.push('6-12 months with Hib or pneumococcal immunization deficient or unknown: LP is an option.'); }
    if (i.onAntibiotics) { lp = 'option'; lpWhy.push('Pretreated with antibiotics (may mask meningitis): LP is an option.'); }
  }
  if (!lpWhy.length) lpWhy.push('Well child without meningeal signs: LP not routine; find the fever source.');
  if (excluded) return { kind: 'not-fs', why, lp, lpWhy };
  if (dur > 30) { why.push(`Duration ${dur} min (>30 min): febrile status epilepticus, the most severe complex febrile seizure.`); return { kind: 'status', why, lp, lpWhy }; }
  const cx: string[] = [];
  if (dur >= 15) cx.push(`lasted ${dur} min (≥15 min)`);
  if (i.focal) cx.push('focal features');
  if (i.recur24h) cx.push('recurred within 24 h');
  if (cx.length) { why.push(`Complex: ${cx.join(', ')}.`); return { kind: 'complex', why, lp, lpWhy }; }
  why.push('Generalized, under 15 min, single in 24 h, 6-60 months, ≥38.0 °C, no CNS infection, metabolic cause or prior afebrile seizure.');
  return { kind: 'simple', why, lp, lpWhy };
}
export const FS_CODE: Record<FsKind, number> = { 'not-fs': 0, simple: 1, complex: 2, status: 3 };

/* ───────────── Berg 1997 recurrence (AFP 2020 table) */
export const BERG_PCT = [13, 23, 32, 62, 76] as const;
export interface BergInput { under18mo: boolean; tempUnder40: boolean; feverUnder1h: boolean; familyHx: boolean }
export const bergCount = (b: BergInput) => [b.under18mo, b.tempUnder40, b.feverUnder1h, b.familyHx].filter(Boolean).length;
export const bergRisk = (b: BergInput) => BERG_PCT[bergCount(b)];
/** Later epilepsy risk (AFP 2019): simple 2.4%, complex 6-8% (midpoint 7). */
export const epilepsyRiskAfterFs = (complex: boolean) => (complex ? 7 : 2.4);

/* ───────────── Neonatal seizures: phenobarbital (ILAE 2023 first line; NEOLEV2 dosing) */
export interface PbPlan { load: number; extra: number; total: number; totalMgKg: number; maint: number; capped: boolean }
export function pbLoad(weightKg: number, extraMgKg = 0): PbPlan {
  const w = clamp(weightKg, 0.4, 6);
  const ex = clamp(extraMgKg, 0, 40);
  const totalMgKg = Math.min(40, 20 + ex);
  return { load: r1(20 * w), extra: r1((totalMgKg - 20) * w), total: r1(totalMgKg * w), totalMgKg, maint: r1(1.5 * w), capped: 20 + ex > 40 };
}
export const levLoad = (weightKg: number, step2 = false) => r1(clamp(weightKg, 0.4, 6) * (step2 ? 60 : 40));

/* ───────────── IESS hormonal and vigabatrin dosing */
/** Prednisolone (ICISS/UKISS): 10 mg QID = 40 mg/day for 14 days; if spasms on day 7 (or recur days 8-14), 20 mg TID = 60 mg/day. */
export const predIess = (spasmsAtDay7: boolean) => (spasmsAtDay7 ? 60 : 40);
/** Vigabatrin (label, IS 1 month-2 y): start 50 mg/kg/day, titrate 25-50 every 3 days, max 150 mg/kg/day, in 2 doses. */
export function vgbDose(weightKg: number, mgPerKgDay: number) {
  const w = clamp(weightKg, 2, 20);
  const d = clamp(mgPerKgDay, 50, 150);
  return { mgPerKgDay: d, dailyMg: Math.round(w * d), perDoseMg: Math.round((w * d) / 2) };
}
/** Days to reach a target vigabatrin dose from 50 mg/kg/day in 50 mg/kg/day steps every 3 days. */
export const vgbDaysToTarget = (target: number) => Math.ceil((clamp(target, 50, 150) - 50) / 50) * 3;

/* ───────────── PECARN head trauma (Kuppermann 2009) */
export type AgeBand = 'under2' | 'over2';
export interface PecarnInput {
  band: AgeBand; gcs14OrAms: boolean;
  skullFx: boolean; // palpable skull fracture (<2) or signs of basilar fracture (≥2)
  loc: boolean; // LOC ≥5 s (<2) or any LOC (≥2)
  severeMech: boolean;
  hematomaNonFrontal: boolean; // <2 only
  notActingNormal: boolean; // <2 only
  vomiting: boolean; // ≥2 only
  severeHeadache: boolean; // ≥2 only
}
export interface PecarnResult { tier: 0 | 1 | 2; risk: string; rec: string; fired: string[] }
export const PECARN_RISK = { under2: ['<0.02%', '0.9%', '4.4%'], over2: ['<0.05%', '0.9%', '4.3%'] } as const;
export function pecarn(i: PecarnInput): PecarnResult {
  const u2 = i.band === 'under2';
  const high: string[] = [];
  if (i.gcs14OrAms) high.push('GCS 14 or altered mental status');
  if (i.skullFx) high.push(u2 ? 'Palpable skull fracture' : 'Signs of basilar skull fracture');
  if (high.length) return { tier: 2, risk: PECARN_RISK[i.band][2], rec: 'CT recommended.', fired: high };
  const mid: string[] = [];
  if (i.loc) mid.push(u2 ? 'LOC ≥5 s' : 'Any LOC');
  if (i.severeMech) mid.push('Severe mechanism');
  if (u2) {
    if (i.hematomaNonFrontal) mid.push('Occipital, parietal or temporal scalp hematoma');
    if (i.notActingNormal) mid.push('Not acting normally per parent');
  } else {
    if (i.vomiting) mid.push('Vomiting');
    if (i.severeHeadache) mid.push('Severe headache');
  }
  if (mid.length) return { tier: 1, risk: PECARN_RISK[i.band][1], rec: 'Observation versus CT: weigh clinical experience, single vs multiple findings, worsening during observation, age and parental preference.', fired: mid };
  return { tier: 0, risk: PECARN_RISK[i.band][0], rec: 'CT not recommended.', fired: [] };
}

/* ───────────── TEN-4-FACESp (Pierce 2021) */
export type Region = 'torso' | 'ear' | 'neck' | 'frenulum' | 'jaw' | 'cheek' | 'eyelid' | 'subconj' | 'forehead' | 'shin' | 'knee' | 'arm' | 'hand';
export const TEN4_REGIONS: Region[] = ['torso', 'ear', 'neck', 'frenulum', 'jaw', 'cheek', 'eyelid', 'subconj'];
export function ten4(ageMonths: number, bruised: Region[], patterned: boolean) {
  const age = clamp(ageMonths, 0, 120);
  if (age >= 48) return { applies: false, positive: false, hits: [] as string[] };
  const hits: string[] = [];
  const keyed = bruised.filter((r) => TEN4_REGIONS.includes(r));
  if (keyed.length) hits.push(`Bruise in a TEN-FACES region: ${keyed.join(', ')}`);
  if (age < 5 && bruised.length) hits.push('Any bruise at age ≤4.99 months');
  if (patterned) hits.push('Patterned bruise');
  return { applies: true, positive: hits.length > 0, hits };
}

/* ───────────── WHO head circumference-for-age LMS (0-60 months; L = 1 throughout) */
// [M, S] per completed month 0..60. Source: WHO Child Growth Standards tables.
const HC_BOYS: [number, number][] = [
  [34.4618, 0.03686], [37.2759, 0.03133], [39.1285, 0.02997], [40.5135, 0.02918], [41.6317, 0.02868], [42.5576, 0.02837], [43.3306, 0.02817], [43.9803, 0.02804], [44.53, 0.02796], [44.9998, 0.02792],
  [45.4051, 0.0279], [45.7573, 0.02789], [46.0661, 0.02789], [46.3395, 0.02789], [46.5844, 0.02791], [46.806, 0.02792], [47.0088, 0.02795], [47.1962, 0.02797], [47.3711, 0.028], [47.5357, 0.02803],
  [47.6919, 0.02806], [47.8408, 0.0281], [47.9833, 0.02813], [48.1201, 0.02817], [48.2515, 0.02821], [48.3777, 0.02825], [48.4989, 0.0283], [48.6151, 0.02834], [48.7264, 0.02838], [48.8331, 0.02842],
  [48.9351, 0.02847], [49.0327, 0.02851], [49.126, 0.02855], [49.2153, 0.02859], [49.3007, 0.02863], [49.3826, 0.02867], [49.4612, 0.02871], [49.5367, 0.02875], [49.6093, 0.02878], [49.6791, 0.02882],
  [49.7465, 0.02886], [49.8116, 0.02889], [49.8745, 0.02893], [49.9354, 0.02896], [49.9942, 0.02899], [50.0512, 0.02903], [50.1064, 0.02906], [50.1598, 0.02909], [50.2115, 0.02912], [50.2617, 0.02915],
  [50.3105, 0.02918], [50.3578, 0.02921], [50.4039, 0.02924], [50.4488, 0.02927], [50.4926, 0.02929], [50.5354, 0.02932], [50.5772, 0.02935], [50.6183, 0.02938], [50.6587, 0.0294], [50.6984, 0.02943],
  [50.7375, 0.02946],
];
const HC_GIRLS: [number, number][] = [
  [33.8787, 0.03496], [36.5463, 0.0321], [38.2521, 0.03168], [39.5328, 0.0314], [40.5817, 0.03119], [41.459, 0.03102], [42.1995, 0.03087], [42.829, 0.03075], [43.3671, 0.03063], [43.83, 0.03053],
  [44.2319, 0.03044], [44.5844, 0.03035], [44.8965, 0.03027], [45.1752, 0.03019], [45.4265, 0.03012], [45.6551, 0.03006], [45.865, 0.02999], [46.0598, 0.02993], [46.2424, 0.02987], [46.4152, 0.02982],
  [46.5801, 0.02977], [46.7384, 0.02972], [46.8913, 0.02967], [47.0391, 0.02962], [47.1822, 0.02957], [47.3204, 0.02953], [47.4536, 0.02949], [47.5817, 0.02945], [47.7045, 0.02941], [47.8219, 0.02937],
  [47.934, 0.02933], [48.041, 0.02929], [48.1432, 0.02926], [48.2408, 0.02922], [48.3343, 0.02919], [48.4239, 0.02915], [48.5099, 0.02912], [48.5926, 0.02909], [48.6722, 0.02906], [48.7489, 0.02903],
  [48.8228, 0.029], [48.8941, 0.02897], [48.9629, 0.02894], [49.0294, 0.02891], [49.0937, 0.02888], [49.156, 0.02886], [49.2164, 0.02883], [49.2751, 0.0288], [49.3321, 0.02878], [49.3877, 0.02875],
  [49.4419, 0.02873], [49.4947, 0.0287], [49.5464, 0.02868], [49.5969, 0.02865], [49.6464, 0.02863], [49.6947, 0.02861], [49.7421, 0.02859], [49.7885, 0.02856], [49.8341, 0.02854], [49.8789, 0.02852],
  [49.9229, 0.0285],
];
export type Sex = 'boy' | 'girl';
/** LMS at a (possibly fractional) age in months, linear interpolation between monthly rows. */
export function hcLms(sex: Sex, ageMonths: number): { L: number; M: number; S: number } {
  const tab = sex === 'boy' ? HC_BOYS : HC_GIRLS;
  const a = clamp(ageMonths, 0, 60);
  const i = Math.min(59, Math.floor(a));
  const f = a - i;
  const [m0, s0] = tab[i];
  const [m1, s1] = tab[i + 1];
  return { L: 1, M: m0 + f * (m1 - m0), S: s0 + f * (s1 - s0) };
}
/** WHO z-score; with L = 1 this is (x/M - 1)/S. */
export function hcZ(sex: Sex, ageMonths: number, hcCm: number) {
  const { L, M, S } = hcLms(sex, ageMonths);
  const x = clamp(hcCm, 20, 70);
  return (Math.pow(x / M, L) - 1) / (L * S);
}
/** Head circumference at a given z (L = 1): M(1 + zS). */
export const hcAtZ = (sex: Sex, ageMonths: number, z: number) => { const { M, S } = hcLms(sex, ageMonths); return M * (1 + clamp(z, -5, 5) * S); };
/** Standard normal CDF (Abramowitz-Stegun 26.2.17). */
export function normCdf(z: number) {
  const x = clamp(z, -8, 8);
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
export function hcCategory(z: number) {
  if (z < -3) return { label: 'Severe microcephaly (< -3 SD)', tone: 'stop' as const };
  if (z < -2) return { label: 'Microcephaly (< -2 SD)', tone: 'warn' as const };
  if (z > 2) return { label: 'Macrocephaly (> +2 SD)', tone: 'warn' as const };
  return { label: 'Within ±2 SD', tone: 'ok' as const };
}

/* ───────────── Pediatric GCS */
export const gcsTotal = (e: number, v: number, m: number) => clamp(Math.round(e), 1, 4) + clamp(Math.round(v), 1, 5) + clamp(Math.round(m), 1, 6);
export const tbiSeverity = (gcs: number) => (gcs <= 8 ? 'severe' : gcs <= 12 ? 'moderate' : 'mild');

/* ───────────── SMA: SMN2 copy number and onset */
export type SmaType = 0 | 1 | 2 | 3 | 4;
/** Onset-based type (GeneReviews): prenatal 0, <6 mo I, 6-18 mo II, >18 mo III, adulthood IV. */
export function smaTypeByOnset(onsetMonths: number): SmaType {
  const m = clamp(onsetMonths, -1, 600);
  if (m < 0) return 0;
  if (m < 6) return 1;
  if (m <= 18) return 2;
  if (m < 216) return 3;
  return 4;
}
/** Most likely type for an SMN2 copy number (qualitative correlation; 4 copies -> type III in 88%). */
export const smaTypeByCopies = (copies: number): SmaType => { const c = Math.round(clamp(copies, 1, 5)); return c <= 1 ? 0 : c === 2 ? 1 : c === 3 ? 2 : c === 4 ? 3 : 4; };

/* ───────────── Pediatric EEG generator (deterministic) */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const PED_EL = {
  Fp1: [-0.3, 0.95], Fp2: [0.3, 0.95], F7: [-0.8, 0.55], F3: [-0.4, 0.5], Fz: [0, 0.5], F4: [0.4, 0.5], F8: [0.8, 0.55],
  T3: [-0.95, 0], C3: [-0.45, 0], Cz: [0, 0], C4: [0.45, 0], T4: [0.95, 0],
  T5: [-0.8, -0.55], P3: [-0.4, -0.5], Pz: [0, -0.5], P4: [0.4, -0.5], T6: [0.8, -0.55], O1: [-0.3, -0.95], O2: [0.3, -0.95],
} as const;
export type PedEl = keyof typeof PED_EL;
const EL_NAMES = Object.keys(PED_EL) as PedEl[];
export type PedPair = [PedEl, PedEl];
/** Double banana (bipolar longitudinal), 16 channels. */
export const PED_MONTAGE: PedPair[] = [
  ['Fp1', 'F7'], ['F7', 'T3'], ['T3', 'T5'], ['T5', 'O1'],
  ['Fp1', 'F3'], ['F3', 'C3'], ['C3', 'P3'], ['P3', 'O1'],
  ['Fp2', 'F4'], ['F4', 'C4'], ['C4', 'P4'], ['P4', 'O2'],
  ['Fp2', 'F8'], ['F8', 'T4'], ['T4', 'T6'], ['T6', 'O2'],
];
export type PedPattern = 'normal' | 'hyps' | 'cts' | 'gsw3' | 'sssw' | 'neonatal';
export const PED_PAGE_S = 10;
export interface PedOpts { sleep?: boolean; spasm?: boolean; seed?: number }
const gauss = (t: number, c: number, w: number) => Math.exp(-((t - c) * (t - c)) / (2 * w * w));
const spikeWave = (t: number, c: number, spikeW = 0.018, waveW = 0.09) => -1.0 * gauss(t, c, spikeW) + 0.5 * gauss(t, c + 0.12, waveW);
const fieldAt = (e: PedEl, cx: number, cy: number, sigma: number) => { const [x, y] = PED_EL[e]; return Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sigma * sigma)); };
const elIndex = (e: PedEl) => EL_NAMES.indexOf(e);

interface Tables { phase: number[][]; spikes: { t: number; e: number; a: number }[] }
const tableCache = new Map<string, Tables>();
function tables(p: PedPattern, seed: number): Tables {
  const key = `${p}:${seed}`;
  const hit = tableCache.get(key);
  if (hit) return hit;
  const rnd = mulberry32(seed * 7919 + p.length * 131);
  const phase = EL_NAMES.map(() => [0, 1, 2, 3, 4, 5].map(() => rnd() * Math.PI * 2));
  const spikes: { t: number; e: number; a: number }[] = [];
  if (p === 'hyps') for (let k = 0; k < 26; k++) spikes.push({ t: rnd() * PED_PAGE_S, e: Math.floor(rnd() * EL_NAMES.length), a: 0.6 + rnd() * 0.6 });
  if (p === 'cts') { let t = 0.8; while (t < PED_PAGE_S - 0.3) { spikes.push({ t, e: 0, a: 0.8 + rnd() * 0.4 }); t += 0.9 + rnd() * 1.1; } }
  if (p === 'sssw') { let t = 1.0; while (t < PED_PAGE_S - 0.4) { spikes.push({ t, e: 0, a: 0.8 + rnd() * 0.4 }); t += 0.45 + rnd() * 0.15; } }
  const out = { phase, spikes };
  tableCache.set(key, out);
  return out;
}

/** GSW burst window in the absence page (hyperventilation-provoked). */
export const GSW_ON = 3;
export const GSW_OFF = 8.5;
/** Instantaneous spike-wave frequency: starts 3.5 Hz and slows to 2.5 Hz across the burst. */
export const gswFreq = (t: number) => (t < GSW_ON || t > GSW_OFF ? 0 : 3.5 - (t - GSW_ON) / (GSW_OFF - GSW_ON));
/** Neonatal seizure onset in the page: rhythmic discharge at C3 that evolves. */
export const NEO_ON = 1.5;
/** Neonatal discharge frequency (Hz) at time t: 1.5 Hz rising to 2.7 Hz over 5 s. */
export const neoFreq = (t: number) => (t < NEO_ON ? 0 : 1.5 + 1.2 * Math.min(1, (t - NEO_ON) / 5));

/** Potential at one electrode in µV (negative = surface negative, drawn upward). */
export function pedPotential(p: PedPattern, e: PedEl, t: number, opts: PedOpts = {}): number {
  const seed = opts.seed ?? 1;
  const { phase, spikes } = tables(p, seed);
  const ph = phase[elIndex(e)];
  const [x, y] = PED_EL[e];
  const posterior = Math.max(0, -y);
  let v = 0;
  // Background
  if (p === 'neonatal') {
    v += 12 * Math.sin(2 * Math.PI * 1.1 * t + ph[0]) + 6 * Math.sin(2 * Math.PI * 4.3 * t + ph[1]);
  } else if (p === 'hyps') {
    v += 140 * Math.sin(2 * Math.PI * (0.9 + 0.4 * Math.sin(ph[2])) * t + ph[0]) + 90 * Math.sin(2 * Math.PI * (2.1 + 0.6 * Math.cos(ph[3])) * t + ph[1]) + 40 * Math.sin(2 * Math.PI * 3.7 * t + ph[4]);
  } else if (p === 'sssw') {
    v += 30 * Math.sin(2 * Math.PI * 1.6 * t + ph[0]) + 22 * Math.sin(2 * Math.PI * 5 * t + ph[1]);
  } else if (opts.sleep && p === 'cts') {
    v += 45 * Math.sin(2 * Math.PI * 1.4 * t + ph[0]) + 18 * Math.sin(2 * Math.PI * 4.5 * t + ph[1]);
    v += gauss(t, 5.2, 0.35) * Math.sin(2 * Math.PI * 13 * t) * 22 * fieldAt(e, 0, 0.1, 0.6);
  } else {
    // Awake child: posterior dominant rhythm about 8-9 Hz, some theta
    v += (8 + 32 * posterior) * Math.sin(2 * Math.PI * 8.5 * t + ph[0]) + 10 * Math.sin(2 * Math.PI * 5.5 * t + ph[1]) + 4 * Math.sin(2 * Math.PI * 19 * t + ph[2]);
  }
  // Patterns
  if (p === 'hyps') {
    for (const s of spikes) {
      const [sx, sy] = PED_EL[EL_NAMES[s.e]];
      const f = Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / (2 * 0.28 * 0.28));
      if (f > 0.02) v += 260 * s.a * f * spikeWave(t, s.t, 0.02, 0.07);
    }
    if (opts.spasm) {
      // Ictal spasm: generalized slow transient, then electrodecrement with low-amplitude fast activity
      const dec = t > 5.3 && t < 7.3;
      v = dec ? v * 0.08 + 9 * Math.sin(2 * Math.PI * 18 * t + ph[5]) : v + 220 * gauss(t, 5.0, 0.18);
    }
  }
  if (p === 'cts') {
    // Tangential dipole: negative maximum at C3/T3, positive frontally
    const neg = fieldAt(e, -0.7, 0.0, 0.28);
    const pos = fieldAt(e, -0.35, 0.9, 0.3);
    const gain = opts.sleep ? 1 : 0.45;
    const every = opts.sleep ? 1 : 3; // fewer spikes when awake
    spikes.forEach((s, k) => {
      if (k % every) return;
      const w = spikeWave(t, s.t, 0.022, 0.08) * s.a * gain;
      v += 170 * w * neg - 60 * w * pos;
    });
  }
  if (p === 'gsw3' && t >= GSW_ON && t <= GSW_OFF) {
    const span = t - GSW_ON;
    const cycles = 3.5 * span - (span * span) / (2 * (GSW_OFF - GSW_ON));
    const fr = cycles - Math.floor(cycles);
    const local = fr / Math.max(0.5, gswFreq(t));
    const front = 0.2 + 0.8 * fieldAt(e, 0, 0.6, 0.5);
    const env = Math.min(1, span * 4, (GSW_OFF - t) * 4);
    v += 400 * front * env * spikeWave(local, 0.04, 0.016, 0.08);
  }
  if (p === 'sssw') {
    const front = 0.25 + 0.75 * fieldAt(e, 0, 0.55, 0.55);
    for (const s of spikes) v += 170 * s.a * front * (-0.8 * gauss(t, s.t, 0.05) + 0.7 * gauss(t, s.t + 0.2, 0.11));
  }
  if (p === 'neonatal' && t >= NEO_ON) {
    // Focal C3 rhythmic sharp waves: frequency and amplitude evolve (evolution marks an electrographic seizure)
    const span = t - NEO_ON;
    const f = neoFreq(t);
    const amp = 25 + 70 * Math.min(1, span / 4);
    const s5 = Math.min(span, 5);
    const cyc = 1.5 * s5 + (1.2 * s5 * s5) / 10 + (span > 5 ? 2.7 * (span - 5) : 0);
    const local = (cyc - Math.floor(cyc)) / f;
    v += amp * fieldAt(e, -0.45, 0, 0.32) * (-gauss(local, 0.05, 0.035) + 0.45 * gauss(local, 0.17, 0.07));
  }
  return Number.isFinite(v) ? v : 0;
}
/** Average-reference potential: electrode minus the mean of all electrodes. */
export function pedAvgRef(p: PedPattern, e: PedEl, t: number, o: PedOpts = {}) {
  let sum = 0;
  for (const n of EL_NAMES) sum += pedPotential(p, n, t, o);
  return pedPotential(p, e, t, o) - sum / EL_NAMES.length;
}
export const PED_REF_CHANNELS: PedEl[] = ['Fp1', 'F3', 'C3', 'P3', 'O1', 'F7', 'T3', 'T5', 'Fz', 'Cz', 'Pz', 'Fp2', 'F4', 'C4', 'P4', 'O2', 'F8', 'T4', 'T6'];
export const pedBipolar = (p: PedPattern, pair: PedPair, t: number, o: PedOpts = {}) => pedPotential(p, pair[0], t, o) - pedPotential(p, pair[1], t, o);
export function pedTrace(p: PedPattern, pair: PedPair, fs = 128, o: PedOpts = {}): number[] {
  const f = clamp(fs, 32, 256);
  const n = Math.round(PED_PAGE_S * f);
  const out = new Array<number>(n);
  for (let k = 0; k < n; k++) out[k] = pedBipolar(p, pair, k / f, o);
  return out;
}

/* ───────────── IESS: ACTH by body surface area (Acthar label) */
/** Mosteller BSA (m²) from weight (kg) and length (cm). */
export const bsaMosteller = (wKg: number, lenCm: number) => Math.sqrt((clamp(wKg, 1, 30) * clamp(lenCm, 40, 120)) / 3600);
/** Acthar Gel IS: 75 U/m² IM twice daily (150 U/m²/day) for 2 weeks. */
export const acthDose = (wKg: number, lenCm: number) => { const bsa = bsaMosteller(wKg, lenCm); return { bsa, perDoseU: Math.round(75 * bsa), dailyU: Math.round(150 * bsa) }; };

/* ───────────── Syndrome finder (ILAE 2022 features) */
export type OnsetBand = 'neonate' | 'infant' | 'child' | 'teen';
export type SzType = 'neoFocal' | 'spasms' | 'febProlonged' | 'absence' | 'myoclonic' | 'myoAtonic' | 'tonicSleep' | 'facialSleep' | 'gtc';
export type EegPat = 'normal' | 'hyps' | 'cts' | 'gsw3' | 'sssw' | 'psw';
export type Dev = 'normal' | 'impaired';
export interface Syndrome {
  id: string; name: string; onset: string; bands: OnsetBand[]; types: SzType[]; eeg: EegPat[]; dev: Dev | 'either';
  key: string; first: string; avoid: string; src: string[];
}
export const SYNDROMES: Syndrome[] = [
  { id: 'selfne', name: 'Self-limited (familial) neonatal epilepsy', onset: 'Days 2-7 (from 40 wk PMA)', bands: ['neonate'], types: ['neoFocal'], eeg: ['normal'], dev: 'normal', key: 'Focal motor seizures in a well neonate, often a family history; remits by 6 months (most by 6 weeks).', first: 'Treat neonatal seizures (ILAE 2023: phenytoin or carbamazepine when a channelopathy is likely).', avoid: 'Prolonged ASM courses beyond remission.', src: ['pd-ed-selfne', 'pd-ilae-neo2023'] },
  { id: 'iess', name: 'Infantile epileptic spasms syndrome', onset: '1-24 months (peak 3-12)', bands: ['infant'], types: ['spasms'], eeg: ['hyps'], dev: 'impaired', key: 'Clusters of flexor/extensor spasms, often on waking; hypsarrhythmia; plateau or regression (West triad).', first: 'Prednisolone or ACTH; vigabatrin first in tuberous sclerosis; urgent.', avoid: 'Delay: lag to treatment worsens development.', src: ['pd-ed-iess', 'pd-rch-is', 'pd-iciss2017'] },
  { id: 'dravet', name: 'Dravet syndrome', onset: '3-9 months (median 6)', bands: ['infant'], types: ['febProlonged', 'myoclonic', 'gtc'], eeg: ['normal', 'psw'], dev: 'either', key: 'Prolonged febrile and afebrile hemiclonic or generalized seizures in a previously normal infant; later plateau; SCN1A >80%.', first: 'Stiripentol + clobazam, fenfluramine, cannabidiol; rescue plan.', avoid: 'Sodium-channel blockers (carbamazepine, lamotrigine, phenytoin).', src: ['pd-ed-dravet', 'pd-stp-label', 'pd-ffa-label', 'pd-cbd-label'] },
  { id: 'emats', name: 'Epilepsy with myoclonic-atonic seizures', onset: '2-6 y (range 6 months-8 y)', bands: ['infant', 'child'], types: ['myoAtonic', 'myoclonic', 'absence', 'gtc'], eeg: ['psw', 'gsw3'], dev: 'either', key: 'Abrupt onset of multiple generalized seizure types with myoclonic-atonic drops; boys more often; about 5% GLUT1 deficiency.', first: 'Ketogenic diet is particularly useful; test for GLUT1 deficiency.', avoid: 'Missing GLUT1 deficiency.', src: ['pd-ed-emats', 'pd-kd2018'] },
  { id: 'lgs', name: 'Lennox-Gastaut syndrome', onset: '18 months-8 y (peak 3-5)', bands: ['child', 'infant'], types: ['tonicSleep', 'myoAtonic', 'absence', 'gtc'], eeg: ['sssw'], dev: 'impaired', key: 'Multiple drug-resistant seizure types with tonic seizures in sleep; diffuse slow spike-wave and paroxysmal fast activity; >90% moderate-severe ID.', first: 'Labeled: cannabidiol (≥1 y), fenfluramine (≥2 y); ketogenic diet; rescue plan.', avoid: 'Expecting seizure freedom; review drop-seizure injury risk.', src: ['pd-ed-lgs', 'pd-cbd-label', 'pd-ffa-label'] },
  { id: 'selects', name: 'Self-limited epilepsy with centrotemporal spikes', onset: '4-10 y (range 3-14)', bands: ['child'], types: ['facialSleep', 'gtc'], eeg: ['cts'], dev: 'normal', key: 'Brief hemifacial and oropharyngeal seizures with speech arrest and drooling, mostly in sleep; spikes activated by sleep.', first: 'Treatment not necessarily required; remits by puberty.', avoid: 'Over-investigation and lifelong-epilepsy counseling.', src: ['pd-ed-selects', 'pd-schn-selects'] },
  { id: 'cae', name: 'Childhood absence epilepsy', onset: '2-13 y (usually 4-10)', bands: ['child'], types: ['absence'], eeg: ['gsw3'], dev: 'normal', key: 'Many absences a day provoked by hyperventilation; 2.5-4 Hz generalized spike-wave.', first: 'Ethosuximide (Glauser 2010); valproate as effective with more attention effects.', avoid: 'Lamotrigine first: 29% vs 53% free of treatment failure at 16 weeks.', src: ['pd-ed-cae', 'pd-glauser2010'] },
  { id: 'jae', name: 'Juvenile absence epilepsy', onset: '8-20 y (peak 9-13)', bands: ['child', 'teen'], types: ['absence', 'gtc'], eeg: ['gsw3', 'psw'], dev: 'normal', key: 'Fewer absences than CAE; generalized tonic-clonic seizures common and may come first.', first: 'Valproate is first line for generalized epilepsy (SANAD II), not for those who can become pregnant.', avoid: 'Valproate in girls who may become pregnant without a plan.', src: ['pd-ed-jae', 'pd-sanad2'] },
  { id: 'jme', name: 'Juvenile myoclonic epilepsy', onset: '8-40 y (typically 10-24)', bands: ['teen', 'child'], types: ['myoclonic', 'gtc'], eeg: ['psw'], dev: 'normal', key: 'Morning myoclonic jerks, often with generalized tonic-clonic seizures; generalized (poly)spike-wave; photosensitivity common.', first: 'Valproate most effective (SANAD II); levetiracetam is the usual alternative where valproate is avoided.', avoid: 'Valproate in those who can become pregnant; sleep deprivation.', src: ['pd-ed-jme', 'pd-sanad2'] },
];
export interface FinderInput { band: OnsetBand; types: SzType[]; eeg: EegPat | 'unknown'; dev: Dev }
export function syndromeScores(i: FinderInput) {
  return SYNDROMES.map((s) => {
    let score = 0;
    const why: string[] = [];
    if (s.bands[0] === i.band) { score += 3; why.push('typical onset age'); } else if (s.bands.includes(i.band)) { score += 1; why.push('possible onset age'); } else score -= 3;
    const hit = i.types.filter((t) => s.types.includes(t));
    score += 2 * hit.length;
    if (hit.length) why.push(`${hit.length} matching seizure type${hit.length > 1 ? 's' : ''}`);
    if (i.eeg !== 'unknown') { if (s.eeg[0] === i.eeg) { score += 3; why.push('signature EEG'); } else if (s.eeg.includes(i.eeg)) score += 1; else score -= 1; }
    if (s.dev !== 'either') { if (s.dev === i.dev) score += 1; else score -= 2; }
    return { s, score, why };
  }).sort((a, b) => b.score - a.score);
}

/* ───────────── Floppy infant localizer */
export interface FloppyInput {
  antigravity: boolean; // moves limbs against gravity (strength preserved)
  reflexes: 'brisk' | 'normal' | 'reduced';
  alert: boolean; dysmorphic: boolean; seizures: boolean;
  tongueFasc: boolean; ptosis: boolean; constipationBulbar: boolean;
  facialWeak: boolean; maternalMg: boolean; poorSuckNeonate: boolean;
}
export type Level = 'central' | 'anterior horn' | 'neuromuscular junction' | 'muscle' | 'peripheral (level unclear)';
export function floppy(i: FloppyInput) {
  let c = 0, p = 0;
  const why: string[] = [];
  if (i.antigravity) { c += 2; why.push('Strength preserved despite hypotonia: central.'); } else { p += 2; why.push('Weak against gravity: peripheral.'); }
  if (i.reflexes === 'brisk') { c += 2; why.push('Brisk reflexes: central.'); }
  if (i.reflexes === 'reduced') { p += 2; why.push('Reduced or absent reflexes: peripheral.'); }
  if (!i.alert) { c += 2; why.push('Depressed alertness: central.'); }
  if (i.dysmorphic) { c += 2; why.push('Dysmorphic features: central (chromosomal or syndromic).'); }
  if (i.seizures) { c += 2; why.push('Seizures: central.'); }
  if (i.tongueFasc) { p += 3; why.push('Tongue fasciculations: anterior horn cell (SMA).'); }
  if (i.ptosis) { p += 2; why.push('Ptosis or ophthalmoplegia: neuromuscular junction.'); }
  if (i.constipationBulbar) { p += 3; why.push('Constipation then bulbar weakness and descending paralysis: infant botulism.'); }
  if (i.facialWeak) { p += 1; why.push('Facial weakness: muscle or junction (SMA usually spares the face).'); }
  if (i.maternalMg) { p += 2; why.push('Mother has myasthenia gravis: transient neonatal MG.'); }
  const kind: 'central' | 'peripheral' | 'mixed' = c >= 3 && p >= 3 ? 'mixed' : c >= p ? 'central' : 'peripheral';
  let level: Level = 'central';
  if (kind !== 'central') {
    if (i.tongueFasc && !i.facialWeak && !i.ptosis) level = 'anterior horn';
    else if (i.ptosis || i.constipationBulbar || i.maternalMg) level = 'neuromuscular junction';
    else if (i.facialWeak) level = 'muscle';
    else level = 'peripheral (level unclear)';
  }
  const tests: string[] = [];
  if (kind !== 'peripheral') {
    tests.push('Brain MRI');
    tests.push(i.dysmorphic ? 'Chromosomal microarray (karyotype if a trisomy is suspected)' : 'Chromosomal microarray');
    if (i.poorSuckNeonate) tests.push('Methylation analysis for Prader-Willi syndrome');
  }
  if (kind !== 'central') {
    if (level === 'anterior horn' || level === 'peripheral (level unclear)') tests.push('SMN1 deletion testing with SMN2 copy number');
    if (level === 'neuromuscular junction' && i.constipationBulbar) tests.push('Stool for botulinum toxin; give BabyBIG without waiting');
    if (level === 'neuromuscular junction' && !i.constipationBulbar) tests.push(i.maternalMg ? 'Observe ≥3 days; acetylcholinesterase inhibitor if weak' : 'Repetitive nerve stimulation; congenital myasthenic syndrome gene panel');
    tests.push('Creatine kinase');
    if (level === 'muscle') tests.push('Neuromuscular gene panel; acid alpha-glucosidase (Pompe)');
  }
  return { c, p, kind, level, why, tests };
}

/* ───────────── DMD timeline (natural history and Care Considerations 2018) */
/** Mean age at loss of ambulation by steroid exposure (Care Considerations part 1). */
export const DMD_LOA = { none: 10.0, prednisone: 11.2, deflazacort: 13.9 } as const;
export type DmdSteroid = keyof typeof DMD_LOA;
export interface DmdDue { from: number; to: number; text: string; src: string }
export const DMD_DUE: DmdDue[] = [
  { from: 0, to: 30, text: 'Cardiac assessment at diagnosis and at least yearly', src: 'pd-dmd-cc2' },
  { from: 5, to: 30, text: 'Spirometry (FVC) from age 5-6 y', src: 'pd-dmd-cc2' },
  { from: 10, to: 30, text: 'ACE inhibitor or ARB by age 10 y', src: 'pd-dmd-cc2' },
  { from: 0, to: 30, text: 'Glucocorticoids before significant decline, continued after loss of ambulation; stress-dose hydrocortisone when ill', src: 'pd-dmd-cc1' },
];
/** Care items due at a given age (years); ambulatory status depends on steroid regimen. */
export function dmdDue(age: number, steroid: DmdSteroid) {
  const a = clamp(age, 0, 30);
  const ambulant = a < DMD_LOA[steroid];
  const items = DMD_DUE.filter((d) => a >= d.from && a <= d.to).map((d) => d.text);
  if (a >= 5) items.push(ambulant ? 'FVC at least yearly while ambulatory' : 'FVC every 6 months once non-ambulatory');
  return { ambulant, items };
}

/* ───────────── Self-tests: hand-worked values */
const fsBase: FsInput = { ageMonths: 18, tempC: 39.2, durationMin: 3, focal: false, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: false, onAntibiotics: false };
const pecNone: PecarnInput = { band: 'under2', gcs14OrAms: false, skullFx: false, loc: false, severeMech: false, hematomaNonFrontal: false, notActingNormal: false, vomiting: false, severeHeadache: false };
export const TESTS: SelfTest[] = [
  ['FS: 18 mo, 39.2 °C, 3 min generalized = simple', FS_CODE[fsClassify(fsBase).kind], 1, 0],
  ['FS: 20 min = complex', FS_CODE[fsClassify({ ...fsBase, durationMin: 20 }).kind], 2, 0],
  ['FS: 35 min = febrile status', FS_CODE[fsClassify({ ...fsBase, durationMin: 35 }).kind], 3, 0],
  ['FS: 4 months = not a febrile seizure', FS_CODE[fsClassify({ ...fsBase, ageMonths: 4 }).kind], 0, 0],
  ['FS: 9 mo unimmunized, LP option (1 = option)', fsClassify({ ...fsBase, ageMonths: 9, immunIncomplete: true }).lp === 'option' ? 1 : 0, 1, 0],
  ['Berg: 2 risk factors = 32%', bergRisk({ under18mo: true, tempUnder40: true, feverUnder1h: false, familyHx: false }), 32, 0],
  ['Berg: 4 risk factors = 76%', bergRisk({ under18mo: true, tempUnder40: true, feverUnder1h: true, familyHx: true }), 76, 0],
  ['Phenobarbital load 3 kg × 20 mg/kg = 60 mg', pbLoad(3).load, 60, 0],
  ['Phenobarbital total capped at 40 mg/kg (3 kg = 120 mg)', pbLoad(3, 30).total, 120, 0],
  ['Prednisolone IESS escalation = 60 mg/day', predIess(true), 60, 0],
  ['Vigabatrin 8 kg at 150 mg/kg/day = 1200 mg/day', vgbDose(8, 150).dailyMg, 1200, 0],
  ['PECARN <2 y with no predictors = tier 0', pecarn(pecNone).tier, 0, 0],
  ['PECARN ≥2 y with vomiting only = tier 1', pecarn({ ...pecNone, band: 'over2', vomiting: true }).tier, 1, 0],
  ['PECARN <2 y palpable fracture = tier 2', pecarn({ ...pecNone, skullFx: true }).tier, 2, 0],
  ['TEN-4: 3-month-old with a shin bruise = positive', ten4(3, ['shin'], false).positive ? 1 : 0, 1, 0],
  ['HC z-score at WHO median (boy 12 mo, 46.0661 cm) = 0', hcZ('boy', 12, 46.0661), 0, 1e-6],
  ['HC z at M(1+2S) (girl birth) = +2', hcZ('girl', 0, 33.8787 * (1 + 2 * 0.03496)), 2, 1e-6],
  ['normCdf(1.96) = 0.975', normCdf(1.96), 0.975, 0.001],
  ['Pediatric GCS 4+4+5 = 13', gcsTotal(4, 4, 5), 13, 0],
  ['SMA: 4 SMN2 copies -> type III', smaTypeByCopies(4), 3, 0],
  ['ACTH: 8 kg, 70 cm (BSA 0.394 m²) = 30 U per dose', acthDose(8, 70).perDoseU, 30, 0],
  ['Floppy: tongue fasciculations, areflexia, weak, alert = anterior horn', floppy({ antigravity: false, reflexes: 'reduced', alert: true, dysmorphic: false, seizures: false, tongueFasc: true, ptosis: false, constipationBulbar: false, facialWeak: false, maternalMg: false, poorSuckNeonate: false }).level === 'anterior horn' ? 1 : 0, 1, 0],
  ['Syndrome: infant spasms + hypsarrhythmia ranks IESS first', syndromeScores({ band: 'infant', types: ['spasms'], eeg: 'hyps', dev: 'impaired' })[0].s.id === 'iess' ? 1 : 0, 1, 0],
  ['Syndrome: child absences + 3 Hz GSW ranks CAE first', syndromeScores({ band: 'child', types: ['absence'], eeg: 'gsw3', dev: 'normal' })[0].s.id === 'cae' ? 1 : 0, 1, 0],
  ['DMD: no steroids, non-ambulatory at 11 y', dmdDue(11, 'none').ambulant ? 1 : 0, 0, 0],
];
