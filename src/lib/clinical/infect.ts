import type { SelfTest } from './types';

/* Domain infect: CSF interpretation, meningitis scores and dosing, encephalitis criteria engines.
   Every number here is checked in /mnt/project-files/neuro-work/verified-infect.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ───────────── CSF arithmetic */
/** CSF:serum glucose ratio; 0 when serum glucose is missing or zero. */
export function glucoseRatio(csf: number, serum: number) {
  const s = fin(serum);
  if (s <= 0) return 0;
  return r2(clamp(csf, 0, 2000) / s);
}

/** Traumatic-tap correction used in the BMS validation: subtract 1 WBC per 500 RBC. */
export const RBC_PER_WBC = 500;
export function correctedWbc(wbc: number, rbc: number) {
  return Math.max(0, Math.round(clamp(wbc, 0, 1e6) - clamp(rbc, 0, 1e7) / RBC_PER_WBC));
}

/* ───────────── Age-specific normal limits */
export type CsfAge = 'neo' | 'young' | 'older';
export const CSF_AGES: { v: CsfAge; l: string }[] = [
  { v: 'neo', l: '0-28 days' },
  { v: 'young', l: '29-56 days' },
  { v: 'older', l: 'Older child / adult' },
];
/** Upper limit of normal WBC/µL (95th percentile in infants), protein mg/dL, and the abnormal glucose-ratio cut. */
export const CSF_NORMS: Record<CsfAge, { wbc: number; protein: number; ratioAbn: number }> = {
  neo: { wbc: 19, protein: 115, ratioAbn: 0.6 },
  young: { wbc: 9, protein: 89, ratioAbn: 0.4 },
  older: { wbc: 5, protein: 40, ratioAbn: 0.4 },
};

/* ───────────── CSF profile grid (typical ranges in immunocompetent patients) */
export type Pattern = 'bacterial' | 'viral' | 'tb' | 'fungal';
export const PATTERNS: { id: Pattern; label: string; hue: number }[] = [
  { id: 'bacterial', label: 'Bacterial', hue: 0 },
  { id: 'viral', label: 'Viral', hue: 205 },
  { id: 'tb', label: 'Tuberculous', hue: 35 },
  { id: 'fungal', label: 'Fungal', hue: 280 },
];
export type Param = 'op' | 'wbc' | 'pmn' | 'protein' | 'ratio';
/** Typical ranges used to place values on the grid: [low, high] per pattern. */
export const PROFILE: Record<Pattern, Record<Param, [number, number]> & { text: Record<Param, string> }> = {
  bacterial: { op: [20, 50], wbc: [100, 50000], pmn: [80, 95], protein: [100, 500], ratio: [0, 0.4], text: { op: '20-50 cm H2O', wbc: '100-50,000 (often 1,000-5,000)', pmn: 'Neutrophils 80-95%', protein: 'High', ratio: '≤0.4' } },
  viral: { op: [10, 25], wbc: [5, 1000], pmn: [0, 50], protein: [40, 100], ratio: [0.5, 0.9], text: { op: 'Normal or mildly high', wbc: '5-1,000', pmn: 'Lymphocytes (neutrophils early)', protein: 'Mildly high', ratio: 'Normal' } },
  tb: { op: [20, 50], wbc: [10, 500], pmn: [0, 50], protein: [100, 500], ratio: [0, 0.5], text: { op: 'High', wbc: '10-500', pmn: 'Lymphocytes >50%', protein: '>100 mg/dL (>1 g/L)', ratio: '<0.5' } },
  fungal: { op: [25, 60], wbc: [0, 1000], pmn: [0, 50], protein: [40, 300], ratio: [0.2, 0.7], text: { op: 'High (cryptococcal often ≥25)', wbc: '0-1,000', pmn: 'Lymphocytes', protein: 'High', ratio: 'Normal or low' } },
};

export type Gram = 'none' | 'gpc' | 'gnd' | 'gpr' | 'gncb' | 'gnr' | 'yeast';
export const GRAMS: { v: Gram; l: string; hint: string }[] = [
  { v: 'none', l: 'No organisms', hint: '' },
  { v: 'gpc', l: 'Gram + diplococci', hint: 'S. pneumoniae' },
  { v: 'gnd', l: 'Gram − diplococci', hint: 'N. meningitidis' },
  { v: 'gncb', l: 'Gram − coccobacilli', hint: 'H. influenzae' },
  { v: 'gpr', l: 'Gram + rods', hint: 'Listeria' },
  { v: 'gnr', l: 'Gram − rods', hint: 'E. coli, enterics' },
  { v: 'yeast', l: 'Budding yeast', hint: 'Cryptococcus' },
];
export const isBacterialGram = (g: Gram) => g !== 'none' && g !== 'yeast';

export interface CsfInput { op: number; wbc: number; pmnPct: number; rbc: number; protein: number; csfGlu: number; serumGlu: number; gram: Gram; age: CsfAge }
export interface PatternScore { pts: number; max: number; pct: number; why: string[] }
export interface CsfResult {
  wbcC: number; ratio: number; pmnAbs: number; normal: boolean;
  scores: Record<Pattern, PatternScore>;
  best: Pattern | null; flags: string[];
}

export function interpretCsf(x: CsfInput): CsfResult {
  const n = CSF_NORMS[x.age] ?? CSF_NORMS.older;
  const op = clamp(x.op, 0, 80);
  const pmnPct = clamp(x.pmnPct, 0, 100);
  const protein = clamp(x.protein, 0, 2000);
  const wbcC = correctedWbc(x.wbc, x.rbc);
  const ratio = glucoseRatio(x.csfGlu, x.serumGlu);
  const csfGlu = clamp(x.csfGlu, 0, 2000);
  const pmnAbs = Math.round((wbcC * pmnPct) / 100);
  const pleo = wbcC > n.wbc;
  const neut = pmnPct > 50;
  const lowRatio = ratio > 0 && ratio <= n.ratioAbn;
  const bact = isBacterialGram(x.gram);
  const normal = !pleo && protein <= n.protein && !lowRatio && x.gram === 'none';
  const mk = (pts: number, max: number, why: string[]): PatternScore => ({ pts, max, pct: Math.round((100 * Math.max(0, pts)) / max), why });

  /* bacterial */
  let p = 0; let w: string[] = [];
  if (bact) { p += 4; w.push('Organisms on Gram stain (specificity ≥97%)'); }
  if (neut && pleo) { p += 2; w.push(`Neutrophil predominance (${pmnPct}%)`); }
  if (wbcC >= 1000) { p += 1; w.push('WBC ≥1,000/µL'); }
  if (wbcC > 2000) { p += 1; w.push('WBC >2,000/µL (Spanos: ≥99% bacterial)'); }
  if (lowRatio) { p += 2; w.push(`Glucose ratio ${ratio} ≤ ${n.ratioAbn}`); }
  if (ratio > 0 && ratio < 0.23) { p += 1; w.push('Ratio <0.23 (Spanos: ≥99% bacterial)'); }
  if (protein > 220) { p += 1; w.push('Protein >220 mg/dL (Spanos)'); }
  const sb = mk(p, 12, w);

  /* viral */
  p = 0; w = [];
  if (!neut && pleo) { p += 2; w.push('Lymphocyte predominance'); }
  if (pleo && wbcC <= 1000) { p += 1; w.push('WBC within 5-1,000/µL'); }
  if (ratio >= 0.5 && !lowRatio) { p += 2; w.push(`Normal glucose ratio (${ratio})`); }
  if (protein <= 100) { p += 1; w.push('Protein ≤100 mg/dL'); }
  if (op > 0 && op <= 25) { p += 1; w.push('Opening pressure ≤25 cm H2O'); }
  if (bact || x.gram === 'yeast') p -= 4;
  const sv = mk(p, 7, w);

  /* tuberculous */
  p = 0; w = [];
  if (!neut && pleo) { p += 2; w.push('Lymphocytes >50%'); }
  if (wbcC >= 10 && wbcC <= 500) { p += 1; w.push('WBC 10-500/µL (TBM criterion)'); }
  if (protein > 100) { p += 2; w.push('Protein >100 mg/dL (TBM criterion)'); }
  if ((ratio > 0 && ratio < 0.5) || (csfGlu > 0 && csfGlu < 40)) { p += 2; w.push('Ratio <0.5 or CSF glucose <40 mg/dL (TBM criterion)'); }
  if (op > 25) { p += 1; w.push('Opening pressure >25 cm H2O'); }
  if (bact || x.gram === 'yeast') p -= 4;
  const st = mk(p, 8, w);

  /* fungal */
  p = 0; w = [];
  if (x.gram === 'yeast') { p += 4; w.push('Budding yeast: send cryptococcal antigen'); }
  if (op >= 25) { p += 2; w.push('Opening pressure ≥25 cm H2O'); }
  if (!neut && pleo) { p += 1; w.push('Lymphocytic'); }
  if (pleo && wbcC <= 1000) { p += 1; w.push('WBC ≤1,000/µL (can be near normal in advanced HIV)'); }
  if (protein > n.protein) { p += 1; w.push('Protein raised'); }
  if (bact) p -= 4;
  const sf = mk(p, 9, w);

  const scores: Record<Pattern, PatternScore> = { bacterial: sb, viral: sv, tb: st, fungal: sf };
  let best: Pattern | null = null;
  if (!normal) {
    let top = -1;
    for (const pt of PATTERNS) if (scores[pt.id].pct > top) { top = scores[pt.id].pct; best = pt.id; }
  }
  const flags: string[] = [];
  const rbc = clamp(x.rbc, 0, 1e7);
  if (rbc > 0) flags.push(`Traumatic-tap correction: ${clamp(x.wbc, 0, 1e6)} − ${rbc}/500 = ${wbcC} WBC/µL.`);
  if (fin(x.serumGlu) <= 0) flags.push('No serum glucose: draw it at the time of LP to compute the ratio.');
  if (neut && pleo && wbcC < 1000 && !lowRatio && x.gram === 'none') flags.push('Neutrophils can predominate in the first 24-48 h of viral meningitis; use the BMS in children or repeat the LP.');
  if (x.age !== 'older' && !pleo && wbcC > 5) flags.push(`Up to ${n.wbc} WBC/µL is within the 95th percentile at this age.`);
  if (op >= 25) flags.push('Opening pressure ≥25 cm H2O: if cryptococcal, drain CSF by daily therapeutic LP.');
  return { wbcC, ratio, pmnAbs, normal, scores, best, flags };
}

/* ───────────── Bacterial Meningitis Score (Nigrovic 2002/2007) */
export interface BmsInput { gram: boolean; csfAnc: boolean; protein: boolean; bloodAnc: boolean; seizure: boolean }
export const BMS_ITEMS: { key: keyof BmsInput; label: string; pts: number }[] = [
  { key: 'gram', label: 'Positive CSF Gram stain', pts: 2 },
  { key: 'csfAnc', label: 'CSF ANC ≥1,000 cells/µL', pts: 1 },
  { key: 'protein', label: 'CSF protein ≥80 mg/dL', pts: 1 },
  { key: 'bloodAnc', label: 'Peripheral ANC ≥10,000 cells/µL', pts: 1 },
  { key: 'seizure', label: 'Seizure before or at presentation', pts: 1 },
];
export function bms(x: BmsInput) {
  const score = BMS_ITEMS.reduce((s, it) => s + (x[it.key] ? it.pts : 0), 0);
  return { score, veryLow: score === 0, high: score >= 2 };
}

/* ───────────── Weight-based dosing helpers */
export interface Dose { mgkg: number; perDose: number; interval: string; daily: number; capped: boolean }
/** mg/kg per dose × weight, capped per dose; daily total from doses per day. */
export function dose(mgkg: number, kg: number, perDay: number, capPerDose = Infinity, interval = ''): Dose {
  const w = clamp(kg, 0, 250);
  const raw = mgkg * w;
  const perDose = r1(Math.min(raw, capPerDose));
  return { mgkg, perDose, interval, daily: r1(perDose * perDay), capped: raw > capPerDose };
}
/** Ceftriaxone, child: 100 mg/kg/day (50 mg/kg q12h), maximum 4 g/day. Returns mg/day. */
export function ceftriaxoneChildDaily(kg: number) {
  return Math.min(100 * clamp(kg, 0, 250), 4000);
}
/** Dexamethasone 0.15 mg/kg q6h, capped at the 10-mg adult dose. */
export function dexamethasone(kg: number) {
  return dose(0.15, kg, 4, 10, 'q6h');
}

export type AbxAge = 'neo07' | 'neo828' | 'inf' | 'child' | 'adult' | 'older';
export const ABX_AGES: { v: AbxAge; l: string }[] = [
  { v: 'neo07', l: '0-7 d' },
  { v: 'neo828', l: '8-28 d' },
  { v: 'inf', l: '1-3 mo' },
  { v: 'child', l: '3 mo-17 y' },
  { v: 'adult', l: '18-50 y' },
  { v: 'older', l: '>50 y' },
];
export interface AbxRisk { immuno: boolean; neurosurg: boolean; allergy: boolean; encephalitis: boolean }
export interface AbxLine { drug: string; dose: string; why: string }
export interface AbxPlan { lines: AbxLine[]; dexa: string; dexaOk: boolean; notes: string[] }

const isAdultAge = (a: AbxAge) => a === 'adult' || a === 'older';
export const fmtMg = (v: number) => (!Number.isFinite(v) ? '–' : v >= 1000 ? `${r2(v / 1000)} g` : `${r1(v)} mg`);

export function empiricPlan(age: AbxAge, kg: number, risk: AbxRisk): AbxPlan {
  const w = clamp(kg, 0.5, 250);
  const lines: AbxLine[] = [];
  const notes: string[] = [];
  const adult = isAdultAge(age);
  const neo = age === 'neo07' || age === 'neo828';
  const vanc: AbxLine = adult
    ? { drug: 'Vancomycin', dose: `15-20 mg/kg q8-12h = ${fmtMg(15 * w)}-${fmtMg(20 * w)} per dose (AUC 400-600 guided)`, why: 'Covers ceftriaxone-resistant pneumococcus.' }
    : { drug: 'Vancomycin', dose: `15 mg/kg q6h = ${fmtMg(15 * w)} per dose (60 mg/kg/day; AUC-guided)`, why: 'Covers ceftriaxone-resistant pneumococcus.' };
  if (neo) {
    const amp = age === 'neo07' ? dose(100, w, 3, Infinity, 'q8h') : dose(75, w, 4, Infinity, 'q6h');
    lines.push({ drug: 'Ampicillin', dose: `${amp.mgkg} mg/kg ${amp.interval} = ${fmtMg(amp.perDose)} per dose (300 mg/kg/day)`, why: 'Group B streptococcus and Listeria.' });
    lines.push({ drug: 'Gentamicin', dose: `2.5 mg/kg q8h = ${fmtMg(2.5 * w)} per dose (7.5 mg/kg/day); follow levels`, why: 'Synergy for GBS; gram-negative cover.' });
    lines.push({ drug: 'Cefotaxime (or ceftazidime at 8-28 d)', dose: 'Dose from the neonatal formulary (not computed here)', why: 'Gram-negative meningitis (E. coli). Avoid ceftriaxone: contraindicated with IV calcium, hyperbilirubinemia or postmenstrual age <41 weeks.' });
  } else if (age === 'inf') {
    lines.push({ drug: 'Ampicillin', dose: `75 mg/kg q6h = ${fmtMg(Math.min(75 * w, 3000))} per dose`, why: 'Listeria and GBS still occur under 3 months.' });
    lines.push({ drug: 'Ceftriaxone', dose: `50 mg/kg q12h = ${fmtMg(Math.min(50 * w, 2000))} per dose (max 4 g/day)`, why: 'Pneumococcus, meningococcus, Hib, E. coli.' });
    lines.push(vanc);
  } else if (age === 'child') {
    lines.push({ drug: 'Ceftriaxone', dose: `50 mg/kg q12h = ${fmtMg(Math.min(50 * w, 2000))} per dose; ${fmtMg(ceftriaxoneChildDaily(w))}/day${100 * w > 4000 ? ' (capped at 4 g/day)' : ''}`, why: 'Pneumococcus, meningococcus, Hib.' });
    lines.push(vanc);
  } else {
    lines.push({ drug: 'Ceftriaxone', dose: '2 g IV q12h (4 g/day)', why: 'Pneumococcus and meningococcus.' });
    lines.push(vanc);
    if (age === 'older') lines.push({ drug: 'Ampicillin', dose: '2 g IV q4h', why: 'Listeria risk rises after age 50.' });
  }
  if (risk.immuno && !neo) {
    if (!lines.some((l) => l.drug === 'Ampicillin')) lines.push({ drug: 'Ampicillin', dose: adult ? '2 g IV q4h' : `75 mg/kg q6h = ${fmtMg(Math.min(75 * w, 3000))} per dose (max 12 g/day)`, why: 'Impaired cell-mediated immunity: Listeria.' });
    notes.push('Impaired cell-mediated immunity: some regimens use ceftazidime in place of ceftriaxone to cover gram-negative rods.');
  }
  if (risk.neurosurg && !neo) {
    const idx = lines.findIndex((l) => l.drug === 'Ceftriaxone');
    const caz: AbxLine = { drug: 'Ceftazidime', dose: adult ? '2 g IV q8h' : `50 mg/kg q8h = ${fmtMg(Math.min(50 * w, 2000))} per dose`, why: 'Neurosurgery, shunt or penetrating trauma: Pseudomonas and other gram-negative rods.' };
    if (idx >= 0) lines[idx] = caz; else lines.push(caz);
    notes.push('Neurosurgery, shunt or penetrating trauma: staphylococci and gram-negative rods dominate; vancomycin plus an antipseudomonal beta-lactam.');
  }
  if (risk.allergy) notes.push('Severe beta-lactam allergy: this tool lists no verified alternative regimen. Give vancomycin and get infectious diseases advice at once; do not delay therapy.');
  if (risk.encephalitis) {
    const ac = adult ? 10 : 20;
    lines.push({ drug: 'Acyclovir', dose: `${ac} mg/kg IV q8h over 1 h = ${fmtMg(ac * w)} per dose`, why: 'Encephalitic features (confusion, seizures, focal signs): cover HSV until PCR returns.' });
  }
  const dexaOk = age === 'child' || adult;
  const dx = dexamethasone(w);
  const dexa = dexaOk
    ? `Dexamethasone 0.15 mg/kg q6h = ${dx.perDose} mg${dx.capped ? ' (10-mg cap)' : ''}, first dose 10-20 min before or with the first antibiotic; 2-4 days (adults 10 mg q6h × 4 days). Stop if the organism is not pneumococcus or Hib.`
    : 'No dexamethasone under 3 months: neonatal data are insufficient (IDSA) and NICE limits it to age >3 months.';
  return { lines, dexa, dexaOk, notes };
}

/* ───────────── Meningococcal chemoprophylaxis (CDC) */
export type ProphDrug = 'rifampin' | 'ceftriaxone' | 'cipro' | 'azithro';
export function prophylaxis(drug: ProphDrug, ageYears: number, kg: number, ageMonths = 12) {
  const w = clamp(kg, 0.5, 250);
  const months = ageYears >= 1 ? 12 : clamp(ageMonths, 0, 12);
  switch (drug) {
    case 'rifampin':
      if (months < 1) return { dose: r1(5 * w), text: `5 mg/kg PO q12h × 2 days = ${r1(5 * w)} mg per dose`, capped: false };
      return { dose: Math.min(r1(10 * w), 600), text: `10 mg/kg PO q12h × 2 days (max 600 mg) = ${Math.min(r1(10 * w), 600)} mg per dose`, capped: 10 * w > 600 };
    case 'ceftriaxone':
      return ageYears < 15 ? { dose: 125, text: '125 mg IM once (<15 years)', capped: false } : { dose: 250, text: '250 mg IM once (≥15 years)', capped: false };
    case 'cipro':
      if (months < 1) return { dose: 0, text: 'Not listed under 1 month', capped: false };
      return { dose: Math.min(r1(20 * w), 500), text: `20 mg/kg PO once (max 500 mg) = ${Math.min(r1(20 * w), 500)} mg`, capped: 20 * w > 500 };
    default:
      return { dose: Math.min(r1(10 * w), 500), text: `10 mg/kg PO once (max 500 mg) = ${Math.min(r1(10 * w), 500)} mg`, capped: 10 * w > 500 };
  }
}

/* ───────────── Acyclovir (FDA label + IDSA 2008) */
export type AcyAge = 'neo' | 'child' | 'adult';
/** childMgkg: 20 = FDA label for 3 months to <12 years; 10 = IDSA 2008 (children and adults). */
export function acyclovir(age: AcyAge, kg: number, crcl: number, ibwKg?: number, childMgkg: 10 | 20 = 20) {
  const w = clamp(kg, 0.5, 250);
  const useIbw = age === 'adult' && !!ibwKg && ibwKg > 0 && ibwKg < w;
  const dosingWt = useIbw ? clamp(ibwKg as number, 0.5, 250) : w;
  const mgkg = age === 'adult' ? 10 : age === 'neo' ? 20 : childMgkg;
  const full = r1(mgkg * dosingWt);
  let interval = 8, pct = 100;
  if (age === 'adult') {
    const c = clamp(crcl, 0, 200);
    if (c > 50) interval = 8;
    else if (c >= 25) interval = 12;
    else if (c >= 10) interval = 24;
    else { interval = 24; pct = 50; }
  }
  const perDose = r1((full * pct) / 100);
  const duration = age === 'neo' ? '21 days (IDSA; label says 10 days)' : '14-21 days (IDSA; label says 10 days)';
  /* Label maximum: 20 mg/kg q8h for any patient. */
  const maxPerDose = r1(20 * dosingWt);
  return { maxPerDose, mgkg, dosingWt: r1(dosingWt), useIbw, perDose, interval, pct, daily: r1(perDose * (24 / interval)), duration };
}

/* ───────────── Encephalitis criteria engines */
/** IEC 2013: 0 = not met, 1 = possible (major + 2 minor), 2 = probable/confirmed (major + ≥3 minor). */
export function iec(major: boolean, minorCount: number) {
  if (!major) return 0;
  const m = clamp(Math.round(minorCount), 0, 6);
  return m >= 3 ? 2 : m === 2 ? 1 : 0;
}

/** Graus 2016 anti-NMDAR: 0 not met, 1 probable, 2 definite. */
export function nmdar(groups: number, lab: boolean, teratoma: boolean, glun1Csf: boolean, excluded: boolean) {
  const g = clamp(Math.round(groups), 0, 6);
  if (!excluded) return 0;
  if (glun1Csf && g >= 1) return 2;
  if ((g >= 4 && lab) || (g >= 3 && teratoma)) return 1;
  return 0;
}

/** Graus 2016 possible autoimmune encephalitis: all three criteria. */
export function possibleAE(subacute: boolean, supportCount: number, excluded: boolean) {
  return subacute && clamp(supportCount, 0, 4) >= 1 && excluded;
}

/** NEOS (Balu 2019): 1 point each; poor 1-year status 3% (0-1) to 69% (4-5). */
export const NEOS_ITEMS = ['ICU admission', 'Treatment delay >4 weeks', 'No clinical improvement within 4 weeks', 'Abnormal MRI', 'CSF WBC >20/µL'] as const;
export function neos(items: boolean[]) {
  const score = clamp(items.filter(Boolean).length, 0, 5);
  const band = score <= 1 ? 'low' : score >= 4 ? 'high' : 'mid';
  return { score, band };
}

/* ───────────── Antibody atlas (Graus 2016 Table 1; Canadian consensus 2024; Graus 2021) */
export type Site = 'surface' | 'intracellular';
export interface Antibody { id: string; name: string; site: Site; syndrome: string; clue: string; tumor: string; cancerPct: string; response: string }
export const ANTIBODIES: Antibody[] = [
  { id: 'nmdar', name: 'NMDAR (GluN1)', site: 'surface', syndrome: 'Anti-NMDAR encephalitis', clue: 'Psychiatric onset, then speech loss, seizures, orofacial dyskinesia, falling consciousness, autonomic instability, central hypoventilation; young children start with movements or seizures; can follow HSV encephalitis', tumor: 'Ovarian teratoma', cancerPct: '0-5% under 12 y; ~58% of women >18 y; ~23% over 45 y (carcinomas)', response: 'Good: 53% improve within 4 weeks of first line; 81% mRS 0-2 at 24 months' },
  { id: 'lgi1', name: 'LGI1', site: 'surface', syndrome: 'Limbic encephalitis', clue: 'Faciobrachial dystonic seizures, often before memory loss; hyponatremia in about 65%; CSF often bland', tumor: 'Thymoma', cancerPct: '5-10%', response: 'Good: about 80% respond; relapses in about a third' },
  { id: 'caspr2', name: 'CASPR2', site: 'surface', syndrome: 'Morvan syndrome or limbic encephalitis', clue: 'Neuromyotonia, insomnia, dysautonomia, neuropathic pain with encephalopathy', tumor: 'Thymoma (with Morvan)', cancerPct: '20-50%', response: 'Cell-surface target: usually immunotherapy-responsive' },
  { id: 'gabab', name: 'GABA-B receptor', site: 'surface', syndrome: 'Limbic encephalitis', clue: 'Prominent, often refractory seizures in an older smoker', tumor: 'Small-cell lung carcinoma', cancerPct: '50%', response: 'Cell-surface target, but outcome follows the tumor' },
  { id: 'ampar', name: 'AMPA receptor', site: 'surface', syndrome: 'Limbic encephalitis', clue: 'Limbic encephalitis, sometimes psychiatric presentation', tumor: 'Thymoma, small-cell lung carcinoma', cancerPct: '65%', response: 'Cell-surface target: usually immunotherapy-responsive; treat the tumor' },
  { id: 'gabaa', name: 'GABA-A receptor', site: 'surface', syndrome: 'Encephalitis', clue: 'Refractory seizures or status with multifocal cortical-subcortical MRI lesions', tumor: 'Thymoma', cancerPct: '<5%', response: 'Cell-surface target: usually immunotherapy-responsive' },
  { id: 'dppx', name: 'DPPX', site: 'surface', syndrome: 'Encephalitis', clue: 'Diarrhea and weight loss, then confusion, tremor, hyperekplexia', tumor: 'Lymphoma', cancerPct: '<10%', response: 'Cell-surface target: usually immunotherapy-responsive' },
  { id: 'mog', name: 'MOG', site: 'surface', syndrome: 'ADEM (mostly children)', clue: 'Encephalopathy with large, poorly demarcated white-matter lesions after an infection; transient in almost 50% of children with ADEM', tumor: 'None', cancerPct: '0%', response: 'Usually steroid-responsive (ADEM)' },
  { id: 'gad65', name: 'GAD65', site: 'intracellular', syndrome: 'Limbic encephalitis (also stiff-person, cerebellar ataxia)', clue: 'Temporal lobe epilepsy with high-titer antibodies, type 1 diabetes, other autoimmunity', tumor: 'Thymoma, small-cell lung carcinoma', cancerPct: '25%', response: 'Intracellular target: less responsive to immunotherapy' },
  { id: 'hu', name: 'Hu (ANNA-1)', site: 'intracellular', syndrome: 'Limbic encephalitis, encephalomyelitis, sensory neuronopathy', clue: 'Older smoker, subacute multifocal deficits, sensory ataxia', tumor: 'Small-cell lung carcinoma', cancerPct: '>95%', response: 'Intracellular target: much less responsive; treat the tumor (cyclophosphamide preferred second line)' },
  { id: 'ma2', name: 'Ma2', site: 'intracellular', syndrome: 'Limbic, diencephalic or brainstem encephalitis', clue: 'Young man with hypersomnia, vertical gaze palsy, limbic signs', tumor: 'Testicular germ-cell tumor', cancerPct: '>95%', response: 'Intracellular target: much less responsive; treat the tumor' },
];

/* ───────────── Self-tests (hand-worked) */
const bactPreset: CsfInput = { op: 35, wbc: 2400, pmnPct: 90, rbc: 0, protein: 250, csfGlu: 20, serumGlu: 110, gram: 'gpc', age: 'older' };
const viralPreset: CsfInput = { op: 18, wbc: 120, pmnPct: 15, rbc: 0, protein: 60, csfGlu: 62, serumGlu: 100, gram: 'none', age: 'older' };
export const TESTS: SelfTest[] = [
  ['CSF:serum glucose 30/100 = 0.3', glucoseRatio(30, 100), 0.3, 0.001],
  ['Glucose ratio with serum 0 returns 0', glucoseRatio(30, 0), 0, 0],
  ['Traumatic tap: 1,200 WBC with 50,000 RBC -> 1,100', correctedWbc(1200, 50000), 1100, 0],
  ['Traumatic tap never negative: 50 WBC, 100,000 RBC -> 0', correctedWbc(50, 100000), 0, 0],
  ['BMS all five items = 2+1+1+1+1 = 6', bms({ gram: true, csfAnc: true, protein: true, bloodAnc: true, seizure: true }).score, 6, 0],
  ['BMS Gram stain alone = 2', bms({ gram: true, csfAnc: false, protein: false, bloodAnc: false, seizure: false }).score, 2, 0],
  ['Ceftriaxone child 25 kg x 100 mg/kg/day = 2,500 mg/day', ceftriaxoneChildDaily(25), 2500, 0],
  ['Ceftriaxone child 50 kg capped at 4,000 mg/day', ceftriaxoneChildDaily(50), 4000, 0],
  ['Acyclovir adult 70 kg x 10 mg/kg = 700 mg', acyclovir('adult', 70, 90).perDose, 700, 0.01],
  ['Acyclovir CrCl 30 -> q12h', acyclovir('adult', 70, 30).interval, 12, 0],
  ['Acyclovir CrCl 5 -> 50% dose = 350 mg', acyclovir('adult', 70, 5).perDose, 350, 0.01],
  ['Acyclovir obese 120 kg, IBW 70 kg -> 700 mg', acyclovir('adult', 120, 90, 70).perDose, 700, 0.01],
  ['Acyclovir neonate 3.5 kg x 20 mg/kg = 70 mg', acyclovir('neo', 3.5, 0).perDose, 70, 0.01],
  ['Dexamethasone 20 kg x 0.15 mg/kg = 3 mg', dexamethasone(20).perDose, 3, 0.01],
  ['Dexamethasone 80 kg capped at 10 mg', dexamethasone(80).perDose, 10, 0.01],
  ['Rifampin 20 kg x 10 mg/kg = 200 mg', prophylaxis('rifampin', 6, 20).dose, 200, 0],
  ['Rifampin 70 kg capped at 600 mg', prophylaxis('rifampin', 30, 70).dose, 600, 0],
  ['Ciprofloxacin 70 kg capped at 500 mg', prophylaxis('cipro', 30, 70).dose, 500, 0],
  ['Anti-NMDAR 4 groups + abnormal EEG = probable (1)', nmdar(4, true, false, false, true), 1, 0],
  ['Anti-NMDAR 3 groups, no teratoma = not met (0)', nmdar(3, true, false, false, true), 0, 0],
  ['Anti-NMDAR 3 groups + teratoma = probable (1)', nmdar(3, false, true, false, true), 1, 0],
  ['IEC major + 2 minor = possible (1)', iec(true, 2), 1, 0],
  ['IEC major + 3 minor = probable (2)', iec(true, 3), 2, 0],
  ['Acyclovir child 20 kg, IDSA 10 mg/kg = 200 mg', acyclovir('child', 20, 0, undefined, 10).perDose, 200, 0.01],
  ['NEOS 3 of 5 items = 3', neos([true, false, true, false, true]).score, 3, 0],
  ['Possible AE: subacute + 1 support + excluded = true', possibleAE(true, 1, true) ? 1 : 0, 1, 0],
  ['Possible AE fails without exclusion of alternatives', possibleAE(true, 3, false) ? 1 : 0, 0, 0],
  ['Antibody atlas holds 11 entries', ANTIBODIES.length, 11, 0],
  ['CSF bacterial preset ranks bacterial first', interpretCsf(bactPreset).best === 'bacterial' ? 1 : 0, 1, 0],
  ['CSF viral preset ranks viral first', interpretCsf(viralPreset).best === 'viral' ? 1 : 0, 1, 0],
];
