import type { SelfTest } from './types';

/* Domain demyel: McDonald 2024/2017 engine, IPND 2015 NMOSD and 2023 MOGAD criteria engines,
   EDSS ambulation mapping, natalizumab PML risk table and relapse classification.
   Every rule here is checked in /mnt/project-files/neuro-work/verified-demyel.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const whole = (v: number, lo = 0, hi = 99) => Math.round(clamp(v, lo, hi));

/* ═════════════ McDonald criteria */
export type Region = 'pv' | 'ctx' | 'it' | 'sc' | 'on';
export const REGIONS: { id: Region; name: string; short: string; hint: string }[] = [
  { id: 'pv', name: 'Periventricular', short: 'PV', hint: 'Touches the lateral ventricle with no white matter in between' },
  { id: 'ctx', name: 'Cortical or juxtacortical', short: 'C/JC', hint: 'Within the cortex or touching it' },
  { id: 'it', name: 'Infratentorial', short: 'IT', hint: 'Brainstem, cerebellar peduncles or cerebellum' },
  { id: 'sc', name: 'Spinal cord', short: 'SC', hint: 'Any cord level' },
  { id: 'on', name: 'Optic nerve', short: 'ON', hint: 'MRI lesion, or OCT inter-eye pRNFL ≥6 µm / GCIPL ≥4 µm, or delayed VEP (2024 only)' },
];

export type Presentation = 'attack' | 'progressive' | 'ris' | 'nonspecific';
export type Csf = 'none' | 'ocb' | 'kflc';
export interface McInput {
  lesions: Record<Region, number>;
  /** at least one gadolinium-enhancing lesion on the current scan */
  enhancing: boolean;
  /** new T2 or enhancing lesion compared with an earlier scan */
  newLesion: boolean;
  /** number of clinical attacks (typical presentation) */
  attacks: number;
  presentation: Presentation;
  csf: Csf;
  /** white-matter lesions showing a central vein */
  cvs: number;
  /** paramagnetic rim lesions */
  prl: number;
  age: number;
  vascularRisk: boolean;
}

export const totalLesions = (l: Record<Region, number>) => REGIONS.reduce((s, r) => s + whole(l[r.id] ?? 0), 0);
/** Brain white-matter lesions used for the CVS denominator (periventricular, juxtacortical, infratentorial). */
export const wmLesions = (l: Record<Region, number>) => whole(l.pv ?? 0) + whole(l.ctx ?? 0) + whole(l.it ?? 0);

/** Regions with ≥1 typical lesion. 2017 has four regions (no optic nerve). */
export function disRegions(l: Record<Region, number>, version: 2017 | 2024 = 2024): Region[] {
  return REGIONS.filter((r) => (version === 2024 || r.id !== 'on') && whole(l[r.id] ?? 0) >= 1).map((r) => r.id);
}

/** Select-6 rule: ≥6 CVS-positive WM lesions; if fewer than 10 WM lesions, a majority must be CVS-positive. */
export function cvsPositive(cvs: number, wm: number) {
  const c = whole(cvs), w = whole(wm);
  if (c <= 0 || w <= 0) return false;
  const cc = Math.min(c, w);
  if (cc >= 6) return true;
  return w < 10 && cc > w / 2;
}

/** DIT ways: simultaneous enhancing + non-enhancing lesions, a new lesion on follow-up, or a second attack. */
export function ditWays(i: McInput) {
  const total = totalLesions(i.lesions);
  return {
    simultaneous: i.enhancing && total >= 2,
    newLesion: i.newLesion && total >= 1,
    secondAttack: i.presentation === 'attack' && whole(i.attacks, 0, 9) >= 2,
  };
}

export interface McResult { ms: boolean; title: string; rule: string; notes: string[] }

export function mcdonald2024(i: McInput): McResult & { regions: Region[]; dis: boolean; dit: boolean; csfPos: boolean; cvs: boolean; prl: boolean } {
  const regions = disRegions(i.lesions, 2024);
  const sc = whole(i.lesions.sc ?? 0);
  const progressiveSc = i.presentation === 'progressive' && sc >= 2;
  const dis = regions.length >= 2 || progressiveSc;
  const w = ditWays(i);
  const dit = w.simultaneous || w.newLesion || w.secondAttack;
  const csfPos = i.csf !== 'none';
  const cvs = cvsPositive(i.cvs, wmLesions(i.lesions));
  const prl = whole(i.prl) >= 1;
  const notes: string[] = [];
  const age = clamp(i.age, 1, 99);
  if (age >= 50 || i.vascularRisk) {
    const extra = sc >= 1 || csfPos || cvs;
    notes.push(extra
      ? 'Age ≥50 or vascular risk: a recommended confirming feature is present (spinal cord lesion, positive CSF or CVS).'
      : 'Age ≥50 or vascular risk: the criteria strongly recommend a spinal cord lesion, positive CSF or CVS before calling it MS. None is present.');
  }
  if (age < 12) notes.push('Child <12 y: test MOG-IgG by cell-based assay; do not apply the criteria to a first ADEM presentation.');
  else if (age < 18) notes.push('Age 12-17 y: test MOG-IgG if any atypical feature.');
  const base = { regions, dis, dit, csfPos, cvs, prl };
  if (totalLesions(i.lesions) === 0) return { ...base, ms: false, title: 'No typical lesions', rule: 'MRI shows no lesion in any of the 5 locations.', notes };

  if (i.presentation === 'attack' || i.presentation === 'progressive') {
    const clinical = i.presentation === 'attack' ? 'typical attack' : '≥12 months of progression';
    if (regions.length >= 4) return { ...base, ms: true, title: 'MS (2024)', rule: `${clinical} + lesions in ${regions.length} of 5 locations: DIS in ≥4 locations needs no DIT, CSF or CVS.`, notes };
    if (dis) {
      const by = [dit && 'DIT', csfPos && (i.csf === 'kflc' ? 'kFLC' : 'CSF OCB'), cvs && 'CVS select-6'].filter(Boolean) as string[];
      const where = progressiveSc && regions.length < 2 ? '≥2 spinal cord lesions' : `${regions.length} locations`;
      if (by.length) return { ...base, ms: true, title: 'MS (2024)', rule: `${clinical} + DIS (${where}) + ${by.join(' + ')}.`, notes };
      return { ...base, ms: false, title: 'Not yet', rule: `DIS is met (${where}) but there is no DIT, positive CSF or CVS. Add CSF, susceptibility MRI, or follow-up MRI.`, notes };
    }
    const pairs = [csfPos && cvs && 'CSF + CVS', csfPos && prl && 'CSF + PRL', dit && cvs && 'DIT + CVS', dit && prl && 'DIT + PRL'].filter(Boolean) as string[];
    if (pairs.length) return { ...base, ms: true, title: 'MS (2024)', rule: `${clinical} + 1 location + ${pairs[0]}: the single-location pathway needs (CSF or DIT) AND (CVS or PRL).`, notes };
    return { ...base, ms: false, title: 'Not yet', rule: 'Only 1 location: needs (positive CSF or DIT) together with (CVS select-6 or ≥1 PRL).', notes };
  }
  const label = i.presentation === 'ris' ? 'Radiologically isolated syndrome' : 'Symptoms that are not a typical attack';
  if (!dis) return { ...base, ms: false, title: 'Not MS', rule: `${label}: DIS (≥2 locations) is required first.`, notes };
  const by = [dit && 'DIT', csfPos && (i.csf === 'kflc' ? 'kFLC' : 'CSF OCB'), cvs && 'CVS select-6'].filter(Boolean) as string[];
  if (by.length) return { ...base, ms: true, title: 'MS (2024)', rule: `${label} + DIS + ${by.join(' + ')}. New in 2024: this can be MS without a clinical attack.`, notes };
  return { ...base, ms: false, title: 'Not yet', rule: `${label} with DIS: needs DIT, positive CSF or CVS. DIS in ≥4 locations alone is not enough here.`, notes };
}

export function mcdonald2017(i: McInput): McResult & { regions: Region[] } {
  const regions = disRegions(i.lesions, 2017);
  const w = ditWays(i);
  const ditMri = w.simultaneous || w.newLesion;
  const ocb = i.csf === 'ocb';
  const notes: string[] = [];
  if (i.csf === 'kflc') notes.push('kFLC did not count in 2017; only CSF-specific oligoclonal bands could substitute for DIT.');
  if (whole(i.lesions.on ?? 0) > 0) notes.push('Optic nerve lesions did not count toward DIS in 2017.');
  if (i.presentation === 'ris' || i.presentation === 'nonspecific') return { regions, ms: false, title: 'Not MS (2017)', rule: 'In 2017 MS needed a clinical attack or progression; RIS stayed RIS.', notes };
  if (i.presentation === 'progressive') {
    const brain = whole(i.lesions.pv ?? 0) + whole(i.lesions.ctx ?? 0) + whole(i.lesions.it ?? 0) >= 1;
    const cord = whole(i.lesions.sc ?? 0) >= 2;
    const n = [brain, cord, ocb].filter(Boolean).length;
    return n >= 2
      ? { regions, ms: true, title: 'PPMS (2017)', rule: `1 year of progression + ${n} of 3 (brain lesion, ≥2 cord lesions, OCB).`, notes }
      : { regions, ms: false, title: 'Not yet (2017)', rule: `PPMS needed 2 of 3: ≥1 brain lesion (PV, C/JC or IT), ≥2 spinal cord lesions, OCB. Has ${n}.`, notes };
  }
  if (regions.length < 2) return { regions, ms: false, title: 'Not yet (2017)', rule: 'DIS needed ≥1 T2 lesion in ≥2 of 4 areas (PV, C/JC, IT, SC). Simplified: assumes objective clinical evidence of 1 lesion.', notes };
  if (w.secondAttack) return { regions, ms: true, title: 'MS (2017)', rule: '≥2 attacks (DIT) + DIS on MRI.', notes };
  if (ditMri || ocb) return { regions, ms: true, title: 'MS (2017)', rule: `1 attack + DIS + ${ditMri ? 'DIT on MRI' : 'CSF-specific OCB (substitutes for DIT)'}.`, notes };
  return { regions, ms: false, title: 'Not yet (2017)', rule: '1 attack + DIS but no DIT on MRI and no OCB.', notes };
}

/* ═════════════ Spinal cord segments (LETM) */
export const VERTEBRAE = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'L1'];
/** Contiguous vertebral segments spanned by a lesion from top to bottom (inclusive). */
export function segments(top: number, bottom: number) {
  const a = whole(top, 0, VERTEBRAE.length - 1), b = whole(bottom, 0, VERTEBRAE.length - 1);
  return Math.abs(b - a) + 1;
}
export const isLetm = (n: number) => whole(n) >= 3;

/* ═════════════ IPND 2015 NMOSD */
export type Core = 'on' | 'myelitis' | 'aps' | 'brainstem' | 'dienceph' | 'cerebral';
export const CORES: { id: Core; name: string; mri: string; big3: boolean }[] = [
  { id: 'on', name: 'Optic neuritis', mri: 'Brain MRI normal or nonspecific WM only, OR optic nerve T2/Gd lesion over >½ the nerve length or involving the chiasm', big3: true },
  { id: 'myelitis', name: 'Acute myelitis', mri: 'Intramedullary lesion over ≥3 contiguous segments (LETM), or focal cord atrophy over ≥3 segments', big3: true },
  { id: 'aps', name: 'Area postrema syndrome (hiccups or nausea and vomiting)', mri: 'Dorsal medulla / area postrema lesion', big3: true },
  { id: 'brainstem', name: 'Acute brainstem syndrome', mri: 'Periependymal brainstem lesion', big3: false },
  { id: 'dienceph', name: 'Symptomatic narcolepsy or acute diencephalic syndrome', mri: 'NMOSD-typical diencephalic lesion', big3: false },
  { id: 'cerebral', name: 'Symptomatic cerebral syndrome', mri: 'NMOSD-typical brain lesion', big3: false },
];
const coreName = (c: Core) => CORES.find((x) => x.id === c)?.name.split(' (')[0].toLowerCase() ?? c;
export interface IpndInput { aqp4: 'pos' | 'neg' | 'unknown'; cores: Core[]; mriMet: Core[]; excluded: boolean }
export function ipnd(i: IpndInput): { met: boolean; title: string; rule: string } {
  const cores = [...new Set(i.cores)];
  if (!cores.length) return { met: false, title: 'No core characteristic', rule: 'NMOSD needs at least 1 of the 6 core clinical characteristics.' };
  if (i.aqp4 === 'pos') {
    if (!i.excluded) return { met: false, title: 'Exclude alternatives first', rule: 'AQP4-IgG+ with ≥1 core characteristic meets criteria once alternative diagnoses are excluded.' };
    return { met: true, title: 'NMOSD with AQP4-IgG', rule: `${cores.length} core characteristic${cores.length > 1 ? 's' : ''} + positive AQP4-IgG (cell-based assay) + alternatives excluded. No MRI requirement applies.` };
  }
  const valid = cores.filter((c) => i.mriMet.includes(c));
  const big = valid.filter((c) => CORES.find((x) => x.id === c)?.big3);
  const why: string[] = [];
  if (valid.length < 2) why.push(`needs ≥2 different core characteristics meeting MRI requirements (has ${valid.length})`);
  if (!big.length) why.push('at least 1 must be optic neuritis, LETM myelitis or area postrema syndrome');
  if (!i.excluded) why.push('alternative diagnoses must be excluded');
  const label = i.aqp4 === 'neg' ? 'AQP4-IgG negative' : 'AQP4-IgG unknown';
  if (why.length) return { met: false, title: `${label}: criteria not met`, rule: `Stricter pathway: ${why.join('; ')}.` };
  return { met: true, title: `NMOSD without AQP4-IgG (${i.aqp4 === 'neg' ? 'seronegative' : 'status unknown'})`, rule: `${valid.length} different core characteristics (dissemination in space), including ${big.map(coreName).join(' and ')}, each with its MRI requirement met. Test MOG-IgG in seronegative patients.` };
}

/* ═════════════ MOGAD 2023 */
export type MogSerum = 'clear' | 'low' | 'notiter' | 'neg';
/** Fixed cell-based assay titre (reciprocal) to category: ≥100 clear, 10 to <100 low. */
export function mogFixedCategory(reciprocal: number): MogSerum {
  const t = fin(reciprocal, 0);
  if (t >= 100) return 'clear';
  if (t >= 10) return 'low';
  return 'neg';
}
export interface MogInput { core: boolean; serum: MogSerum; csfPos: boolean; aqp4Neg: boolean; supporting: number; msExcluded: boolean }
export function mogad(i: MogInput): { met: boolean; title: string; rule: string } {
  if (!i.core) return { met: false, title: 'No core event', rule: 'MOGAD needs a core demyelinating event: ON, myelitis, ADEM, cerebral mono/polyfocal deficits, brainstem/cerebellar deficits or cortical encephalitis.' };
  if (!i.msExcluded) return { met: false, title: 'Exclude better diagnoses first', rule: 'Criterion C: exclusion of a better diagnosis, including MS.' };
  if (i.serum === 'clear') return { met: true, title: 'MOGAD', rule: 'Core event + clear-positive serum MOG-IgG (fixed CBA ≥1:100): no supporting feature needed.' };
  const route = i.serum === 'low' ? 'Low-positive serum (1:10 to <1:100)' : i.serum === 'notiter' ? 'Positive serum without a titre' : i.csfPos ? 'Seronegative but CSF MOG-IgG positive' : '';
  if (!route) return { met: false, title: 'MOG-IgG negative', rule: 'Serum and CSF negative. If tested after steroids or PLEX, repeat serum ≥3 months later.' };
  const need: string[] = [];
  if (!i.aqp4Neg) need.push('AQP4-IgG must be negative');
  if (whole(i.supporting) < 1) need.push('≥1 supporting clinical or MRI feature');
  if (need.length) return { met: false, title: 'Not met', rule: `${route}: also needs ${need.join(' and ')}.` };
  const n = whole(i.supporting);
  return { met: true, title: 'MOGAD', rule: `${route} + AQP4-IgG negative + ${n} supporting feature${n > 1 ? 's' : ''}.` };
}

/* ═════════════ EDSS (Kurtzke) steps */
export type EdssIcon = 'none' | 'walk' | 'cane' | 'canes' | 'chair' | 'bed' | 'death';
export const EDSS: { step: number; def: string; icon: EdssIcon }[] = [
  { step: 0, def: 'Normal neurological exam.', icon: 'none' },
  { step: 1, def: 'No disability, minimal signs in 1 functional system (FS).', icon: 'none' },
  { step: 1.5, def: 'No disability, minimal signs in 2 of 7 FS.', icon: 'none' },
  { step: 2, def: 'Minimal disability in 1 of 7 FS.', icon: 'none' },
  { step: 2.5, def: 'Minimal disability in 2 FS.', icon: 'none' },
  { step: 3, def: 'Moderate disability in 1 FS, or mild disability in 3-4 FS; fully ambulatory.', icon: 'walk' },
  { step: 3.5, def: 'Fully ambulatory; moderate disability in 1 FS plus mild in 1-2, or moderate in 2 FS, or mild in 5 FS.', icon: 'walk' },
  { step: 4, def: 'Fully ambulatory without aid, up ~12 h a day despite relatively severe disability; walks 500 m without aid or rest.', icon: 'walk' },
  { step: 4.5, def: 'Fully ambulatory without aid most of the day, able to work a full day; walks 300 m without aid or rest.', icon: 'walk' },
  { step: 5, def: 'Walks ~200 m without aid or rest; disability impairs full daily activities.', icon: 'walk' },
  { step: 5.5, def: 'Walks ~100 m without aid or rest; disability precludes full daily activities.', icon: 'walk' },
  { step: 6, def: 'Intermittent or unilateral constant assistance (cane, crutch, brace) to walk 100 m, with or without resting.', icon: 'cane' },
  { step: 6.5, def: 'Constant bilateral assistance (canes, crutches, braces) to walk 20 m without resting.', icon: 'canes' },
  { step: 7, def: 'Cannot walk beyond ~5 m even with aid; essentially restricted to wheelchair; wheels self, transfers alone; up in chair ~12 h a day.', icon: 'chair' },
  { step: 7.5, def: 'Cannot take more than a few steps; restricted to wheelchair; may need aid to transfer; may need a motorized chair.', icon: 'chair' },
  { step: 8, def: 'Essentially restricted to bed, chair or wheelchair, may be out of bed much of the day; retains self-care; effective use of arms.', icon: 'bed' },
  { step: 8.5, def: 'Essentially restricted to bed much of the day; some effective use of arms; retains some self-care.', icon: 'bed' },
  { step: 9, def: 'Helpless bed patient; can communicate and eat.', icon: 'bed' },
  { step: 9.5, def: 'Unable to communicate effectively or eat/swallow.', icon: 'bed' },
  { step: 10, def: 'Death due to MS.', icon: 'death' },
];
export type Aid = 'none' | 'unilateral' | 'bilateral';
/** Ambulation-anchored EDSS step (4.0-7.0). Steps below 4.0 depend on the functional systems, not walking. */
export function edssAmbulation(meters: number, aid: Aid): { step: number; note: string } {
  const m = clamp(meters, 0, 2000);
  if (aid === 'none') {
    if (m >= 500) return { step: 4, note: '≥500 m unaided: EDSS ≤4.0. Steps 0-4.0 are set by the functional system scores.' };
    if (m >= 300) return { step: 4.5, note: '300-499 m unaided.' };
    if (m >= 200) return { step: 5, note: '200-299 m unaided.' };
    if (m >= 100) return { step: 5.5, note: '100-199 m unaided.' };
    return { step: 6, note: '<100 m unaided: an aid is needed to reach 100 m, so at least 6.0; re-test with the aid.' };
  }
  if (aid === 'unilateral') {
    if (m >= 100) return { step: 6, note: 'Unilateral aid, ≥100 m.' };
    if (m >= 5) return { step: 6.5, note: 'Unilateral aid cannot reach 100 m: test with bilateral support (6.5 needs 20 m with bilateral support).' };
    return { step: 7, note: '<5 m even with aid.' };
  }
  if (m >= 20) return { step: 6.5, note: 'Bilateral support, ≥20 m without resting.' };
  if (m >= 5) return { step: 7, note: '5-19 m with bilateral support falls short of the 6.5 anchor; formal Neurostatus rules decide borderline cases.' };
  return { step: 7, note: '<5 m even with aid.' };
}

/* ═════════════ Natalizumab PML risk (per 1,000 anti-JCV antibody positive patients; EU risk table) */
export const PML_BINS = ['1-12', '13-24', '25-36', '37-48', '49-60', '61-72'];
export type PmlRow = 'noIndex' | 'low' | 'mid' | 'high' | 'priorIS';
export const PML_TABLE: Record<PmlRow, number[]> = {
  noIndex: [0.1, 0.6, 2, 4, 5, 6],
  low: [0.1, 0.1, 0.2, 0.4, 0.5, 0.6],
  mid: [0.1, 0.3, 0.8, 2, 2, 3],
  high: [0.2, 0.9, 3, 7, 8, 10],
  priorIS: [0.3, 0.4, 4, 8, 8, 6],
};
/** Index band: 0 = ≤0.9, 1 = >0.9 to ≤1.5, 2 = >1.5. */
export function jcvBand(index: number) {
  const x = fin(index, 0);
  if (x <= 0.9) return 0;
  if (x <= 1.5) return 1;
  return 2;
}
export const durationBin = (months: number) => Math.min(5, Math.floor((clamp(months, 1, 72) - 1) / 12));
export function pmlRisk(priorIS: boolean, index: number | null, months: number) {
  const b = durationBin(months);
  const row: PmlRow = priorIS ? 'priorIS' : index === null ? 'noIndex' : (['low', 'mid', 'high'] as const)[jcvBand(index)];
  return { row, bin: b, per1000: PML_TABLE[row][b], series: PML_TABLE[row] };
}

/* ═════════════ Relapse vs pseudo-relapse */
export interface RelapseInput { hours: number; feverOrInfection: boolean; heatOrExertion: boolean; daysSincePrior: number; objective: boolean; disabling: boolean }
export type RelapseKind = 'transient' | 'pseudo' | 'same-attack' | 'unconfirmed' | 'relapse';
export function classifyRelapse(i: RelapseInput): { kind: RelapseKind; title: string; why: string[]; next: string[] } {
  const why: string[] = [];
  const h = clamp(i.hours, 0, 2000);
  const d = clamp(i.daysSincePrior, 0, 3650);
  if (h < 24) {
    why.push(`Lasted ${Math.round(h)} h: a relapse must last at least 24 h.`);
    if (i.heatOrExertion) why.push('Brief worsening with heat or exercise is Uhthoff phenomenon: conduction block in demyelinated axons.');
    return { kind: 'transient', title: 'Not a relapse: transient worsening', why, next: ['Reassure, cool down, no steroids.', 'Paroxysmal symptoms (seconds to minutes, stereotyped, repeating) are a different phenomenon.'] };
  }
  if (i.feverOrInfection || i.heatOrExertion) {
    why.push(i.feverOrInfection ? 'Fever or infection is present: the definition requires their absence.' : 'Heat or exertion is driving the worsening.');
    return { kind: 'pseudo', title: 'Pseudo-relapse', why, next: ['Look for infection: temperature, urinalysis, chest.', 'Treat the trigger and reassess once afebrile. Steroids are not indicated.'] };
  }
  if (d < 30) {
    why.push(`Onset ${Math.round(d)} days after the previous attack began: separate attacks need ≥30 days between onsets.`);
    return { kind: 'same-attack', title: 'Part of the same attack', why, next: ['Count it with the previous event and treat by the severity of the combined attack.'] };
  }
  if (!i.objective) {
    why.push('No objective finding on examination or MRI.');
    return { kind: 'unconfirmed', title: 'Possible relapse, not confirmed', why, next: ['Examine for a new sign; consider MRI with gadolinium.', 'A relapse needs symptoms and objective findings typical of MS.'] };
  }
  why.push('≥24 h, no fever or infection, ≥30 days after the last onset, with objective findings.');
  return {
    kind: 'relapse', title: 'True relapse', why,
    next: i.disabling
      ? ['Methylprednisolone 1 g IV daily for 3-5 days, or 500 mg orally daily for 5 days (NICE); oral 1 g daily for 3 days was noninferior to IV (COPOUSEP). Start within 14 days.', 'Severe and steroid-refractory: plasma exchange (AAN Level B).', 'Steroids speed recovery but do not change long-term disability.', 'A relapse on treatment is breakthrough disease: review the DMT.']
      : ['Mild, nondisabling relapse (e.g. sensory only): steroids are optional.', 'A relapse on treatment is breakthrough disease: review the DMT.'],
  };
}

/* ═════════════ self-tests */
const L = (pv = 0, ctx = 0, it = 0, sc = 0, on = 0): Record<Region, number> => ({ pv, ctx, it, sc, on });
const base: McInput = { lesions: L(), enhancing: false, newLesion: false, attacks: 1, presentation: 'attack', csf: 'none', cvs: 0, prl: 0, age: 30, vascularRisk: false };
export const TESTS: SelfTest[] = [
  ['DIS 2024 counts optic nerve: PV+ON = 2 locations', disRegions(L(2, 0, 0, 0, 1)).length, 2, 0],
  ['DIS 2017 ignores optic nerve: PV+ON = 1 area', disRegions(L(2, 0, 0, 0, 1), 2017).length, 1, 0],
  ['2024: attack + 4 locations, nothing else = MS (1)', Number(mcdonald2024({ ...base, lesions: L(3, 1, 1, 1) }).ms), 1, 0],
  ['2024: attack + 3 locations, no DIT/CSF/CVS = not MS (0)', Number(mcdonald2024({ ...base, lesions: L(3, 1, 1) }).ms), 0, 0],
  ['2024: 3 locations + kFLC = MS (1)', Number(mcdonald2024({ ...base, lesions: L(3, 1, 1), csf: 'kflc' }).ms), 1, 0],
  ['2017: 3 areas + kFLC only = not MS (0)', Number(mcdonald2017({ ...base, lesions: L(3, 1, 1), csf: 'kflc' }).ms), 0, 0],
  ['2024: 1 location + OCB + 1 PRL = MS (1)', Number(mcdonald2024({ ...base, lesions: L(4), csf: 'ocb', prl: 1 }).ms), 1, 0],
  ['CVS select-6: 6 of 20 WM lesions positive (1)', Number(cvsPositive(6, 20)), 1, 0],
  ['CVS: 4 of 8 WM lesions is not a majority (0)', Number(cvsPositive(4, 8)), 0, 0],
  ['CVS: 5 of 8 WM lesions is a majority (1)', Number(cvsPositive(5, 8)), 1, 0],
  ['Lesion C3 to C6 spans 4 segments', segments(2, 5), 4, 0],
  ['Lesion T4-T5 is 2 segments: not LETM (0)', Number(isLetm(segments(10, 11))), 0, 0],
  ['EDSS 250 m unaided = 5.0', edssAmbulation(250, 'none').step, 5, 0],
  ['EDSS unilateral cane 120 m = 6.0', edssAmbulation(120, 'unilateral').step, 6, 0],
  ['EDSS bilateral support 25 m = 6.5', edssAmbulation(25, 'bilateral').step, 6.5, 0],
  ['JCV index 1.2 -> band 1 (0.9-1.5)', jcvBand(1.2), 1, 0],
  ['PML risk index >1.5, 40 months = 7 per 1000', pmlRisk(false, 2.1, 40).per1000, 7, 0],
  ['PML risk index ≤0.9, 72 months = 0.6 per 1000', pmlRisk(false, 0.5, 72).per1000, 0.6, 0],
  ['MOG fixed CBA 1:40 = low positive (1)', Number(mogFixedCategory(40) === 'low'), 1, 0],
  ['MOG low positive + AQP4 neg + 0 supporting = not met (0)', Number(mogad({ core: true, serum: 'low', csfPos: false, aqp4Neg: true, supporting: 0, msExcluded: true }).met), 0, 0],
  ['IPND seronegative ON + LETM with MRI met = NMOSD (1)', Number(ipnd({ aqp4: 'neg', cores: ['on', 'myelitis'], mriMet: ['on', 'myelitis'], excluded: true }).met), 1, 0],
  ['Relapse lasting 12 h = transient (1)', Number(classifyRelapse({ hours: 12, feverOrInfection: false, heatOrExertion: true, daysSincePrior: 200, objective: true, disabling: true }).kind === 'transient'), 1, 0],
];
