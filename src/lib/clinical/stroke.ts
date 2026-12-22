import type { SelfTest } from './types';

/* Domain stroke: pure scoring, dosing and selection rules for the stroke tools.
   Every rule here is checked in /mnt/project-files/neuro-work/verified-stroke.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── NIHSS (NINDS form; total 0-42) */
export type NihssRegion = 'head' | 'eyes' | 'face' | 'larm' | 'rarm' | 'lleg' | 'rleg' | 'limbs' | 'body' | 'speech';
export interface NihssItem { key: string; code: string; name: string; options: string[]; region: NihssRegion }
const MOTOR = ['No drift', 'Drift, does not hit bed', 'Some effort against gravity', 'No effort against gravity', 'No movement'];
export const NIHSS_ITEMS: NihssItem[] = [
  { key: 'loc', code: '1a', name: 'Level of consciousness', region: 'head', options: ['Alert', 'Not alert, arousable by minor stimulation', 'Needs repeated or strong stimulation', 'Reflex responses only or unresponsive'] },
  { key: 'locQ', code: '1b', name: 'LOC questions (month, age)', region: 'head', options: ['Both correct', 'One correct', 'Neither correct'] },
  { key: 'locC', code: '1c', name: 'LOC commands (eyes, grip)', region: 'head', options: ['Both performed', 'One performed', 'Neither performed'] },
  { key: 'gaze', code: '2', name: 'Best gaze', region: 'eyes', options: ['Normal', 'Partial gaze palsy', 'Forced deviation or total gaze paresis'] },
  { key: 'visual', code: '3', name: 'Visual fields', region: 'eyes', options: ['No visual loss', 'Partial hemianopia', 'Complete hemianopia', 'Bilateral hemianopia or blindness'] },
  { key: 'face', code: '4', name: 'Facial palsy', region: 'face', options: ['Normal', 'Minor', 'Partial (lower face)', 'Complete (upper and lower)'] },
  { key: 'armL', code: '5a', name: 'Motor arm, left', region: 'larm', options: MOTOR },
  { key: 'armR', code: '5b', name: 'Motor arm, right', region: 'rarm', options: MOTOR },
  { key: 'legL', code: '6a', name: 'Motor leg, left', region: 'lleg', options: MOTOR },
  { key: 'legR', code: '6b', name: 'Motor leg, right', region: 'rleg', options: MOTOR },
  { key: 'ataxia', code: '7', name: 'Limb ataxia', region: 'limbs', options: ['Absent', 'Present in one limb', 'Present in two limbs'] },
  { key: 'sensory', code: '8', name: 'Sensory', region: 'body', options: ['Normal', 'Mild to moderate loss', 'Severe or total loss'] },
  { key: 'language', code: '9', name: 'Best language', region: 'speech', options: ['No aphasia', 'Mild to moderate aphasia', 'Severe aphasia', 'Mute or global aphasia'] },
  { key: 'dysarthria', code: '10', name: 'Dysarthria', region: 'speech', options: ['Normal', 'Mild to moderate', 'Severe (unintelligible or anarthric)'] },
  { key: 'neglect', code: '11', name: 'Extinction and inattention', region: 'head', options: ['None', 'One modality', 'Profound or more than one modality'] },
];
export const NIHSS_MAX = NIHSS_ITEMS.reduce((s, it) => s + it.options.length - 1, 0);

export function nihssTotal(scores: Record<string, number>) {
  return NIHSS_ITEMS.reduce((s, it) => s + clamp(Math.round(fin(scores[it.key] ?? 0)), 0, it.options.length - 1), 0);
}

/** Verified NIHSS cut points used by guidelines and trials (no generic severity bands). */
export const NIHSS_MARKS = [
  { at: 3, text: '≤3 POINT' },
  { at: 5, text: '≤5 THALES' },
  { at: 6, text: '≥6 EVT' },
  { at: 10, text: '≥10 basilar' },
  { at: 20, text: '≥20 DAWN C' },
];

/* ───────────── Thrombolytic dosing */
export function alteplaseDose(kg: number) {
  const w = clamp(kg, 0, 400);
  const total = r1(Math.min(0.9 * w, 90));
  const bolus = r1(total * 0.1);
  return { total, bolus, infusion: r1(total - bolus), capped: 0.9 * w > 90 };
}
/** Guideline dose 0.25 mg/kg, maximum 25 mg, single bolus. */
export function tenecteplaseDose(kg: number) {
  const w = clamp(kg, 0, 400);
  return { mg: r1(Math.min(0.25 * w, 25)), capped: 0.25 * w > 25 };
}
/** FDA label (2025) weight tiers for AIS, single 5-second bolus. */
export function tenecteplaseLabelTier(kg: number) {
  const w = clamp(kg, 0, 400);
  if (w < 60) return { mg: 15, tier: '<60 kg' };
  if (w < 70) return { mg: 17.5, tier: '60 to <70 kg' };
  if (w < 80) return { mg: 20, tier: '70 to <80 kg' };
  if (w < 90) return { mg: 22.5, tier: '80 to <90 kg' };
  return { mg: 25, tier: '≥90 kg' };
}

/* ───────────── ASPECTS (10 MCA regions) */
export const ASPECTS_REGIONS: { id: string; name: string; level: 'ganglionic' | 'supraganglionic' }[] = [
  { id: 'C', name: 'Caudate', level: 'ganglionic' },
  { id: 'L', name: 'Lentiform nucleus', level: 'ganglionic' },
  { id: 'IC', name: 'Internal capsule', level: 'ganglionic' },
  { id: 'I', name: 'Insular ribbon', level: 'ganglionic' },
  { id: 'M1', name: 'Anterior MCA cortex', level: 'ganglionic' },
  { id: 'M2', name: 'MCA cortex lateral to the insula', level: 'ganglionic' },
  { id: 'M3', name: 'Posterior MCA cortex', level: 'ganglionic' },
  { id: 'M4', name: 'Anterior MCA cortex above M1', level: 'supraganglionic' },
  { id: 'M5', name: 'Lateral MCA cortex above M2', level: 'supraganglionic' },
  { id: 'M6', name: 'Posterior MCA cortex above M3', level: 'supraganglionic' },
];
export function aspects(marked: string[]) {
  const valid = new Set(ASPECTS_REGIONS.map((r) => r.id));
  const n = new Set(marked.filter((m) => valid.has(m))).size;
  return 10 - n;
}

/* ───────────── CT perfusion mismatch (DEFUSE 3) */
export function mismatch(coreMl: number, tmaxMl: number) {
  const core = clamp(coreMl, 0, 400);
  const tmax = Math.max(core, clamp(tmaxMl, 0, 500));
  const vol = tmax - core;
  const ratio = core > 0 ? tmax / core : tmax > 0 ? 99 : 0;
  const defuse3 = core < 70 && ratio >= 1.8 && vol >= 15;
  return { core, tmax, vol: r1(vol), ratio: Math.round(ratio * 100) / 100, defuse3 };
}

/** DAWN clinical-core mismatch groups (age, NIHSS, core in mL). */
export function dawnGroup(age: number, nihss: number, core: number): 'A' | 'B' | 'C' | null {
  const a = fin(age), n = fin(nihss), c = clamp(core, 0, 400);
  if (a >= 80) return n >= 10 && c < 21 ? 'A' : null;
  if (n >= 10 && c < 31) return 'B';
  if (n >= 20 && c >= 31 && c < 51) return 'C';
  return null;
}

/* ───────────── EVT selection, 2026 AHA/ASA guideline */
export type EvtSite = 'icaM1' | 'basilar' | 'mevo';
export interface EvtInput { hours: number; aspects: number; nihss: number; site: EvtSite; mrs: number; age: number; massEffect: boolean; pcAspects: number }
export interface EvtOut { cls: '1' | '2a' | 'none' | 'no'; title: string; why: string; trials: string[] }
export function evtRecommend(x: EvtInput): EvtOut {
  const h = clamp(x.hours, 0, 48), asp = clamp(Math.round(x.aspects), 0, 10), n = clamp(Math.round(x.nihss), 0, 42), mrs = clamp(Math.round(x.mrs), 0, 5);
  if (x.site === 'mevo') return { cls: 'no', title: 'EVT not routinely recommended', why: 'Medium or distal vessel occlusion: ESCAPE-MeVO and DISTAL (2025) showed no benefit and more symptomatic hemorrhage. Give IVT if eligible; EVT within a trial.', trials: ['ESCAPE-MeVO', 'DISTAL'] };
  if (x.site === 'basilar') {
    if (h > 24) return { cls: 'none', title: 'Beyond 24 h', why: 'Basilar EVT evidence covers onset within 24 h.', trials: ['ATTENTION', 'BAOCHE'] };
    const pc = clamp(Math.round(x.pcAspects), 0, 10);
    if (mrs <= 1 && n >= 10 && pc >= 6) return { cls: '1', title: 'EVT recommended (COR 1)', why: 'Basilar occlusion within 24 h, prestroke mRS 0-1, NIHSS ≥10, PC-ASPECTS ≥6.', trials: ['ATTENTION', 'BAOCHE'] };
    return { cls: 'none', title: 'Outside the COR 1 basilar criteria', why: `Needs mRS 0-1, NIHSS ≥10 and PC-ASPECTS ≥6 (now mRS ${mrs}, NIHSS ${n}, PC-ASPECTS ${pc}). Individual decision.`, trials: ['ATTENTION', 'BAOCHE'] };
  }
  if (h > 24) return { cls: 'none', title: 'Beyond 24 h', why: 'No recommendation beyond 24 h from last known well.', trials: [] };
  if (n < 6) return { cls: 'none', title: 'NIHSS below 6', why: 'Every anterior-circulation recommendation requires NIHSS ≥6.', trials: [] };
  if (mrs >= 3) return { cls: 'none', title: 'Prestroke mRS ≥3', why: 'No recommendation covers substantial prestroke disability.', trials: [] };
  if (h <= 6) {
    if (mrs === 2) return asp >= 6 ? { cls: '2a', title: 'EVT reasonable (COR 2a)', why: '0-6 h, prestroke mRS 2, NIHSS ≥6, ASPECTS ≥6: reduces accumulated disability.', trials: ['Pooled and registry data'] } : { cls: 'none', title: 'mRS 2 with ASPECTS below 6', why: 'The prestroke mRS 2 recommendation requires ASPECTS ≥6.', trials: [] };
    if (asp >= 3) return { cls: '1', title: 'EVT recommended (COR 1)', why: '0-6 h, ICA or M1, NIHSS ≥6, prestroke mRS 0-1, ASPECTS 3-10.', trials: asp >= 6 ? ['MR CLEAN', 'ESCAPE', 'SWIFT PRIME', 'REVASCAT', 'EXTEND-IA'] : ['SELECT2', 'ANGEL-ASPECT', 'RESCUE-Japan LIMIT', 'TENSION'] };
    if (fin(x.age) < 80 && !x.massEffect) return { cls: '2a', title: 'EVT reasonable (COR 2a)', why: '0-6 h, ASPECTS 0-2, age <80, NIHSS ≥6, mRS 0-1, no significant mass effect.', trials: ['Large-core trial subgroups'] };
    return { cls: 'none', title: 'ASPECTS 0-2 outside criteria', why: 'ASPECTS 0-2 requires age <80 and no significant mass effect.', trials: [] };
  }
  if (mrs >= 2) return { cls: 'none', title: 'Late window needs mRS 0-1', why: 'The 6-24 h recommendations require prestroke mRS 0-1.', trials: [] };
  if (asp >= 6) return { cls: '1', title: 'EVT recommended (COR 1)', why: '6-24 h, ICA or M1, NIHSS ≥6, mRS 0-1, ASPECTS ≥6. CTP or MRI helps if immediately available (COR 2a) but is not required.', trials: ['DAWN', 'DEFUSE 3', 'MR CLEAN-LATE', 'AURORA'] };
  if (asp >= 3 && fin(x.age) < 80 && !x.massEffect) return { cls: '1', title: 'EVT recommended (COR 1)', why: '6-24 h large core: ASPECTS 3-5, age <80, NIHSS ≥6, mRS 0-1, no significant mass effect.', trials: ['SELECT2', 'ANGEL-ASPECT'] };
  return { cls: 'none', title: 'Outside late-window criteria', why: 'Late window needs ASPECTS ≥6, or ASPECTS 3-5 with age <80 and no mass effect.', trials: [] };
}

/* ───────────── ABCD2 (Johnston 2007) */
export interface Abcd2Input { age60: boolean; bp: boolean; clinical: 'none' | 'speech' | 'weakness'; duration: 'lt10' | '10to59' | 'ge60'; diabetes: boolean }
export function abcd2(x: Abcd2Input) {
  const parts: [string, number][] = [
    ['Age ≥60 y', x.age60 ? 1 : 0],
    ['BP ≥140/90 mmHg', x.bp ? 1 : 0],
    ['Clinical features', x.clinical === 'weakness' ? 2 : x.clinical === 'speech' ? 1 : 0],
    ['Duration', x.duration === 'ge60' ? 2 : x.duration === '10to59' ? 1 : 0],
    ['Diabetes', x.diabetes ? 1 : 0],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  const band: 'low' | 'moderate' | 'high' = score >= 6 ? 'high' : score >= 4 ? 'moderate' : 'low';
  const twoDay = band === 'high' ? 8.1 : band === 'moderate' ? 4.1 : 1.0;
  return { parts, score, band, twoDay };
}

/* ───────────── Carotid stenosis */
/** NASCET: (1 - narrowest residual lumen / normal distal ICA) x 100. */
export function nascet(narrowMm: number, distalMm: number) {
  const d = clamp(distalMm, 0.1, 20), n = clamp(narrowMm, 0, 20);
  return r1(clamp((1 - n / d) * 100, 0, 100));
}
/** ECST: (1 - narrowest residual lumen / estimated original bulb diameter) x 100. */
export function ecst(narrowMm: number, bulbMm: number) {
  const b = clamp(bulbMm, 0.1, 30), n = clamp(narrowMm, 0, 30);
  return r1(clamp((1 - n / b) * 100, 0, 100));
}

/* ───────────── RoPE and PASCAL */
export interface RopeInput { age: number; noHtn: boolean; noDm: boolean; noPriorStroke: boolean; nonsmoker: boolean; cortical: boolean }
export function ropeAgePoints(age: number) {
  const a = fin(age);
  if (a < 30) return 5;
  if (a < 40) return 4;
  if (a < 50) return 3;
  if (a < 60) return 2;
  if (a < 70) return 1;
  return 0;
}
export function rope(x: RopeInput) {
  return ropeAgePoints(x.age) + [x.noHtn, x.noDm, x.noPriorStroke, x.nonsmoker, x.cortical].filter(Boolean).length;
}
export function pascal(ropeScore: number, highRiskPfo: boolean): 'unlikely' | 'possible' | 'probable' {
  const high = ropeScore >= 7;
  if (high && highRiskPfo) return 'probable';
  if (high || highRiskPfo) return 'possible';
  return 'unlikely';
}

/* ───────────── DOAC timing after AF stroke (ELAN) */
export type ElanSize = 'minor' | 'moderate' | 'major';
export function elanTiming(size: ElanSize): { early: [number, number]; late: [number, number] } {
  if (size === 'major') return { early: [6, 7], late: [12, 14] };
  if (size === 'moderate') return { early: [0, 2], late: [6, 7] };
  return { early: [0, 2], late: [3, 4] };
}

/* ───────────── Time is brain (Saver 2006) */
export const NEURONS_PER_MIN = 1.9e6;
export function brainLoss(minutes: number) {
  const m = clamp(minutes, 0, 24 * 60);
  return { neurons: m * NEURONS_PER_MIN, synapses: m * 14e9, km: m * 12, years: r1((m / 60) * 3.6) };
}

/* ───────────── Self-tests (hand-worked) */
const allMax = Object.fromEntries(NIHSS_ITEMS.map((it) => [it.key, it.options.length - 1]));
export const TESTS: SelfTest[] = [
  ['NIHSS max total = 42', nihssTotal(allMax), 42, 0],
  ['NIHSS left arm 4 + left leg 3 + face 2 = 9', nihssTotal({ armL: 4, legL: 3, face: 2 }), 9, 0],
  ['NIHSS out-of-range item clamps (arm 9 -> 4)', nihssTotal({ armR: 9 }), 4, 0],
  ['Alteplase 80 kg total 72 mg', alteplaseDose(80).total, 72, 0.01],
  ['Alteplase 80 kg bolus 7.2 mg', alteplaseDose(80).bolus, 7.2, 0.01],
  ['Alteplase 110 kg capped at 90 mg', alteplaseDose(110).total, 90, 0.01],
  ['Tenecteplase 80 kg x 0.25 mg/kg = 20 mg', tenecteplaseDose(80).mg, 20, 0.01],
  ['Tenecteplase 120 kg capped at 25 mg', tenecteplaseDose(120).mg, 25, 0.01],
  ['TNK label tier 75 kg = 20 mg', tenecteplaseLabelTier(75).mg, 20, 0],
  ['ASPECTS with L, I, M2 marked = 7', aspects(['L', 'I', 'M2']), 7, 0],
  ['DEFUSE 3 figure: core 23 mL, Tmax 128 mL, ratio 5.57', mismatch(23, 128).ratio, 5.57, 0.01],
  ['Mismatch volume 128 - 23 = 105 mL', mismatch(23, 128).vol, 105, 0.01],
  ['ABCD2 maximum = 7', abcd2({ age60: true, bp: true, clinical: 'weakness', duration: 'ge60', diabetes: true }).score, 7, 0],
  ['NASCET 1.5 mm residual, 5 mm distal ICA = 70%', nascet(1.5, 5), 70, 0.01],
  ['ECST 1.5 mm residual, 8 mm bulb = 81.3%', ecst(1.5, 8), 81.3, 0.05],
  ['RoPE 25 y, no risk factors, cortical = 10', rope({ age: 25, noHtn: true, noDm: true, noPriorStroke: true, nonsmoker: true, cortical: true }), 10, 0],
  ['RoPE 55 y, HTN, smoker, cortical = 2+1+1+1 = 5', rope({ age: 55, noHtn: false, noDm: true, noPriorStroke: true, nonsmoker: false, cortical: true }), 5, 0],
  ['Neurons lost in 60 min = 114 million', brainLoss(60).neurons / 1e6, 114, 0.01],
];
