import type { SelfTest } from './types';

/* Domain nm: Guillain-Barré syndrome, the neuromuscular junction, nerve, muscle and motor neuron.
   Every rule here is checked in /mnt/project-files/neuro-work/verified-nm.md. Pure functions, no React. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const logistic = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));

/* ───────────── MRC sum score: 6 muscle groups x 2 sides, each 0-5, max 60 (Leonhard 2019) */
export const MRC_GROUPS = ['Shoulder abduction', 'Elbow flexion', 'Wrist extension', 'Hip flexion', 'Knee extension', 'Ankle dorsiflexion'] as const;
export function mrcSum(grades: number[]) {
  return grades.slice(0, 12).reduce((s, g) => s + clamp(Math.round(fin(g)), 0, 5), 0);
}

/* ───────────── EGRIS (Walgaard 2010; points from Doets 2022 Table 1) */
export function egris(daysOnsetToAdmission: number, facialOrBulbar: boolean, mrc: number) {
  const d = clamp(daysOnsetToAdmission, 0, 60);
  const m = clamp(mrc, 0, 60);
  const daysPts = d > 7 ? 0 : d >= 4 ? 1 : 2;
  const fbPts = facialOrBulbar ? 1 : 0;
  const mrcPts = m >= 51 ? 0 : m >= 41 ? 1 : m >= 31 ? 2 : m >= 21 ? 3 : 4;
  const total = daysPts + fbPts + mrcPts;
  return { daysPts, fbPts, mrcPts, total, band: egrisBand(total), prob: egrisProb(total) };
}
/** Published band risks (Leonhard 2019 Box 3): 0-2 low 4%, 3-4 intermediate 24%, >=5 high 65%. */
export function egrisBand(score: number): { label: 'low' | 'intermediate' | 'high'; risk: number } {
  const s = clamp(score, 0, 7);
  return s <= 2 ? { label: 'low', risk: 4 } : s <= 4 ? { label: 'intermediate', risk: 24 } : { label: 'high', risk: 65 };
}
/** Approximate per-score probability (%) of ventilation within 1 week: logistic curve through the published end points (score 0 = 1%, score 7 = 91%). */
const EG_A = logit(0.01);
const EG_B = (logit(0.91) - EG_A) / 7;
export function egrisProb(score: number) {
  return 100 * logistic(EG_A + EG_B * clamp(score, 0, 7));
}

/* ───────────── mEGOS (Walgaard 2011; points via Neurocrit Care 2023 and Xue 2023 reproductions) */
export type MegosWhen = 'admission' | 'day7';
export function megos(age: number, diarrhea: boolean, mrc: number, when: MegosWhen) {
  const a = clamp(age, 0, 110);
  const m = clamp(mrc, 0, 60);
  const agePts = a <= 40 ? 0 : a <= 60 ? 1 : 2;
  const diaPts = diarrhea ? 1 : 0;
  const band = m >= 51 ? 0 : m >= 41 ? 1 : m >= 31 ? 2 : 3;
  const mrcPts = band * (when === 'admission' ? 2 : 3);
  const total = agePts + diaPts + mrcPts;
  return { agePts, diaPts, mrcPts, total, max: when === 'admission' ? 9 : 12 };
}
/**
 * Illustrative probability (%) of being unable to walk unaided. NOT the published curve: a logistic shape anchored on
 * IGOS (admission score 4 -> 54% at 4 weeks) and the derivation-cohort rates at 4 weeks/3 months/6 months (55/30/19%).
 */
export type Horizon = 'w4' | 'm3' | 'm6';
const MEGOS_SHIFT: Record<Horizon, number> = { w4: 0, m3: -1.2, m6: -1.9 };
export function megosProb(score: number, when: MegosWhen, h: Horizon) {
  const max = when === 'admission' ? 9 : 12;
  const s = clamp(score, 0, max);
  const centre = when === 'admission' ? 4 : 5.3; // score with ~54% at 4 weeks
  const slope = when === 'admission' ? 0.55 : 0.6;
  return 100 * logistic(logit(0.54) + slope * (s - centre) + MEGOS_SHIFT[h]);
}

/* ───────────── Respiratory trend in GBS: 20/30/40 (Lawn 2001) and EAN/PNS 2023 percentages */
export interface RespDay { day: number; fvc: number; mip: number; mep: number }
export interface RespFlag { day: number; text: string; severe: boolean }
export function respTrend(rows: RespDay[]) {
  const r = rows.filter((x) => Number.isFinite(x.fvc) && Number.isFinite(x.mip) && Number.isFinite(x.mep)).sort((a, b) => a.day - b.day);
  const flags: RespFlag[] = [];
  if (!r.length) return { flags, fvcDropPct: 0, worstDayDropPct: 0, intubate: false, crossings: 0 };
  const base = Math.max(1, r[0].fvc);
  let worstDayDropPct = 0;
  for (let i = 0; i < r.length; i++) {
    const x = r[i];
    if (x.fvc <= 20) flags.push({ day: x.day, text: `FVC ${x.fvc} mL/kg is at or below 20 mL/kg`, severe: true });
    if (x.mip < 30) flags.push({ day: x.day, text: `MIP ${x.mip} cm H2O is weaker than 30 cm H2O`, severe: true });
    if (x.mep < 40) flags.push({ day: x.day, text: `MEP ${x.mep} cm H2O is below 40 cm H2O`, severe: true });
    if (i > 0) {
      const prev = r[i - 1];
      const dt = Math.max(0.25, x.day - prev.day);
      const drop = prev.fvc > 0 ? ((prev.fvc - x.fvc) / prev.fvc) * 100 : 0;
      const per24 = drop / dt;
      worstDayDropPct = Math.max(worstDayDropPct, per24);
      if (per24 > 30) flags.push({ day: x.day, text: `FVC fell ${per24.toFixed(0)}% in 24 h (more than 30%)`, severe: true });
    }
  }
  const fvcDropPct = ((base - r[r.length - 1].fvc) / base) * 100;
  if (fvcDropPct > 30) flags.push({ day: r[r.length - 1].day, text: `FVC is ${fvcDropPct.toFixed(0)}% below the first value (more than 30%)`, severe: false });
  const last = r[r.length - 1];
  const crossings = [last.fvc <= 20, last.mip < 30, last.mep < 40].filter(Boolean).length;
  const intubate = last.fvc <= 20 || crossings >= 2 || worstDayDropPct >= 50;
  return { flags, fvcDropPct: fin(fvcDropPct), worstDayDropPct: fin(worstDayDropPct), intubate, crossings };
}

/* ───────────── Brighton GBS levels (Sejvar 2011; Brighton companion guide 2023) */
export type Ncs = 'typical' | 'notDone' | 'atypical';
export type Csf = 'wbcLowProteinHigh' | 'wbcLowProteinNormal' | 'notDone' | 'wbc50plus';
export interface BrightonIn { bilateralFlaccid: boolean; reflexesLow: boolean; nadir12hTo28d: boolean; altFound: boolean; ncs: Ncs; csf: Csf }
export function brighton(x: BrightonIn): { level: 1 | 2 | 3 | 4 | 5; why: string } {
  if (x.altFound) return { level: 5, why: 'An alternative diagnosis was found: not a case.' };
  if (!x.bilateralFlaccid || !x.reflexesLow || !x.nadir12hTo28d) {
    const miss = [!x.bilateralFlaccid && 'bilateral flaccid limb weakness', !x.reflexesLow && 'reduced or absent reflexes in weak limbs', !x.nadir12hTo28d && 'onset-to-nadir 12 h to 28 days'].filter(Boolean).join(', ');
    return { level: 5, why: `A core clinical criterion is missing (${miss}): not a case.` };
  }
  if (x.ncs === 'typical' && x.csf === 'wbcLowProteinHigh') return { level: 1, why: 'Core clinical features + NCS typical of GBS + CSF WBC <50/µL with raised protein.' };
  if (x.ncs === 'typical') return { level: 2, why: 'Core clinical features + NCS typical of GBS, without full CSF support (protein normal, not done, or WBC ≥50/µL).' };
  if (x.ncs === 'notDone' && (x.csf === 'wbcLowProteinHigh' || x.csf === 'wbcLowProteinNormal')) return { level: 2, why: 'Core clinical features + CSF WBC <50/µL (protein normal or raised); NCS not done.' };
  if (x.ncs === 'notDone') return { level: 3, why: 'Core clinical features only: no NCS and no usable CSF.' };
  return { level: 4, why: 'NCS done but not typical of GBS: the case cannot reach levels 1-3 (reported GBS with insufficient support). Repeat NCS in 2-3 weeks.' };
}

/* ───────────── Repetitive nerve stimulation */
export type RnsPattern = 'normal' | 'mg' | 'lems' | 'botulism';
export type RnsPhase = 'rest' | 'post' | 'exhaust';
/** Fraction of the maximal decrement reached at each of 10 stimuli at 3 Hz: maximal at the 4th-5th, slight recovery after (U shape). */
const DEC_SHAPE = [0, 0.45, 0.78, 0.96, 1, 0.97, 0.93, 0.9, 0.89, 0.89];
export function rnsTrain(pattern: RnsPattern, severity: number, phase: RnsPhase) {
  const s = clamp(severity, 0, 1);
  let base = 8; // mV, baseline CMAP
  let dec = 0.02; // maximal fractional decrement
  if (pattern === 'mg') { base = 8; dec = 0.06 + 0.44 * s; }
  if (pattern === 'lems') { base = Math.max(0.4, 4 - 3.4 * s); dec = 0.08 + 0.32 * s; }
  if (pattern === 'botulism') { base = Math.max(0.6, 5 - 4 * s); dec = 0.04 + 0.16 * s; }
  if (phase === 'post') {
    if (pattern === 'mg') dec *= 0.35; // post-activation repair
    if (pattern === 'lems') { base = base * (1 + (0.7 + 2.2 * s)); dec *= 0.6; }
    if (pattern === 'botulism') { base = base * (1 + (0.2 + 0.6 * s)); }
  }
  if (phase === 'exhaust' && (pattern === 'mg' || pattern === 'lems')) dec = Math.min(0.75, dec * 1.35);
  return DEC_SHAPE.map((f) => base * (1 - dec * f));
}
/** CMAP amplitudes (mV) across a brief 20-50 Hz train (10 sampled responses): LEMS and botulism facilitate, MG may decrement mildly. */
export function rnsHighRate(pattern: RnsPattern, severity: number) {
  const s = clamp(severity, 0, 1);
  const rest = rnsTrain(pattern, s, 'rest')[0];
  const gain = pattern === 'lems' ? 0.7 + 2.2 * s : pattern === 'botulism' ? 0.2 + 0.6 * s : pattern === 'mg' ? -0.08 - 0.15 * s : 0;
  return Array.from({ length: 10 }, (_, i) => rest * (1 + gain * (1 - Math.exp(-i / 3)) / (1 - Math.exp(-3))));
}

/* ───────────── NMJ model: end-plate potential (EPP) as a multiple of the firing threshold */
export type NmjCond = 'normal' | 'achr' | 'musk' | 'vgcc' | 'botulinum' | 'organophosphate';
export const NMJ_LABEL: Record<NmjCond, string> = {
  normal: 'Normal', achr: 'AChR antibodies (MG)', musk: 'MuSK antibodies (MG)', vgcc: 'VGCC antibodies (LEMS)', botulinum: 'Botulinum toxin', organophosphate: 'Organophosphate (AChE blocked)',
};
/** Quanta released (relative to normal) at stimulus i of a 3 Hz train: stores run down to ~75% by the 4th-5th stimulus. */
const RUNDOWN = [1, 0.9, 0.82, 0.77, 0.75, 0.75, 0.76, 0.77, 0.77, 0.77];
export function nmjEpp(cond: NmjCond, pyridostigmine: boolean, i: number) {
  const k = clamp(Math.round(i), 0, 9);
  let quanta = 1; let receptors = 1; let ache = 1;
  if (cond === 'achr') receptors = 0.42;
  if (cond === 'musk') receptors = 0.48;
  if (cond === 'vgcc') quanta = 0.38;
  if (cond === 'botulinum') quanta = 0.22;
  if (cond === 'organophosphate') ache = 2.2;
  if (pyridostigmine && cond !== 'organophosphate') ache = 1.35;
  const safety = 3.5; // normal EPP is ~3-4 x threshold
  let epp = safety * quanta * RUNDOWN[k] * receptors * ache;
  if (cond === 'organophosphate' && k > 1) epp = epp * Math.max(0.25, 1 - 0.22 * k); // depolarizing block with repeated release
  return epp;
}
/** Share of muscle fibres reaching threshold: each fibre's EPP varies around the mean (fixed quantiles, so deterministic). */
const FIBRE_SPREAD = Array.from({ length: 40 }, (_, j) => 0.55 + (0.9 * (j + 0.5)) / 40);
export function fibresFiring(epp: number) {
  return FIBRE_SPREAD.filter((f) => epp * f >= 1).length / FIBRE_SPREAD.length;
}

/** % decrement = (1st - 4th) / 1st x 100 */
export function decrementPct(amps: number[]) {
  if (amps.length < 4 || !(amps[0] > 0)) return 0;
  return ((amps[0] - amps[3]) / amps[0]) * 100;
}
/** % increment = (post - pre) / pre x 100 */
export function incrementPct(pre: number, post: number) {
  return pre > 0 ? ((post - pre) / pre) * 100 : 0;
}
/** One CMAP waveform (negative phase drawn up), time in ms from the stimulus; amplitude in mV. */
export function cmapWave(amp: number, latency: number, duration: number, t: number) {
  const d = Math.max(0.5, duration);
  const x = (t - latency) / d;
  if (x <= 0) return 0;
  const up = Math.exp(-((x - 0.3) ** 2) / 0.02);
  const down = 0.45 * Math.exp(-((x - 0.62) ** 2) / 0.035);
  return amp * (up - down);
}

/* ───────────── Nerve conduction */
/** Conduction velocity (m/s) = distance (mm) / latency difference (ms). */
export function conductionVelocity(distanceMm: number, proxLatMs: number, distLatMs: number) {
  const dt = proxLatMs - distLatMs;
  return dt > 0 ? distanceMm / dt : 0;
}
export type NcsPreset = 'normal' | 'axonal' | 'demyelinating' | 'block';
export interface NcsParams { distAmp: number; distLat: number; cv: number; blockPct: number; dispersionPct: number; distanceMm: number }
export const NCS_PRESETS: Record<NcsPreset, NcsParams> = {
  normal: { distAmp: 8, distLat: 3.5, cv: 56, blockPct: 5, dispersionPct: 8, distanceMm: 250 },
  axonal: { distAmp: 1.8, distLat: 3.8, cv: 48, blockPct: 5, dispersionPct: 8, distanceMm: 250 },
  demyelinating: { distAmp: 5.5, distLat: 7.2, cv: 30, blockPct: 20, dispersionPct: 45, distanceMm: 250 },
  block: { distAmp: 7, distLat: 3.9, cv: 47, blockPct: 65, dispersionPct: 15, distanceMm: 250 },
};
/** Example median motor reference limits (they vary by laboratory and age). */
export const MEDIAN_REF = { distLatUln: 4.4, cvLln: 49, ampLln: 4 };
export function ncsDerived(p: NcsParams) {
  const cv = clamp(p.cv, 5, 80);
  const dist = clamp(p.distanceMm, 50, 500);
  const proxLat = p.distLat + dist / cv;
  const block = clamp(p.blockPct, 0, 95);
  const proxAmp = p.distAmp * (1 - block / 100);
  const distDur = 5.5;
  const proxDur = distDur * (1 + clamp(p.dispersionPct, 0, 200) / 100);
  const ampDropPct = block;
  const findings: { text: string; kind: 'axon' | 'myelin' | 'ok' }[] = [];
  if (p.distAmp < MEDIAN_REF.ampLln) findings.push({ text: `Distal CMAP ${p.distAmp.toFixed(1)} mV is below ${MEDIAN_REF.ampLln} mV: fewer conducting axons (axon loss, or block distal to the stimulus).`, kind: 'axon' });
  if (p.distLat >= MEDIAN_REF.distLatUln * 1.5) findings.push({ text: `Distal latency ${p.distLat.toFixed(1)} ms is ≥50% above the upper limit (${MEDIAN_REF.distLatUln} ms): demyelinating range.`, kind: 'myelin' });
  else if (p.distLat > MEDIAN_REF.distLatUln) findings.push({ text: `Distal latency ${p.distLat.toFixed(1)} ms is prolonged but <50% above the upper limit: not specific.`, kind: 'ok' });
  if (cv <= MEDIAN_REF.cvLln * 0.7) findings.push({ text: `CV ${cv.toFixed(0)} m/s is ≥30% below the lower limit (${MEDIAN_REF.cvLln} m/s): demyelinating range.`, kind: 'myelin' });
  else if (cv < MEDIAN_REF.cvLln) findings.push({ text: `CV ${cv.toFixed(0)} m/s is mildly slow: fits loss of the fastest axons.`, kind: 'ok' });
  if (ampDropPct >= 30) findings.push({ text: `Proximal CMAP is ${ampDropPct.toFixed(0)}% smaller than distal: motor conduction block (≥30%, EAN/PNS 2021).`, kind: 'myelin' });
  if (p.dispersionPct > 30) findings.push({ text: `Proximal CMAP duration is ${p.dispersionPct.toFixed(0)}% longer: abnormal temporal dispersion (>30%).`, kind: 'myelin' });
  const myelin = findings.filter((f) => f.kind === 'myelin').length;
  const axon = findings.some((f) => f.kind === 'axon');
  const verdict: 'normal' | 'axonal' | 'demyelinating' | 'mixed' = myelin >= 1 ? (axon ? 'mixed' : 'demyelinating') : axon ? 'axonal' : 'normal';
  return { proxLat, proxAmp, distDur, proxDur, ampDropPct, findings, verdict, cv: conductionVelocity(dist, proxLat, p.distLat) };
}

/* ───────────── PNS localizer */
export interface PnsIn {
  pattern: 'distalSym' | 'proximalSym' | 'single' | 'multifocal' | 'bulbarLimb' | 'ocularBulbar';
  sensory: boolean; reflexes: 'low' | 'normal' | 'brisk'; fasciculations: boolean; ck: 'normal' | 'high'; fatigable: boolean; radicularPain: boolean;
}
export type PnsSite = 'anteriorHorn' | 'root' | 'plexus' | 'nerve' | 'polyneuropathy' | 'mononeuritis' | 'nmj' | 'muscle';
export function localizePns(x: PnsIn): { site: PnsSite; why: string[] } {
  const why: string[] = [];
  if (x.fatigable && !x.sensory && x.reflexes !== 'brisk' && (x.pattern === 'ocularBulbar' || x.pattern === 'proximalSym')) {
    why.push('Fatigable weakness without sensory loss points to the neuromuscular junction.');
    if (x.pattern === 'ocularBulbar') why.push('Ptosis, diplopia and bulbar weakness with normal reflexes: myasthenia gravis pattern.');
    if (x.reflexes === 'low') why.push('Proximal leg weakness with low reflexes and autonomic symptoms suggests LEMS (reflexes may return after brief exercise).');
    return { site: 'nmj', why };
  }
  if (x.reflexes === 'brisk' || (x.fasciculations && !x.sensory && (x.pattern === 'bulbarLimb' || x.pattern === 'multifocal'))) {
    why.push('Pure motor weakness with fasciculations' + (x.reflexes === 'brisk' ? ' and brisk reflexes in wasted muscles (UMN + LMN)' : '') + ' points to the anterior horn (motor neuron).');
    why.push('Sensation is spared; check the Gold Coast criteria and exclude mimics (multifocal motor neuropathy, cervical myelopathy).');
    return { site: 'anteriorHorn', why };
  }
  if (x.ck === 'high' && !x.sensory && x.pattern === 'proximalSym') {
    why.push('Symmetric proximal weakness, no sensory loss, raised CK: myopathy.');
    why.push('Reflexes are preserved until weakness is severe.');
    return { site: 'muscle', why };
  }
  if (x.pattern === 'proximalSym' && !x.sensory) {
    if (x.reflexes === 'low') {
      why.push('Proximal and distal weakness with lost reflexes and normal CK: think polyradiculoneuropathy (GBS, CIDP) at the root level; check NCS (F waves, conduction block).');
      return { site: 'root', why };
    }
    why.push('Proximal symmetric weakness with normal CK and normal reflexes: some myopathies (steroid, inclusion body myositis) have normal or mildly raised CK. Add EMG.');
    return { site: 'muscle', why };
  }
  if (x.pattern === 'distalSym') {
    why.push('Length-dependent, symmetric distal sensory and/or motor loss with reduced ankle reflexes: polyneuropathy.');
    why.push('AAN 2009 screen: glucose (and glucose tolerance), B12 with methylmalonic acid, serum immunofixation.');
    return { site: 'polyneuropathy', why };
  }
  if (x.pattern === 'multifocal') {
    why.push('Stepwise, asymmetric deficits in several named nerves: mononeuritis multiplex (think vasculitis, diabetes, HNPP).');
    return { site: 'mononeuritis', why };
  }
  if (x.pattern === 'single') {
    if (x.radicularPain) { why.push('Dermatomal sensory loss with radiating pain and a matching reflex change: radiculopathy.'); return { site: 'root', why }; }
    why.push('Weakness and sensory loss confined to one nerve territory: mononeuropathy. Muscles of the same root supplied by another nerve are spared.');
    return { site: 'nerve', why };
  }
  if (x.pattern === 'bulbarLimb' && x.sensory) {
    why.push('Bulbar and limb weakness with sensory loss is not a single PNS site: think GBS (with facial/bulbar involvement) or a brainstem/cord lesion.');
    return { site: 'root', why };
  }
  why.push('Weakness and sensory loss spanning several nerves and roots of one limb: plexopathy.');
  return { site: 'plexus', why };
}

/* ───────────── Gold Coast ALS criteria (Shefner 2020) */
export type Region = 'bulbar' | 'cervical' | 'thoracic' | 'lumbosacral';
export const REGIONS: Region[] = ['bulbar', 'cervical', 'thoracic', 'lumbosacral'];
export function goldCoast(progressive: boolean, umn: Record<Region, boolean>, lmn: Record<Region, boolean>, mimicsExcluded: boolean) {
  const both = REGIONS.filter((r) => umn[r] && lmn[r]);
  const lmnN = REGIONS.filter((r) => lmn[r]).length;
  const anatomic = both.length >= 1 || lmnN >= 2;
  const met = progressive && anatomic && mimicsExcluded;
  const reasons: { ok: boolean; text: string }[] = [
    { ok: progressive, text: progressive ? 'Progressive motor impairment after previously normal function.' : 'Needs progressive motor impairment documented by history or repeated examination.' },
    { ok: anatomic, text: both.length >= 1 ? `UMN and LMN signs together in ${both.join(', ')}.` : lmnN >= 2 ? `LMN signs in ${lmnN} regions.` : 'Needs UMN + LMN signs in one region, or LMN signs in at least two regions.' },
    { ok: mimicsExcluded, text: mimicsExcluded ? 'Investigations exclude other diseases.' : 'Investigations must exclude mimics (MRI of the spine/brain, NCS for conduction block, labs).' },
  ];
  return { met, both: both.length, lmnN, reasons };
}

/* ───────────── self-tests, worked by hand */
const e1 = egris(2, true, 38); // 2 + 1 + 2 = 5
const e2 = egris(10, false, 56); // 0
const m1 = megos(65, true, 35, 'admission'); // 2 + 1 + 4 = 7
const m2 = megos(30, false, 45, 'day7'); // 0 + 0 + 3 = 3
const b1 = brighton({ bilateralFlaccid: true, reflexesLow: true, nadir12hTo28d: true, altFound: false, ncs: 'typical', csf: 'wbcLowProteinHigh' });
const b3 = brighton({ bilateralFlaccid: true, reflexesLow: true, nadir12hTo28d: true, altFound: false, ncs: 'notDone', csf: 'notDone' });
const gc = goldCoast(true, { bulbar: false, cervical: false, thoracic: false, lumbosacral: false }, { bulbar: false, cervical: true, thoracic: false, lumbosacral: true }, true);
const rt = respTrend([{ day: 0, fvc: 40, mip: 50, mep: 70 }, { day: 1, fvc: 26, mip: 34, mep: 45 }]);

export const TESTS: SelfTest[] = [
  ['nm: EGRIS day 2 + facial + MRC 38 = 5', e1.total, 5, 0],
  ['nm: EGRIS day 10, no facial, MRC 56 = 0', e2.total, 0, 0],
  ['nm: EGRIS score 0 -> 1% ventilation', egrisProb(0), 1, 0.01],
  ['nm: EGRIS score 7 -> 91% ventilation', egrisProb(7), 91, 0.01],
  ['nm: mEGOS admission 65 y + diarrhoea + MRC 35 = 7', m1.total, 7, 0],
  ['nm: mEGOS day 7, 30 y, MRC 45 = 3', m2.total, 3, 0],
  ['nm: MRC sum all grade 5 = 60', mrcSum(Array(12).fill(5)), 60, 0],
  ['nm: CV 250 mm / (8 - 3.5 ms) = 55.6 m/s', conductionVelocity(250, 8, 3.5), 55.6, 0.05],
  ['nm: decrement (10 - 7.5)/10 = 25%', decrementPct([10, 9, 8, 7.5, 7.4]), 25, 0.001],
  ['nm: increment 1.5 -> 4.2 mV = 180%', incrementPct(1.5, 4.2), 180, 0.001],
  ['nm: Brighton full support = level 1', b1.level, 1, 0],
  ['nm: Brighton no NCS no CSF = level 3', b3.level, 3, 0],
  ['nm: Gold Coast LMN in 2 regions = met', gc.met ? 1 : 0, 1, 0],
  ['nm: FVC 40 -> 26 mL/kg in 1 day = 35% drop', rt.worstDayDropPct, 35, 0.01],
];
