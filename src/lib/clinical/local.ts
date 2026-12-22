import type { SelfTest } from './types';

/* Domain local: lesion localization, spinal cord and roots, cranial nerves.
   Pure logic for the localization tools. Facts checked in /mnt/project-files/neuro-work/verified-local.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ═════════════ Segments: C1..C8 = 1..8, T1..T12 = 9..20, L1..L5 = 21..25, S1..S5 = 26..30 */
export const SEGMENTS: string[] = [
  '', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8',
  'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12',
  'L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3', 'S4', 'S5',
];
export function segIndex(name: string): number {
  const i = SEGMENTS.indexOf(name.trim().toUpperCase());
  return i > 0 ? i : 0;
}
export const segName = (i: number) => SEGMENTS[clamp(Math.round(i), 1, 30)];

/* ═════════════ ISNCSCI 2019 key muscles and AIS (Rupp 2021) */
export interface KeyMuscle { seg: string; idx: number; fn: string }
export const KEY_MUSCLES: KeyMuscle[] = [
  { seg: 'C5', idx: 5, fn: 'Elbow flexors' },
  { seg: 'C6', idx: 6, fn: 'Wrist extensors' },
  { seg: 'C7', idx: 7, fn: 'Elbow extensors' },
  { seg: 'C8', idx: 8, fn: 'Finger flexors (middle finger)' },
  { seg: 'T1', idx: 9, fn: 'Finger abductors (little finger)' },
  { seg: 'L2', idx: 22, fn: 'Hip flexors' },
  { seg: 'L3', idx: 23, fn: 'Knee extensors' },
  { seg: 'L4', idx: 24, fn: 'Ankle dorsiflexors' },
  { seg: 'L5', idx: 25, fn: 'Long toe extensors' },
  { seg: 'S1', idx: 26, fn: 'Ankle plantar flexors' },
];

export const KEY_SENSORY: Record<string, string> = {
  C2: '1 cm lateral to the occipital protuberance', C3: 'Supraclavicular fossa, midclavicular line', C4: 'Over the acromioclavicular joint',
  C5: 'Lateral side of the antecubital fossa', C6: 'Thumb, dorsal proximal phalanx', C7: 'Middle finger, dorsal proximal phalanx',
  C8: 'Little finger, dorsal proximal phalanx', T1: 'Medial side of the antecubital fossa', T2: 'Apex of the axilla',
  T3: '3rd intercostal space, midclavicular line', T4: '4th intercostal space (nipple line)', T5: '5th intercostal space',
  T6: '6th intercostal space (xiphisternum)', T7: '7th intercostal space', T8: '8th intercostal space', T9: '9th intercostal space',
  T10: '10th intercostal space (umbilicus)', T11: '11th intercostal space', T12: 'Midpoint of the inguinal ligament',
  L1: 'Halfway between the T12 and L2 points', L2: 'Anteromedial thigh', L3: 'Medial femoral condyle', L4: 'Medial malleolus',
  L5: 'Dorsum of the foot at the 3rd MTP joint', S1: 'Lateral heel', S2: 'Midpoint of the popliteal fossa',
  S3: 'Ischial tuberosity or infragluteal fold', 'S4-5': 'Perianal skin within 1 cm of the mucocutaneous junction',
};

export type Ais = 'A' | 'B' | 'C' | 'D' | 'E';
export const AIS_CODE: Record<Ais, number> = { A: 1, B: 2, C: 3, D: 4, E: 5 };
export interface AisInput {
  /** neurological level of injury (segment index); motor level is taken as the NLI on both sides in this simplified grader */
  nli: number;
  vac: boolean; dap: boolean; lt45: boolean; pp45: boolean;
  /** key-muscle grades 0-5 by segment (right and left) */
  right: Record<string, number>; left: Record<string, number>;
  /** any non-key muscle function more than 3 levels below the motor level */
  nonKeyBelow: boolean;
  /** all segments normal in a patient who had documented deficits */
  allNormal: boolean;
}
export interface AisResult { grade: Ais; rule: string; below: number; strong: number; motorIncomplete: boolean; sensoryIncomplete: boolean; farMotor: string[] }
export function aisGrade(x: AisInput): AisResult {
  const nli = clamp(x.nli, 1, 25);
  const below = KEY_MUSCLES.filter((m) => m.idx > nli);
  const g = (side: Record<string, number>, s: string) => clamp(side[s] ?? 0, 0, 5);
  const grades = below.flatMap((m) => [g(x.right, m.seg), g(x.left, m.seg)]);
  const strong = grades.filter((v) => v >= 3).length;
  const farMotor = KEY_MUSCLES.filter((m) => m.idx > nli + 3 && (g(x.right, m.seg) > 0 || g(x.left, m.seg) > 0)).map((m) => m.seg);
  const sensoryIncomplete = x.lt45 || x.pp45 || x.dap;
  const base = { below: grades.length, strong, farMotor };
  if (x.allNormal) return { ...base, grade: 'E', rule: 'Sensation and motor function are normal in all segments in a person who had documented deficits.', motorIncomplete: false, sensoryIncomplete: false };
  if (!x.vac && !sensoryIncomplete) return { ...base, grade: 'A', rule: 'No sacral sparing: no S4-5 light touch or pin prick, no deep anal pressure and no voluntary anal contraction.', motorIncomplete: false, sensoryIncomplete: false };
  const motorIncomplete = x.vac || (sensoryIncomplete && (farMotor.length > 0 || x.nonKeyBelow));
  if (!motorIncomplete) return { ...base, grade: 'B', rule: 'Sacral sensory sparing without voluntary anal contraction, and no motor function more than 3 levels below the motor level on either side.', motorIncomplete, sensoryIncomplete };
  const why = x.vac ? 'Voluntary anal contraction makes the injury motor incomplete.' : `Sacral sensory sparing plus motor function more than 3 levels below the motor level (${farMotor.length ? farMotor.join(', ') : 'a non-key muscle'}) makes it motor incomplete.`;
  if (grades.length === 0) return { ...base, grade: 'D', rule: `${why} No key muscle lies below this level to count.`, motorIncomplete, sensoryIncomplete };
  const half = strong * 2 >= grades.length;
  return {
    ...base, grade: half ? 'D' : 'C', motorIncomplete, sensoryIncomplete,
    rule: `${why} ${strong} of ${grades.length} key muscle functions below the NLI grade ≥3: ${half ? 'at least half, so D' : 'less than half, so C'}.`,
  };
}

/* ═════════════ Aphasia (fluency × comprehension × repetition × naming) */
export type AphasiaId = 'broca' | 'wernicke' | 'conduction' | 'global' | 'tcm' | 'tcs' | 'mixed' | 'anomic' | 'none';
export const APHASIA_ORDER: AphasiaId[] = ['broca', 'wernicke', 'conduction', 'global', 'tcm', 'tcs', 'mixed', 'anomic', 'none'];
export function classifyAphasia(fluent: boolean, comprehends: boolean, repeats: boolean, names: boolean): AphasiaId {
  if (!fluent) {
    if (comprehends) return repeats ? 'tcm' : 'broca';
    return repeats ? 'mixed' : 'global';
  }
  if (!comprehends) return repeats ? 'tcs' : 'wernicke';
  if (!repeats) return 'conduction';
  return names ? 'none' : 'anomic';
}

/* ═════════════ Reflexes (NINDS myotatic scale 0-4, Hallett 1993) */
export interface Reflex { id: string; name: string; root: string; nerve: string; how: string }
export const REFLEXES: Reflex[] = [
  { id: 'biceps', name: 'Biceps', root: 'C5-C6', nerve: 'Musculocutaneous', how: 'Thumb on the biceps tendon at the elbow; strike the thumb.' },
  { id: 'br', name: 'Brachioradialis', root: 'C6 (C5-C6)', nerve: 'Radial', how: 'Strike the distal radius a few cm above the wrist, forearm half-pronated.' },
  { id: 'triceps', name: 'Triceps', root: 'C7 (C7-C8)', nerve: 'Radial', how: 'Arm hanging, elbow flexed; strike the tendon just above the olecranon.' },
  { id: 'patellar', name: 'Patellar (knee)', root: 'L3-L4 (L2-L4)', nerve: 'Femoral', how: 'Knee flexed and relaxed; strike the patellar tendon.' },
  { id: 'achilles', name: 'Achilles (ankle)', root: 'S1 (S1-S2)', nerve: 'Tibial', how: 'Foot slightly dorsiflexed; strike the Achilles tendon.' },
];
export const NINDS: string[] = ['0: absent', '1: small, less than normal (trace, or only with reinforcement)', '2: lower half of normal', '3: upper half of normal', '4: enhanced, more than normal (includes clonus)'];
/** 0 = within normal, 1 = lower motor neuron pattern, 2 = upper motor neuron pattern */
export function reflexPattern(grade: number, plantar: 'flexor' | 'extensor' | 'mute', other = grade): 0 | 1 | 2 {
  const gr = clamp(Math.round(grade), 0, 4);
  const ot = clamp(Math.round(other), 0, 4);
  if (plantar === 'extensor' || gr === 4) return 2;
  if (gr <= 1) return 1;
  if (Math.abs(gr - ot) >= 2) return gr > ot ? 2 : 1;
  return 0;
}

/* ═════════════ Visual fields: lesion sites along the pathway (patient's own visual space; L = left field) */
export type Q = 'LU' | 'LL' | 'RU' | 'RL';
export interface FieldDefect { all?: boolean; quads: Q[]; central?: boolean; macularSparing?: boolean; partial?: boolean }
export interface VfSite { id: string; name: string; field: string; left: FieldDefect; right: FieldDefect; why: string; cause: string }
export const VF_SITES: VfSite[] = [
  { id: 'onL', name: 'Left optic nerve (complete)', field: 'Left monocular blindness', left: { all: true, quads: [] }, right: { quads: [] }, why: 'Every fibre from the left eye runs in the left optic nerve before any crossing.', cause: 'Optic neuritis, ischemic optic neuropathy, compression, trauma' },
  { id: 'onR', name: 'Right optic nerve (papillomacular bundle)', field: 'Right central scotoma', left: { quads: [] }, right: { central: true, quads: [] }, why: 'The papillomacular bundle carries central vision and is the most vulnerable part of the nerve.', cause: 'Optic neuritis, toxic or nutritional optic neuropathy' },
  { id: 'junction', name: 'Right optic nerve-chiasm junction', field: 'Right central scotoma + left superotemporal defect (junctional scotoma)', left: { quads: ['LU'] }, right: { central: true, quads: [] }, why: 'The lesion hits the right nerve and the crossing inferonasal fibres of the left eye at the front of the chiasm.', cause: 'Pituitary or parasellar mass, meningioma' },
  { id: 'chiasm', name: 'Optic chiasm (crossing fibres)', field: 'Bitemporal hemianopia', left: { quads: ['LU', 'LL'] }, right: { quads: ['RU', 'RL'] }, why: 'Nasal retinal fibres, which see the temporal fields, cross in the chiasm.', cause: 'Pituitary adenoma, craniopharyngioma (children), meningioma' },
  { id: 'tractR', name: 'Right optic tract', field: 'Left homonymous hemianopia, incongruous', left: { quads: ['LU', 'LL'] }, right: { quads: ['LU', 'LL'], partial: true }, why: 'Behind the chiasm each tract carries the opposite visual field from both eyes; fibres from the two eyes are not yet aligned, so the defects differ in size and depth.', cause: 'Mass, demyelination, trauma' },
  { id: 'meyerR', name: 'Right temporal lobe (Meyer loop)', field: 'Left superior homonymous quadrantanopia ("pie in the sky")', left: { quads: ['LU'] }, right: { quads: ['LU'] }, why: 'Inferior radiation fibres, which carry the upper field, loop forward around the temporal horn.', cause: 'Temporal lobe stroke, tumour, temporal lobectomy' },
  { id: 'parietalR', name: 'Right parietal radiation', field: 'Left inferior homonymous quadrantanopia', left: { quads: ['LL'] }, right: { quads: ['LL'] }, why: 'Superior radiation fibres, which carry the lower field, run through the parietal lobe.', cause: 'MCA-territory stroke, tumour' },
  { id: 'occR', name: 'Right occipital cortex (PCA)', field: 'Left homonymous hemianopia, congruous, macular sparing', left: { quads: ['LU', 'LL'], macularSparing: true }, right: { quads: ['LU', 'LL'], macularSparing: true }, why: 'Cortical defects are congruous; sparing of the posterior (macular) cortex keeps central vision.', cause: 'Posterior cerebral artery stroke' },
  { id: 'poleR', name: 'Right occipital pole', field: 'Left homonymous paracentral scotomas', left: { quads: [], central: true }, right: { quads: [], central: true }, why: 'The posterior visual cortex maps the macula.', cause: 'Watershed or PCA branch infarct, trauma' },
];
export function vfQuadrantCount(id: string): number {
  const s = VF_SITES.find((v) => v.id === id);
  if (!s) return 0;
  const n = (d: FieldDefect) => (d.all ? 4 : d.quads.length);
  return n(s.left) + n(s.right);
}

/* ═════════════ Eye movements: position of each eye for a target gaze */
export type Palsy = 'normal' | 'cn3' | 'cn3p' | 'cn4' | 'cn6' | 'ino' | 'oneHalf' | 'skew' | 'gaze';
export type Side = 'R' | 'L';
export interface EyePos { x: number; y: number }
/** gx: +1 = patient's right, -1 = patient's left; gy: +1 up, -1 down. Positions are in the patient's frame. */
export function eyePositions(p: Palsy, side: Side, gx: number, gy: number, pupilInvolved = true): { R: EyePos; L: EyePos; ptosis: Side | null; mydriasis: Side | null } {
  const x = clamp(gx, -1, 1), y = clamp(gy, -1, 1);
  const R: EyePos = { x, y };
  const L: EyePos = { x, y };
  const eye = side === 'R' ? R : L;
  const other = side === 'R' ? L : R;
  const sign = side === 'R' ? 1 : -1;
  /** +1 when the target direction abducts the affected eye */
  const ab = sign * x;
  let ptosis: Side | null = null;
  let mydriasis: Side | null = null;
  switch (p) {
    case 'cn6': {
      if (ab >= 0) eye.x = sign * (-0.15 * (1 - ab) + 0.05 * ab);
      break;
    }
    case 'cn3':
    case 'cn3p': {
      const k = p === 'cn3' ? 1 : 0.5;
      const adduct = Math.max(0, -ab);
      const abduct = Math.max(0, ab);
      const hx = abduct - adduct * (1 - k);
      eye.x = sign * (hx + 0.35 * k * (1 - abduct));
      eye.y = y * (1 - k) - 0.25 * k;
      ptosis = side;
      if (pupilInvolved) mydriasis = side;
      break;
    }
    case 'cn4': {
      const adduct = Math.max(0, -ab);
      eye.y = y + 0.12 + 0.22 * adduct * Math.max(0, -y) + 0.06 * adduct;
      break;
    }
    case 'ino': {
      if (ab < 0) eye.x = x * 0.15;
      break;
    }
    case 'oneHalf': {
      if (ab > 0) { eye.x = 0; other.x = 0; } else if (ab < 0) { eye.x = x * 0.15; }
      break;
    }
    case 'gaze': {
      if (ab > 0) { eye.x = 0; other.x = 0; }
      break;
    }
    case 'skew': {
      eye.y = y + 0.15;
      break;
    }
    default: break;
  }
  return { R, L, ptosis, mydriasis };
}
export interface EomInfo { name: string; where: string; diplopia: string; head: string; note: string }
export const EOM_INFO: Record<Palsy, EomInfo> = {
  normal: { name: 'Normal', where: 'Conjugate gaze', diplopia: 'None', head: 'Straight', note: 'Both eyes move together in all nine positions.' },
  cn3: { name: 'CN III palsy (complete)', where: 'Nucleus (midbrain), fascicle, subarachnoid space, cavernous sinus or orbit', diplopia: 'Horizontal plus vertical; hidden while the lid covers the eye', head: 'Often none (ptosis covers the eye)', note: 'Eye "down and out" from the unopposed lateral rectus (CN VI) and superior oblique (CN IV); ptosis from levator palsy. A dilated pupil points to compression of the superficial pupillomotor fibres, classically a posterior communicating artery aneurysm.' },
  cn3p: { name: 'CN III palsy (partial)', where: 'Same sites as a complete palsy', diplopia: 'Variable, vertical and horizontal', head: 'Variable', note: 'Partial adduction, elevation and depression deficits with partial ptosis. A pupil-sparing PARTIAL palsy is not reassuring: aneurysms can present this way, so image it.' },
  cn4: { name: 'CN IV palsy (superior oblique)', where: 'Trochlear nucleus (dorsal midbrain); the nerve crosses, exits dorsally and has a long course: vulnerable to head trauma', diplopia: 'Vertical, worse looking down and away from the affected eye (reading, stairs)', head: 'Tilt away from the affected side, chin down', note: 'Affected eye higher (hypertropia), worse in adduction and downgaze. Bielschowsky: hypertropia increases with head tilt toward the affected side.' },
  cn6: { name: 'CN VI palsy (lateral rectus)', where: 'Fascicle (pons) or long intracranial course: a false localizing sign of raised intracranial pressure', diplopia: 'Horizontal, uncrossed, worse at distance and toward the affected side', head: 'Turn toward the affected side', note: 'Esotropia in primary gaze, no abduction. A lesion of the abducens NUCLEUS gives a horizontal gaze palsy instead, because the nucleus also drives the other eye via the MLF.' },
  ino: { name: 'Internuclear ophthalmoplegia (MLF)', where: 'Medial longitudinal fasciculus (pons or midbrain); named for the side of the adduction deficit', diplopia: 'Often horizontal on lateral gaze, may be mild', head: 'Usually none', note: 'Affected eye fails to adduct; the other eye shows abducting nystagmus; convergence usually spared. Bilateral in a young adult: think MS. Unilateral in an older adult: think stroke.' },
  oneHalf: { name: 'One-and-a-half syndrome', where: 'PPRF or abducens nucleus + MLF on the same side (dorsal pons)', diplopia: 'Variable; the other eye may drift out (paralytic pontine exotropia)', head: 'Usually none', note: 'Horizontal gaze palsy toward the lesion ("one") + INO on that side ("half"): the only horizontal movement left is abduction of the opposite eye.' },
  skew: { name: 'Skew deviation', where: 'Otolith-ocular pathway in the brainstem or cerebellum (central)', diplopia: 'Vertical, roughly the same in all gaze directions', head: 'May tilt (ocular tilt reaction)', note: 'Vertical misalignment found with the alternate cover test: the "S" of HINTS. Unlike CN IV palsy, it does not follow the superior oblique pattern.' },
  gaze: { name: 'Horizontal gaze palsy (PPRF / abducens nucleus)', where: 'Pons, on the side toward which the eyes cannot look', diplopia: 'None: both eyes stay aligned', head: 'May turn toward the palsy', note: 'Neither eye moves toward the lesion. A destructive frontal eye field lesion instead makes the eyes look toward the lesion (away from the hemiparesis); a pontine lesion makes them look away from the lesion (toward the hemiparesis).' },
};

/* ═════════════ Pupils */
export type PupilCond = 'normal' | 'physio' | 'horner' | 'cn3' | 'adie' | 'pharm';
/** diameters in mm of the affected and the other pupil, in light and dark (illustrative values) */
export function pupilSizes(c: PupilCond): { affLight: number; affDark: number; othLight: number; othDark: number } {
  const n = { light: 3, dark: 6.5 };
  switch (c) {
    case 'physio': return { affLight: 3.6, affDark: 7.1, othLight: n.light, othDark: n.dark };
    case 'horner': return { affLight: 2.7, affDark: 4.8, othLight: n.light, othDark: n.dark };
    case 'cn3': return { affLight: 6.5, affDark: 7.0, othLight: n.light, othDark: n.dark };
    case 'adie': return { affLight: 5.8, affDark: 6.8, othLight: n.light, othDark: n.dark };
    case 'pharm': return { affLight: 8.0, affDark: 8.0, othLight: n.light, othDark: n.dark };
    default: return { affLight: n.light, affDark: n.dark, othLight: n.light, othDark: n.dark };
  }
}
export function anisocoria(c: PupilCond) {
  const p = pupilSizes(c);
  return { light: +Math.abs(p.affLight - p.othLight).toFixed(1), dark: +Math.abs(p.affDark - p.othDark).toFixed(1) };
}
/** Swinging flashlight: diameter of both pupils (consensual) while the light is in one eye.
    afferent = fraction of normal input from the lit eye (1 normal, 0 none). */
export function litPupil(afferent: number, dark = 6.5, light = 3): number {
  const a = clamp(afferent, 0, 1);
  return +(dark - (dark - light) * a).toFixed(2);
}

/* ═════════════ Facial palsy */
export type FaceLesion = 'none' | 'umn' | 'pons' | 'cpa' | 'canal' | 'stylo';
export interface FaceRead { forehead: boolean; eye: boolean; mouth: boolean; side: 'ipsi' | 'contra' | 'none'; extras: string[] }
export function facePattern(l: FaceLesion): FaceRead {
  switch (l) {
    case 'umn': return { forehead: false, eye: false, mouth: true, side: 'contra', extras: ['Arm weakness on the same side as the face droop is common', 'Emotional smiling may be preserved'] };
    case 'pons': return { forehead: true, eye: true, mouth: true, side: 'ipsi', extras: ['Ipsilateral CN VI or gaze palsy (the facial fascicle loops round the abducens nucleus)', 'Contralateral hemiparesis if the corticospinal tract is involved'] };
    case 'cpa': return { forehead: true, eye: true, mouth: true, side: 'ipsi', extras: ['Hearing loss and tinnitus (CN VIII)', 'Reduced corneal reflex (CN V) with larger masses', 'Taste, tearing and stapedius also affected'] };
    case 'canal': return { forehead: true, eye: true, mouth: true, side: 'ipsi', extras: ['Hyperacusis (nerve to stapedius)', 'Taste loss, anterior two-thirds of the tongue (chorda tympani)', 'Reduced tearing if at or above the geniculate ganglion'] };
    case 'stylo': return { forehead: true, eye: true, mouth: true, side: 'ipsi', extras: ['Motor only: taste, tearing and hearing spared', 'Think parotid tumour or trauma'] };
    default: return { forehead: false, eye: false, mouth: false, side: 'none', extras: [] };
  }
}

/* ═════════════ HINTS (Kattah 2009) and GRACE-3 (Edlow 2023) */
export type Hit = 'corrective' | 'normal';
export type Nyst = 'none' | 'fixed' | 'changing' | 'vertical';
export interface HintsRead { verdict: 'peripheral' | 'central' | 'na'; fired: string[]; next: string }
export function hints(hit: Hit, nyst: Nyst, skew: boolean, newHearingLoss = false): HintsRead {
  if (nyst === 'none') return { verdict: 'na', fired: ['No spontaneous or gaze-evoked nystagmus'], next: 'HINTS is not designed for patients without nystagmus. GRACE-3: judge by the severity of gait unsteadiness; a patient who cannot walk unassisted needs stroke work-up (MRI).' };
  const fired: string[] = [];
  if (hit === 'normal') fired.push('Normal head impulse (no corrective saccade): a central lesion leaves the vestibulo-ocular reflex intact');
  if (nyst === 'changing') fired.push('Direction-changing nystagmus on eccentric gaze');
  if (nyst === 'vertical') fired.push('Pure vertical or torsional nystagmus');
  if (skew) fired.push('Skew deviation on the alternate cover test');
  if (newHearingLoss) fired.push('New unilateral hearing loss (HINTS-plus): can be AICA stroke');
  if (fired.length) return { verdict: 'central', fired, next: 'Treat as stroke until proven otherwise: MRI with DWI (GRACE-3: MRI to confirm a central or equivocal HINTS; CT is not useful). Early DWI was falsely negative in 12% of strokes in the first 48 h.' };
  return { verdict: 'peripheral', fired: ['Abnormal head impulse (corrective saccade)', 'Direction-fixed horizontal nystagmus', 'No skew'], next: 'All three benign: peripheral pattern (vestibular neuritis). GRACE-3: no routine MRI when a trained examiner finds this pattern; short-course steroids are an option for vestibular neuritis.' };
}

/* ═════════════ Homunculus: motor strip from the midline (0) to the Sylvian fissure (1) */
export interface StripPart { id: string; name: string; from: number; to: number; territory: 'ACA' | 'MCA' }
export const STRIP: StripPart[] = [
  { id: 'genital', name: 'Genitals, perineum', from: 0, to: 0.05, territory: 'ACA' },
  { id: 'foot', name: 'Foot and toes', from: 0.05, to: 0.14, territory: 'ACA' },
  { id: 'leg', name: 'Leg', from: 0.14, to: 0.24, territory: 'ACA' },
  { id: 'hip', name: 'Hip and trunk', from: 0.24, to: 0.32, territory: 'ACA' },
  { id: 'shoulder', name: 'Shoulder', from: 0.32, to: 0.38, territory: 'MCA' },
  { id: 'arm', name: 'Arm and elbow', from: 0.38, to: 0.46, territory: 'MCA' },
  { id: 'hand', name: 'Hand and fingers', from: 0.46, to: 0.64, territory: 'MCA' },
  { id: 'face', name: 'Face', from: 0.64, to: 0.82, territory: 'MCA' },
  { id: 'mouth', name: 'Lips, tongue, larynx', from: 0.82, to: 1, territory: 'MCA' },
];
export function stripHits(center: number, width: number): StripPart[] {
  const c = clamp(center, 0, 1), w = clamp(width, 0.02, 1);
  const lo = c - w / 2, hi = c + w / 2;
  return STRIP.filter((p) => p.to > lo && p.from < hi);
}

/* ═════════════ Root finder */
export interface RootRow { root: string; weak: string; reflex: string; sens: string; disc: string }
export const ROOTS: RootRow[] = [
  { root: 'C5', weak: 'Shoulder abduction (deltoid), elbow flexion', reflex: 'Biceps', sens: 'Lateral upper arm', disc: 'C4-C5' },
  { root: 'C6', weak: 'Elbow flexion, wrist extension', reflex: 'Brachioradialis (and biceps)', sens: 'Radial forearm, thumb and index', disc: 'C5-C6' },
  { root: 'C7', weak: 'Elbow extension (triceps), wrist flexion', reflex: 'Triceps', sens: 'Middle finger', disc: 'C6-C7 (most common)' },
  { root: 'C8', weak: 'Finger flexion', reflex: 'None reliable', sens: 'Ring and little finger, ulnar hand', disc: 'C7-T1' },
  { root: 'T1', weak: 'Hand intrinsics (finger abduction)', reflex: 'None', sens: 'Medial forearm and elbow', disc: 'T1-T2 (rare)' },
  { root: 'L2', weak: 'Hip flexion', reflex: 'None reliable', sens: 'Anteromedial upper thigh', disc: 'L1-L2 (paracentral)' },
  { root: 'L3', weak: 'Knee extension, hip adduction', reflex: 'Patellar (partly)', sens: 'Anterior thigh to medial knee', disc: 'L2-L3 (paracentral)' },
  { root: 'L4', weak: 'Knee extension, ankle dorsiflexion', reflex: 'Patellar', sens: 'Medial leg and medial malleolus', disc: 'L3-L4 (paracentral)' },
  { root: 'L5', weak: 'Big toe extension, dorsiflexion, foot inversion, hip abduction', reflex: 'None reliable (medial hamstring)', sens: 'Lateral leg and dorsum of foot', disc: 'L4-L5 (paracentral)' },
  { root: 'S1', weak: 'Plantar flexion, foot eversion', reflex: 'Achilles', sens: 'Lateral foot, heel and sole', disc: 'L5-S1 (paracentral; most common lumbar level)' },
];
export const ROOT_CLUES = {
  weak: [
    ['deltoid', 'C5'], ['wrist-ext', 'C6'], ['triceps', 'C7'], ['finger-flex', 'C8'], ['intrinsics', 'T1'],
    ['hip-flex', 'L2'], ['knee-ext', 'L3'], ['dorsiflex', 'L4'], ['toe-ext', 'L5'], ['plantar', 'S1'],
  ],
  reflex: [['biceps', 'C5'], ['br', 'C6'], ['triceps', 'C7'], ['patellar', 'L4'], ['achilles', 'S1']],
  sens: [
    ['lat-arm', 'C5'], ['thumb', 'C6'], ['middle', 'C7'], ['little', 'C8'], ['med-forearm', 'T1'],
    ['ant-thigh', 'L2'], ['med-knee', 'L3'], ['med-malleolus', 'L4'], ['dorsum-foot', 'L5'], ['lat-foot', 'S1'],
  ],
} as const;
/** Score 2 for an exact hit and 1 for the adjacent root in the same limb (neighbouring roots overlap). */
export function rootScores(picks: { weak?: string; reflex?: string; sens?: string }): { root: string; score: number }[] {
  const order = ROOTS.map((r) => r.root);
  const acc: Record<string, number> = {};
  const add = (r: string | undefined) => {
    if (!r) return;
    const i = order.indexOf(r);
    if (i < 0) return;
    acc[r] = (acc[r] ?? 0) + 2;
    [i - 1, i + 1].forEach((j) => { if (j >= 0 && j < order.length && (i <= 4) === (j <= 4)) acc[order[j]] = (acc[order[j]] ?? 0) + 1; });
  };
  const find = (list: readonly (readonly [string, string])[], k?: string) => list.find((e) => e[0] === k)?.[1];
  add(find(ROOT_CLUES.weak, picks.weak));
  add(find(ROOT_CLUES.reflex, picks.reflex));
  add(find(ROOT_CLUES.sens, picks.sens));
  return order.map((root) => ({ root, score: acc[root] ?? 0 })).sort((a, b) => b.score - a.score || order.indexOf(a.root) - order.indexOf(b.root));
}

/* ═════════════ Spinal cord cross-section: tract components and the body regions they serve */
export type Tract = 'fgR' | 'fgL' | 'fcR' | 'fcL' | 'lcstArmR' | 'lcstArmL' | 'lcstLegR' | 'lcstLegL' | 'sttR' | 'sttL' | 'ahR' | 'ahL' | 'central';
export const TRACTS: Tract[] = ['fgR', 'fgL', 'fcR', 'fcL', 'lcstArmR', 'lcstArmL', 'lcstLegR', 'lcstLegL', 'sttR', 'sttL', 'ahR', 'ahL', 'central'];
export const TRACT_INFO: Record<Tract, { name: string; carries: string }> = {
  fgR: { name: 'Right fasciculus gracilis', carries: 'Position and vibration from the right leg and lower trunk; ascends on the same side and crosses in the medulla.' },
  fgL: { name: 'Left fasciculus gracilis', carries: 'Position and vibration from the left leg and lower trunk; crosses in the medulla.' },
  fcR: { name: 'Right fasciculus cuneatus', carries: 'Position and vibration from the right arm and upper trunk (T6 and above); crosses in the medulla.' },
  fcL: { name: 'Left fasciculus cuneatus', carries: 'Position and vibration from the left arm and upper trunk; crosses in the medulla.' },
  lcstArmR: { name: 'Right lateral corticospinal tract (arm fibres)', carries: 'Crossed already in the medullary pyramids: upper motor neurons for the right arm.' },
  lcstArmL: { name: 'Left lateral corticospinal tract (arm fibres)', carries: 'Upper motor neurons for the left arm.' },
  lcstLegR: { name: 'Right lateral corticospinal tract (trunk and leg fibres)', carries: 'Upper motor neurons for the right trunk and leg.' },
  lcstLegL: { name: 'Left lateral corticospinal tract (trunk and leg fibres)', carries: 'Upper motor neurons for the left trunk and leg.' },
  sttR: { name: 'Right lateral spinothalamic tract', carries: 'Pain and temperature from the LEFT body: fibres cross in the anterior white commissure within 1-2 segments of entry.' },
  sttL: { name: 'Left lateral spinothalamic tract', carries: 'Pain and temperature from the RIGHT body.' },
  ahR: { name: 'Right anterior horn', carries: 'Lower motor neurons for right-sided muscles of this segment.' },
  ahL: { name: 'Left anterior horn', carries: 'Lower motor neurons for left-sided muscles of this segment.' },
  central: { name: 'Central grey and anterior white commissure', carries: 'Crossing pain and temperature fibres of the segments at the lesion, from both sides.' },
};
export type Region = 'neck' | 'armU' | 'armF' | 'hand' | 'chestU' | 'chestL' | 'abd' | 'thigh' | 'leg' | 'foot' | 'saddle';
/** first and last segment index of each body region (approximate dermatomes and myotomes) */
export const REGION_SEG: Record<Region, [number, number]> = {
  neck: [3, 4], armU: [5, 5], armF: [6, 6], hand: [7, 9], chestU: [10, 14], chestL: [15, 18], abd: [19, 21],
  thigh: [21, 23], leg: [24, 25], foot: [25, 26], saddle: [27, 30],
};
export const ARM_REGIONS: Region[] = ['armU', 'armF', 'hand'];
export type Channel = 'motorUmn' | 'motorLmn' | 'dcml' | 'pain';
export type CordMap = Record<Channel, Record<'R' | 'L', Partial<Record<Region, number>>>>;
export function cordDeficits(lesion: Tract[], level: number): CordMap {
  const lv = clamp(level, 3, 26);
  const m: CordMap = { motorUmn: { R: {}, L: {} }, motorLmn: { R: {}, L: {} }, dcml: { R: {}, L: {} }, pain: { R: {}, L: {} } };
  const has = (t: Tract) => lesion.includes(t);
  const regions = Object.keys(REGION_SEG) as Region[];
  const set = (ch: Channel, side: 'R' | 'L', r: Region) => { m[ch][side][r] = 1; };
  for (const side of ['R', 'L'] as const) {
    const other = side === 'R' ? 'L' : 'R';
    for (const r of regions) {
      const [a, b] = REGION_SEG[r];
      const below = a > lv;
      const isArm = ARM_REGIONS.includes(r) || r === 'neck';
      // DCML: same side, below the level; gracilis = T7 and below, cuneatus = T6 and above
      if (below && has((a >= 15 ? `fg${side}` : `fc${side}`) as Tract)) set('dcml', side, r);
      // LCST: same side, UMN weakness below the level
      if (below && has((isArm ? `lcstArm${side}` : `lcstLeg${side}`) as Tract)) set('motorUmn', side, r);
      // STT: pain and temperature lost on the OTHER side from about 1-2 segments below
      if (a > lv + 1 && has(`stt${side}` as Tract)) set('pain', other, r);
      // anterior horn: same side, LMN weakness at the level
      if (a <= lv && b >= lv && has(`ah${side}` as Tract)) set('motorLmn', side, r);
      // commissure: both sides, pain and temperature at the level only (suspended loss)
      if (has('central') && a <= lv + 1 && b >= lv - 1) set('pain', side, r);
    }
  }
  return m;
}
export const CORD_PRESETS: Record<string, { name: string; tracts: Tract[]; level: number; summary: string }> = {
  complete: { name: 'Complete', tracts: [...TRACTS], level: 14, summary: 'All modalities lost below the level on both sides, LMN signs at the level, bladder and bowel lost; flaccid and areflexic at first (spinal shock), spastic later.' },
  brownR: { name: 'Brown-Séquard (R)', tracts: ['fgR', 'fcR', 'lcstArmR', 'lcstLegR', 'sttR', 'ahR'], level: 14, summary: 'Right side: weakness and loss of position and vibration below the lesion. Left side: loss of pain and temperature from 1-2 segments below.' },
  central: { name: 'Central cord', tracts: ['central', 'ahR', 'ahL', 'lcstArmR', 'lcstArmL'], level: 6, summary: 'Arms weaker than legs, cape-like pain and temperature loss at the level; classically an older person with cervical spondylosis after a hyperextension fall.' },
  anterior: { name: 'Anterior cord', tracts: ['lcstArmR', 'lcstArmL', 'lcstLegR', 'lcstLegL', 'sttR', 'sttL', 'ahR', 'ahL', 'central'], level: 14, summary: 'Motor, pain and temperature lost at and below the level; light touch and position sense preserved (dorsal columns spared). Anterior spinal artery territory.' },
  posterior: { name: 'Posterior cord', tracts: ['fgR', 'fgL', 'fcR', 'fcL'], level: 7, summary: 'Position and vibration lost below the level, with sensory ataxia and a positive Romberg; power and pain sense spared.' },
  scd: { name: 'B12 (SCD)', tracts: ['fgR', 'fgL', 'fcR', 'fcL', 'lcstLegR', 'lcstLegL'], level: 5, summary: 'Subacute combined degeneration: dorsal columns + lateral corticospinal tracts give sensory ataxia with spastic weakness and extensor plantars; ankle jerks may be lost from coexisting neuropathy.' },
  syrinx: { name: 'Syrinx', tracts: ['central'], level: 6, summary: 'Cape-like loss of pain and temperature over the shoulders and arms with light touch spared; later the anterior horns (hand wasting) and corticospinal tracts.' },
  als: { name: 'ALS pattern', tracts: ['ahR', 'ahL', 'lcstArmR', 'lcstArmL', 'lcstLegR', 'lcstLegL'], level: 7, summary: 'Mixed UMN and LMN signs with no sensory loss: a degeneration of motor neurons, not a focal cord lesion.' },
};

/* ═════════════ Lesion localizer: neuraxis levels and finding weights */
export type LevelId = 'cortex' | 'capsule' | 'thalamus' | 'bg' | 'cerebellum' | 'midbrain' | 'pons' | 'medulla' | 'cord' | 'horn' | 'root' | 'plexus' | 'nerve' | 'nmj' | 'muscle';
export const LEVELS: { id: LevelId; name: string; short: string; tier: 'brain' | 'stem' | 'cord' | 'pns' }[] = [
  { id: 'cortex', name: 'Cerebral cortex', short: 'Cortex', tier: 'brain' },
  { id: 'capsule', name: 'Internal capsule / subcortical white matter', short: 'Int. capsule', tier: 'brain' },
  { id: 'thalamus', name: 'Thalamus', short: 'Thalamus', tier: 'brain' },
  { id: 'bg', name: 'Basal ganglia', short: 'Basal ganglia', tier: 'brain' },
  { id: 'cerebellum', name: 'Cerebellum', short: 'Cerebellum', tier: 'brain' },
  { id: 'midbrain', name: 'Midbrain', short: 'Midbrain', tier: 'stem' },
  { id: 'pons', name: 'Pons', short: 'Pons', tier: 'stem' },
  { id: 'medulla', name: 'Medulla', short: 'Medulla', tier: 'stem' },
  { id: 'cord', name: 'Spinal cord', short: 'Spinal cord', tier: 'cord' },
  { id: 'horn', name: 'Anterior horn cell', short: 'Anterior horn', tier: 'cord' },
  { id: 'root', name: 'Nerve root', short: 'Root', tier: 'pns' },
  { id: 'plexus', name: 'Plexus', short: 'Plexus', tier: 'pns' },
  { id: 'nerve', name: 'Peripheral nerve', short: 'Nerve', tier: 'pns' },
  { id: 'nmj', name: 'Neuromuscular junction', short: 'NMJ', tier: 'pns' },
  { id: 'muscle', name: 'Muscle', short: 'Muscle', tier: 'pns' },
];
export interface Finding { id: string; label: string; w: Partial<Record<LevelId, number>>; why: string }
export const FINDINGS: Finding[] = [
  { id: 'faceArm', label: 'Face and arm weaker than leg, one side', w: { cortex: 3, capsule: 1 }, why: 'Face and hand occupy the lateral motor strip (MCA territory); the leg lies medially (ACA).' },
  { id: 'faceArmLegEqual', label: 'Face, arm and leg equally weak on one side, no sensory loss', w: { capsule: 3, pons: 2, cortex: -1 }, why: 'Motor fibres for the whole half body converge in the posterior limb of the internal capsule and the basis pontis: a small lacune gives pure motor hemiparesis.' },
  { id: 'aphasia', label: 'Aphasia, neglect or apraxia', w: { cortex: 4, thalamus: 1, capsule: -1 }, why: 'Language, attention and praxis are cortical functions; only large subcortical or thalamic lesions mimic them.' },
  { id: 'cortSens', label: 'Cortical sensory loss (astereognosis, agraphesthesia, extinction)', w: { cortex: 3 }, why: 'Primary sensation is intact but the parietal cortex cannot interpret it.' },
  { id: 'hemiSensAll', label: 'All sensation lost over one half of face and body, little weakness', w: { thalamus: 4, capsule: 1, cortex: 1 }, why: 'VPL (body) and VPM (face) relay every modality from the opposite side: pure sensory stroke.' },
  { id: 'crossed', label: 'Crossed signs: cranial nerve deficit on one side, body deficit on the other', w: { midbrain: 3, pons: 3, medulla: 3, cortex: -3, capsule: -3, cord: -3 }, why: 'Only in the brainstem do a cranial nerve nucleus (ipsilateral) and a long tract that crosses lower down (contralateral body) lie side by side.' },
  { id: 'cn3', label: 'Ptosis with the eye down and out (CN III)', w: { midbrain: 4, nmj: 1 }, why: 'The CN III nucleus and fascicle lie in the midbrain (Weber: CN III + contralateral hemiparesis).' },
  { id: 'cn67', label: 'Lateral rectus palsy or LMN facial palsy', w: { pons: 4, nerve: 1 }, why: 'The CN VI and VII nuclei lie in the pons (Millard-Gubler: VI/VII + contralateral hemiparesis).' },
  { id: 'bulbar', label: 'Dysphagia, hoarseness, ipsilateral face and contralateral body pain loss', w: { medulla: 4, nmj: 1 }, why: 'Nucleus ambiguus, the spinal trigeminal nucleus and the crossed spinothalamic tract sit together in the lateral medulla (Wallenberg).' },
  { id: 'ataxiaIpsi', label: 'Limb ataxia on one side, no weakness', w: { cerebellum: 4, pons: 1, medulla: 1 }, why: 'Each cerebellar hemisphere coordinates the limbs on its own side (the pathway crosses twice).' },
  { id: 'movement', label: 'Rest tremor, rigidity, bradykinesia or chorea, power normal', w: { bg: 4 }, why: 'Basal ganglia circuits scale and select movement; they do not cause weakness.' },
  { id: 'sensLevel', label: 'Sensory level on the trunk', w: { cord: 5, cortex: -2, nerve: -2 }, why: 'A horizontal sensory level is the signature of a spinal cord lesion.' },
  { id: 'bilatLegsUmn', label: 'Both legs weak and spastic, with bladder involvement', w: { cord: 4, cortex: 1 }, why: 'Bilateral long-tract signs below the arms with sphincter involvement point to the cord; a parasagittal (falx) mass can mimic it.' },
  { id: 'fasc', label: 'Fasciculations and atrophy, no sensory loss', w: { horn: 4, root: 1, nerve: 1 }, why: 'Loss of lower motor neurons with intact sensory pathways.' },
  { id: 'dermatomal', label: 'Radiating limb pain, dermatomal numbness, one reflex lost', w: { root: 5, plexus: 1 }, why: 'A single root maps to one dermatome, one myotome and one reflex.' },
  { id: 'oneLimbMulti', label: 'One limb: weakness and numbness beyond one root or nerve, no spine pain', w: { plexus: 4, root: 1 }, why: 'A plexus lesion crosses root and nerve boundaries within one limb.' },
  { id: 'stocking', label: 'Stocking-glove sensory loss, distal weakness, ankle jerks lost', w: { nerve: 5 }, why: 'A length-dependent axonal polyneuropathy affects the longest fibres first.' },
  { id: 'fatigable', label: 'Fatigable ptosis, diplopia or proximal weakness; sensation and reflexes normal', w: { nmj: 5, muscle: 1, midbrain: -1 }, why: 'Fatigability without sensory loss is the hallmark of postsynaptic NMJ disease (myasthenia gravis).' },
  { id: 'proximal', label: 'Symmetric proximal weakness (stairs, combing hair), sensation normal', w: { muscle: 4, nmj: 2, horn: 1 }, why: 'Myopathies affect large proximal muscles first; reflexes are kept until late.' },
  { id: 'umnSigns', label: 'Hyperreflexia, spasticity, extensor plantar', w: { cortex: 1, capsule: 2, pons: 1, midbrain: 1, medulla: 1, cord: 2, horn: 1, root: -3, plexus: -3, nerve: -3, nmj: -3, muscle: -3 }, why: 'Upper motor neuron signs place the lesion in the CNS, from cortex to cord; ALS is the exception that shows both kinds.' },
  { id: 'lmnSigns', label: 'Hyporeflexia, flaccid tone, atrophy', w: { horn: 2, root: 2, plexus: 2, nerve: 3, cortex: -2, capsule: -2, cord: -1 }, why: 'Lower motor neuron signs place the lesion from the anterior horn outward (or an acute cord lesion in spinal shock).' },
  { id: 'noSens', label: 'Weakness with entirely normal sensation', w: { horn: 2, nmj: 2, muscle: 2, capsule: 1, nerve: -2, plexus: -2, root: -1 }, why: 'Pure motor syndromes: motor neuron, NMJ, muscle, or a pure motor lacune.' },
];
export function rankLevels(picked: string[]): { id: LevelId; score: number; plus: string[]; minus: string[] }[] {
  const rows = LEVELS.map((l) => ({ id: l.id, score: 0, plus: [] as string[], minus: [] as string[] }));
  for (const f of FINDINGS.filter((x) => picked.includes(x.id))) {
    for (const r of rows) {
      const v = f.w[r.id] ?? 0;
      r.score += v;
      if (v > 0) r.plus.push(f.id);
      if (v < 0) r.minus.push(f.id);
    }
  }
  const pos = (id: LevelId) => LEVELS.findIndex((l) => l.id === id);
  return rows.sort((a, b) => b.score - a.score || pos(a.id) - pos(b.id));
}
export const levelIndex = (id: LevelId) => LEVELS.findIndex((l) => l.id === id);

/* ═════════════ Self-tests */
const zeros = Object.fromEntries(KEY_MUSCLES.map((m) => [m.seg, 0]));
const fives = Object.fromEntries(KEY_MUSCLES.map((m) => [m.seg, 5]));
const upper5 = { ...zeros, C5: 5, C6: 5, C7: 5, C8: 5, T1: 5 };
const base = { nli: 14, vac: false, dap: false, lt45: false, pp45: false, right: upper5, left: upper5, nonKeyBelow: false, allNormal: false };
const aisA = aisGrade(base);
const aisB = aisGrade({ ...base, lt45: true });
const legs4 = { ...upper5, L2: 3, L3: 3, L4: 2, L5: 2, S1: 2 };
const legs6 = { ...upper5, L2: 3, L3: 3, L4: 3, L5: 2, S1: 2 };
const aisC = aisGrade({ ...base, vac: true, dap: true, lt45: true, pp45: true, right: legs4, left: legs4 });
const aisD = aisGrade({ ...base, vac: true, dap: true, lt45: true, pp45: true, right: legs6, left: legs4 });
const aisCfar = aisGrade({ ...base, pp45: true, right: { ...upper5, L4: 1 } });
const aisE = aisGrade({ ...base, nli: 5, vac: true, dap: true, lt45: true, pp45: true, right: fives, left: fives, allNormal: true });
const bsR = cordDeficits(CORD_PRESETS.brownR.tracts, 14);
const cc = cordDeficits(CORD_PRESETS.central.tracts, 6);
const myRank = rankLevels(['fatigable', 'noSens']);
const weberRank = rankLevels(['crossed', 'cn3']);
const rs = rootScores({ weak: 'wrist-ext', reflex: 'br', sens: 'thumb' });
const cn6 = eyePositions('cn6', 'R', 1, 0);
const inoL = eyePositions('ino', 'L', 1, 0);
const half = eyePositions('oneHalf', 'R', -1, 0);
const h1 = hints('normal', 'fixed', false);
const h2 = hints('corrective', 'fixed', false);
const an = anisocoria('horner');
const an3 = anisocoria('cn3');

export const TESTS: SelfTest[] = [
  ['local: ISNCSCI key muscles per side = 10', KEY_MUSCLES.length, 10, 0],
  ['local: segment index L4 = 24', segIndex('L4'), 24, 0],
  ['local: segment index T1 = 9', segIndex('T1'), 9, 0],
  ['local: AIS no sacral sparing -> A (1)', AIS_CODE[aisA.grade], 1, 0],
  ['local: AIS sacral sensory sparing only -> B (2)', AIS_CODE[aisB.grade], 2, 0],
  ['local: AIS VAC, 4/10 below NLI grade >=3 -> C (3)', AIS_CODE[aisC.grade], 3, 0],
  ['local: AIS VAC, 5/10 below NLI grade >=3 -> D (4)', AIS_CODE[aisD.grade], 4, 0],
  ['local: AIS sacral pin prick + L4 flicker (>3 levels below T6) -> C (3)', AIS_CODE[aisCfar.grade], 3, 0],
  ['local: AIS all normal after deficit -> E (5)', AIS_CODE[aisE.grade], 5, 0],
  ['local: aphasia nonfluent/comprehends/no repetition = Broca (index 0)', APHASIA_ORDER.indexOf(classifyAphasia(false, true, false, false)), 0, 0],
  ['local: aphasia fluent/comprehends/no repetition = conduction (2)', APHASIA_ORDER.indexOf(classifyAphasia(true, true, false, false)), 2, 0],
  ['local: aphasia fluent/poor comprehension/repeats = TC sensory (5)', APHASIA_ORDER.indexOf(classifyAphasia(true, false, true, false)), 5, 0],
  ['local: aphasia nonfluent/poor comprehension/repeats = mixed TC (6)', APHASIA_ORDER.indexOf(classifyAphasia(false, false, true, false)), 6, 0],
  ['local: reflex grade 4 -> UMN (2)', reflexPattern(4, 'flexor'), 2, 0],
  ['local: reflex grade 0 flexor -> LMN (1)', reflexPattern(0, 'flexor'), 1, 0],
  ['local: reflex grade 2 extensor plantar -> UMN (2)', reflexPattern(2, 'extensor'), 2, 0],
  ['local: reflex grade 3 symmetric flexor -> normal (0)', reflexPattern(3, 'flexor', 3), 0, 0],
  ['local: chiasm lesion = 4 field quadrants lost (2 per eye)', vfQuadrantCount('chiasm'), 4, 0],
  ['local: left optic nerve = 4 quadrants (one eye)', vfQuadrantCount('onL'), 4, 0],
  ['local: Brown-Sequard right T6: right leg weak (1)', bsR.motorUmn.R.thigh ?? 0, 1, 0],
  ['local: Brown-Sequard right T6: left leg pain/temp lost (1)', bsR.pain.L.thigh ?? 0, 1, 0],
  ['local: Brown-Sequard right T6: right leg pain/temp kept (0)', bsR.pain.R.thigh ?? 0, 0, 0],
  ['local: central cord C6: legs not weak (0)', cc.motorUmn.R.thigh ?? 0, 0, 0],
  ['local: central cord C6: hand weak (1)', cc.motorUmn.R.hand ?? 0, 1, 0],
  ['local: localizer fatigable + normal sensation ranks NMJ first', levelIndex(myRank[0].id), levelIndex('nmj'), 0],
  ['local: localizer crossed + CN III ranks midbrain first', levelIndex(weberRank[0].id), levelIndex('midbrain'), 0],
  ['local: root finder wrist ext + BR + thumb = C6 (score 6)', rs[0].root === 'C6' ? rs[0].score : -1, 6, 0],
  ['local: right CN VI: right eye fails to abduct on right gaze (x <= 0.1)', cn6.R.x <= 0.1 ? 1 : 0, 1, 0],
  ['local: left INO: left eye adduction on right gaze = 0.15', inoL.L.x, 0.15, 0.001],
  ['local: right 1.5 syndrome: left eye still abducts on left gaze (x = -1)', half.L.x, -1, 0],
  ['local: HINTS normal impulse = central (1)', h1.verdict === 'central' ? 1 : 0, 1, 0],
  ['local: HINTS all benign = peripheral (1)', h2.verdict === 'peripheral' ? 1 : 0, 1, 0],
  ['local: Horner anisocoria in dark = 1.7 mm', an.dark, 1.7, 0.01],
  ['local: CN III anisocoria in light = 3.5 mm', an3.light, 3.5, 0.01],
  ['local: light in a blind eye leaves both pupils dark-sized (6.5 mm)', litPupil(0), 6.5, 0],
  ['local: homunculus foot is ACA territory (1)', stripHits(0.09, 0.02).every((p) => p.territory === 'ACA') ? 1 : 0, 1, 0],
  ['local: UMN facial palsy spares forehead (forehead weak = 0)', facePattern('umn').forehead ? 1 : 0, 0, 0],
];
