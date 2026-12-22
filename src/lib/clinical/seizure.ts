import type { SelfTest } from './types';

/* ═══════════════════════════════════════════════════════════════════════════════════════════
   SEIZURE DOMAIN MATH (domain seizure, sources sz-*). Pure, deterministic, no React.
   - EEG generator: potentials at the 19 electrodes of the 10-20 system, bipolar montages
     (longitudinal "double banana" 18 channels and a compact 8-channel temporal view), patterns
     from normal alpha to electrographic seizure. Seeded randomness only.
   - Status epilepticus dosing (AES 2016 algorithm, ESETT doses, CPS 2021 paediatric doses)
   - Acute symptomatic (provoked) seizure check (Beghi 2010 ILAE windows; cut-offs via Sutton 2020)
   - Recurrence model after a first unprovoked seizure (AAN/AES 2015 anchors)
   - Drug-resistant epilepsy tally (Kwan 2010 ILAE) and an ASM chooser
   Checked facts: /mnt/project-files/neuro-work/verified-seizure.md
   ═══════════════════════════════════════════════════════════════════════════════════════════ */

export const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── seeded PRNG */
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

/* ═══════════════════════════ EEG: electrodes and montages */

/** 10-20 electrode positions on a flat head map: x left(-)/right(+), y posterior(-)/anterior(+). Old names T3/T4/T5/T6 (= T7/T8/P7/P8). */
export const ELECTRODES = {
  Fp1: [-0.3, 0.9], Fp2: [0.3, 0.9],
  F7: [-0.75, 0.55], F3: [-0.38, 0.48], Fz: [0, 0.45], F4: [0.38, 0.48], F8: [0.75, 0.55],
  T3: [-0.92, 0], C3: [-0.45, 0], Cz: [0, 0], C4: [0.45, 0], T4: [0.92, 0],
  T5: [-0.75, -0.55], P3: [-0.38, -0.48], Pz: [0, -0.45], P4: [0.38, -0.48], T6: [0.75, -0.55],
  O1: [-0.3, -0.9], O2: [0.3, -0.9],
} as const satisfies Record<string, readonly [number, number]>;
export type Electrode = keyof typeof ELECTRODES;
export const ELECTRODE_NAMES = Object.keys(ELECTRODES) as Electrode[];

export type Pair = [Electrode, Electrode];
/** Longitudinal bipolar ("double banana"): left temporal, right temporal, left parasagittal, right parasagittal, midline. */
export const MONTAGE_LB: Pair[] = [
  ['Fp1', 'F7'], ['F7', 'T3'], ['T3', 'T5'], ['T5', 'O1'],
  ['Fp2', 'F8'], ['F8', 'T4'], ['T4', 'T6'], ['T6', 'O2'],
  ['Fp1', 'F3'], ['F3', 'C3'], ['C3', 'P3'], ['P3', 'O1'],
  ['Fp2', 'F4'], ['F4', 'C4'], ['C4', 'P4'], ['P4', 'O2'],
  ['Fz', 'Cz'], ['Cz', 'Pz'],
];
/** Compact view: the two temporal chains (8 channels). */
export const MONTAGE_COMPACT: Pair[] = MONTAGE_LB.slice(0, 8);
/** Chain index of a channel in the LB montage: 0 left temporal, 1 right temporal, 2 left parasagittal, 3 right parasagittal, 4 midline. */
export const chainOf = (p: Pair) => {
  const i = MONTAGE_LB.findIndex((q) => q[0] === p[0] && q[1] === p[1]);
  return i < 0 ? 0 : i < 4 ? 0 : i < 8 ? 1 : i < 12 ? 2 : i < 16 ? 3 : 4;
};

const elecIndex = Object.fromEntries(ELECTRODE_NAMES.map((e, i) => [e, i])) as Record<Electrode, number>;
const pos = (e: Electrode) => ELECTRODES[e];
/** Gaussian spatial field centred on (cx, cy). */
export const field = (e: Electrode, cx: number, cy: number, sigma: number) => {
  const [x, y] = pos(e);
  const d2 = (x - cx) ** 2 + (y - cy) ** 2;
  return Math.exp(-d2 / (2 * sigma * sigma));
};
const frontal = (e: Electrode) => (pos(e)[1] + 1) / 2; // 0 posterior → 1 anterior
const posterior = (e: Electrode) => clamp((0.25 - pos(e)[1]) / 1.15, 0, 1);

/* ───────────── waveform primitives (µV, real polarity: negative = surface negative) */
const gauss = (t: number, c: number, w: number) => Math.exp(-(((t - c) / w) ** 2));
/** Surface-negative spike, about 50 ms wide at the base. */
export const spike = (t: number, c: number) => -gauss(t, c, 0.014) + 0.35 * gauss(t, c + 0.035, 0.02);
/** Sharp wave, about 120 ms. */
export const sharp = (t: number, c: number) => -gauss(t, c, 0.035) + 0.3 * gauss(t, c + 0.08, 0.04);
/** Triphasic: negative - positive - negative, each phase longer, the second the largest. */
export const triphasic = (t: number, c: number) => -0.35 * gauss(t, c, 0.02) + 1.0 * gauss(t, c + 0.06, 0.035) - 0.55 * gauss(t, c + 0.16, 0.06);
/** Rounded slow wave (surface negative). */
export const slowWave = (t: number, c: number, w = 0.09) => -gauss(t, c, w);

/* ───────────── background: per-electrode seeded sum of sinusoids, roughly 1/f */
interface Comp { f: number; a: number; ph: number }
const BG_CACHE = new Map<number, Comp[][]>();
function bgComps(seed: number): Comp[][] {
  const hit = BG_CACHE.get(seed);
  if (hit) return hit;
  const rnd = mulberry32(seed);
  const out = ELECTRODE_NAMES.map(() => {
    const c: Comp[] = [];
    for (let k = 0; k < 7; k++) {
      const f = 1 + rnd() * 24;
      c.push({ f, a: 9 / Math.sqrt(f), ph: rnd() * Math.PI * 2 });
    }
    return c;
  });
  BG_CACHE.set(seed, out);
  return out;
}
/** Seeded low-voltage background activity at one electrode. */
export const background = (seed: number, e: Electrode, t: number, gain = 1) => {
  let s = 0;
  for (const c of bgComps(seed)[elecIndex[e]]) s += c.a * Math.sin(2 * Math.PI * c.f * t + c.ph);
  return s * gain;
};
const bg = background;
/** Seeded event times in [0, dur): jittered regular spacing. */
export function events(seed: number, dur: number, every: number, jitter: number) {
  const rnd = mulberry32(seed);
  const out: number[] = [];
  const step = Math.max(0.05, every);
  for (let t = step * (0.3 + 0.5 * rnd()); t < dur; t += step * (1 - jitter + 2 * jitter * rnd())) out.push(t);
  return out;
}

/* ═══════════════════════════ EEG patterns */
export type EegPattern = 'awake' | 'sleep' | 'gsw3' | 'pspw' | 'focal' | 'lpd' | 'gpd' | 'bs' | 'hyps' | 'seizure';
export type Eyes = 'closed' | 'open' | 'opens';
export interface EegOpts { eyes?: Eyes; seed?: number }

/** Recording length the generator supports for each pattern (s). */
export const PATTERN_LEN: Record<EegPattern, number> = { awake: 20, sleep: 20, gsw3: 20, pspw: 20, focal: 20, lpd: 20, gpd: 20, bs: 20, hyps: 20, seizure: 40 };

/* seizure evolution: frequency (Hz) and amplitude (µV) through time; onset 4 s, offset 31 s */
export const SZ_ON = 4;
export const SZ_OFF = 31;
const szFreq = (t: number) => {
  if (t < SZ_ON) return 0;
  const u = t - SZ_ON;
  if (u < 5) return 9; // low-voltage fast onset
  if (u < 12) return 9 - ((u - 5) / 7) * 3.5; // 9 → 5.5 Hz rhythmic theta
  if (u < 22) return 5.5 - ((u - 12) / 10) * 2.5; // → 3 Hz rhythmic sharp waves
  return Math.max(1.5, 3 - ((u - 22) / (SZ_OFF - SZ_ON - 22)) * 1.5); // → 1.5 Hz
};
const szAmp = (t: number) => {
  if (t < SZ_ON || t > SZ_OFF) return 0;
  const u = t - SZ_ON;
  if (u < 5) return 15 + u * 8;
  if (u < 12) return 55 + (u - 5) * 14;
  return 155 + Math.min(u - 12, 8) * 6;
};
const szSpread = (t: number) => clamp(0.3 + (t - SZ_ON) * 0.03, 0.3, 0.6);
const szContra = (t: number) => clamp((t - SZ_ON - 14) / 6, 0, 0.75);
let SZ_PHASE: Float64Array | null = null;
const SZ_DT = 0.001;
function szPhase(t: number) {
  if (!SZ_PHASE) {
    const n = Math.ceil(PATTERN_LEN.seizure / SZ_DT) + 2;
    SZ_PHASE = new Float64Array(n);
    for (let i = 1; i < n; i++) SZ_PHASE[i] = SZ_PHASE[i - 1] + 2 * Math.PI * szFreq(i * SZ_DT) * SZ_DT;
  }
  const i = clamp(Math.floor(t / SZ_DT), 0, SZ_PHASE.length - 1);
  return SZ_PHASE[i];
}
/** The seizure's dominant frequency (Hz) at time t, for labels. */
export const seizureFreq = (t: number) => (t >= SZ_ON && t <= SZ_OFF ? r1(szFreq(t)) : 0);

/** Potential (µV, real polarity) at one electrode at time t (s). Deterministic for a given seed. */
export function eegPotential(p: EegPattern, e: Electrode, t: number, o: EegOpts = {}): number {
  const seed = o.seed ?? 7;
  const eyes = o.eyes ?? 'closed';
  const fr = frontal(e), po = posterior(e);
  switch (p) {
    case 'awake': {
      const open = eyes === 'open' || (eyes === 'opens' && t >= 5);
      const mod = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.4 * t + 1); // waxing and waning
      const alpha = 45 * po * mod * (open ? 0.15 : 1) * Math.sin(2 * Math.PI * 10 * t + 0.4 * pos(e)[0]);
      const beta = 4 * fr * Math.sin(2 * Math.PI * 21 * t + elecIndex[e]);
      let blink = 0;
      if (open && (e === 'Fp1' || e === 'Fp2' || e === 'F7' || e === 'F8' || e === 'F3' || e === 'F4')) {
        const w = e === 'Fp1' || e === 'Fp2' ? 1 : 0.25;
        const times = eyes === 'opens' ? [5.05, 8.6, 13.2, 17.4] : [1.4, 5.2, 9.1, 13.5, 17.8];
        for (const c of times) blink += 140 * w * gauss(t, c + 0.15, 0.12); // cornea-positive: Fp positive
      }
      return alpha + beta + bg(seed, e, t, 0.9) + blink;
    }
    case 'sleep': {
      const theta = 18 * Math.sin(2 * Math.PI * 5.5 * t + elecIndex[e] * 0.7) + 14 * Math.sin(2 * Math.PI * 1.6 * t + elecIndex[e]);
      const central = field(e, 0, 0.05, 0.45);
      let sp = 0;
      for (const [c, d] of [[1.2, 0.9], [4.6, 1.1], [8.0, 0.8], [12.3, 1.2], [16.1, 1.0]] as const) {
        if (t > c && t < c + d) sp += 28 * central * Math.sin(Math.PI * (t - c) / d) * Math.sin(2 * Math.PI * 13 * t);
      }
      let vx = 0;
      for (const c of [2.9, 6.3, 10.6, 14.5, 18.6]) vx += 140 * field(e, 0, 0.05, 0.35) * sharp(t, c);
      const kc = 260 * field(e, 0, 0.15, 0.5) * slowWave(t, 9.3, 0.18) + 80 * field(e, 0, 0.15, 0.5) * gauss(t, 9.75, 0.15);
      return theta * 0.9 + sp + vx + kc + bg(seed, e, t, 0.7);
    }
    case 'gsw3': {
      const on = 3, off = 10.5; // a 7.5 s absence; CAE discharges last 3-20 s
      const w = 0.2 + 0.8 * fr ** 1.5; // frontal maximum
      if (t < on || t > off) return 35 * po * Math.sin(2 * Math.PI * 10 * t) + bg(seed, e, t, 0.9);
      const u = t - on, f0 = 3.4, k = -0.12; // 3.4 Hz slowing toward ~2.5 Hz
      const cyc = f0 * u + 0.5 * k * u * u;
      const ph = cyc - Math.floor(cyc);
      const period = 1 / Math.max(2, f0 + k * u);
      const tt = ph * period;
      const env = clamp(u / 0.3, 0, 1) * clamp((off - t) / 0.3, 0, 1);
      const v = 420 * spike(tt, 0.03) + 460 * slowWave(tt, 0.6 * period, 0.22 * period);
      return env * w * v + bg(seed, e, t, 0.5);
    }
    case 'pspw': {
      const w = 0.2 + 0.8 * fr ** 1.5; // frontocentral maximum
      let v = 0;
      for (const [on, dur] of [[2.2, 1.4], [8.4, 1.0], [14.3, 1.8]] as const) {
        if (t < on - 0.1 || t > on + dur + 0.4) continue;
        const per = 1 / 4.5;
        for (let c = on; c < on + dur; c += per) {
          const n = 2 + (Math.round(c * 10) % 3);
          for (let j = 0; j < n; j++) v += (330 + 60 * j) * spike(t, c + j * 0.03);
          v += 380 * slowWave(t, c + n * 0.03 + 0.09, 0.06);
        }
      }
      return w * v + 30 * po * Math.sin(2 * Math.PI * 10 * t) + bg(seed, e, t, 0.9);
    }
    case 'focal': {
      const f = field(e, -0.78, 0.45, 0.28); // maximum at F7, anterior temporal
      let v = 0;
      for (const c of events(seed + 3, 20, 1.6, 0.35)) v += 170 * f * (spike(t, c) * 0.8 + 0.35 * slowWave(t, c + 0.16, 0.07));
      return v + 40 * po * Math.sin(2 * Math.PI * 10 * t) + bg(seed, e, t, 0.9);
    }
    case 'lpd': {
      const f = field(e, -0.7, 0.15, 0.42);
      let v = 0;
      for (const c of events(seed + 5, 20, 1.0, 0.04)) v += 160 * f * (sharp(t, c) + 0.4 * slowWave(t, c + 0.22, 0.09));
      const side = pos(e)[0] < -0.05 ? 0.35 : 1; // attenuated ipsilateral background
      return v + bg(seed, e, t, side) + 12 * side * Math.sin(2 * Math.PI * 2.2 * t + elecIndex[e]);
    }
    case 'gpd': {
      const lag = (0.9 - pos(e)[1]) * 0.045; // anterior-posterior lag
      const w = 0.55 + 0.45 * fr;
      let v = 0;
      for (const c of events(seed + 7, 20, 1 / 1.8, 0.06)) v += 140 * w * triphasic(t, c + lag);
      return v + 20 * Math.sin(2 * Math.PI * 1.3 * t + elecIndex[e] * 0.4) + bg(seed, e, t, 0.6);
    }
    case 'bs': {
      const bursts: [number, number][] = [[0.6, 1.4], [4.9, 1.1], [9.1, 1.8], [13.8, 1.2], [17.6, 1.5]];
      let v = 0;
      for (const [on, d] of bursts) {
        if (t < on || t > on + d) continue;
        const env = Math.sin(Math.PI * (t - on) / d);
        v += env * (110 * Math.sin(2 * Math.PI * 2.5 * t + elecIndex[e] * 0.3) + 50 * Math.sin(2 * Math.PI * 6 * t) + 60 * sharp(t, on + 0.2));
      }
      return v + bg(seed, e, t, 0.12);
    }
    case 'hyps': {
      const rnd = mulberry32(seed * 31 + elecIndex[e] * 7);
      let v = 0;
      for (const f of [0.7, 1.3, 1.9, 2.6]) {
        const ff = f * (0.85 + 0.3 * rnd()), ph = rnd() * 6.28, a = 45 + 35 * rnd();
        v += a * Math.sin(2 * Math.PI * ff * t + ph);
      }
      for (const c of events(seed + 11 + elecIndex[e] * 13, 20, 1.3, 0.6)) v += 150 * spike(t, c);
      return v + bg(seed, e, t, 1.2);
    }
    case 'seizure': {
      const spread = szSpread(t);
      const left = field(e, -0.88, 0.12, spread);
      const right = szContra(t) * field(e, 0.88, 0.12, spread);
      const amp = szAmp(t);
      const u = t - SZ_ON;
      let ictal = 0;
      if (amp > 0) {
        const ph = szPhase(t);
        const sharpen = clamp((u - 8) / 8, 0, 1); // waveform sharpens as the seizure evolves
        const wave = Math.sin(ph) - sharpen * 0.45 * Math.sin(2 * ph) + sharpen * 0.2 * Math.sin(3 * ph);
        const env = clamp((SZ_OFF - t) / 0.5, 0, 1);
        ictal = -2.2 * amp * env * wave * (left + right);
      }
      const post = t > SZ_OFF ? field(e, -0.88, 0.12, 0.9) : 0;
      const bgGain = t < SZ_ON ? 1 : t <= SZ_OFF ? 0.6 : 1 - 0.85 * post;
      const delta = t > SZ_OFF ? 45 * post * Math.sin(2 * Math.PI * 1.1 * t + elecIndex[e] * 0.2) : 0;
      const alpha = t < SZ_ON ? 30 * po * Math.sin(2 * Math.PI * 9.5 * t) : 0;
      return ictal + alpha + delta + bg(seed, e, t, bgGain);
    }
  }
}

/** One bipolar channel as displayed (EEG convention: negative up). Returns µV, + = upward deflection. */
export function bipolar(p: EegPattern, pair: Pair, t: number, o: EegOpts = {}) {
  return -(eegPotential(p, pair[0], t, o) - eegPotential(p, pair[1], t, o));
}

/** Sampled trace for one channel: fs samples per second from t0 for dur seconds. */
export function eegTrace(p: EegPattern, pair: Pair, t0: number, dur: number, fs = 128, o: EegOpts = {}): number[] {
  const d = clamp(dur, 0.1, 60);
  const n = Math.max(2, Math.round(d * clamp(fs, 16, 512)));
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = fin(bipolar(p, pair, t0 + (i / n) * d, o));
  return out;
}
/** Seconds per page for a 300 mm page at a given paper speed (mm/s). */
export const secondsPerPage = (mmPerS: number) => 300 / clamp(mmPerS, 5, 120);

/** ACNS 2021 label for a rhythmic or periodic run. */
export function acnsSeizure(dischargeHz: number, durationS: number, evolves: boolean) {
  if (durationS >= 10 && (dischargeHz > 2.5 || evolves)) return 'ESz';
  if (dischargeHz > 4 && durationS >= 0.5 && durationS < 10) return 'BIRDs';
  if (dischargeHz > 1 && dischargeHz <= 2.5) return 'IIC';
  return 'none';
}
/** ACNS 2021: electrographic status if >=10 continuous min or >=20% of any 60-min epoch. */
export const acnsStatus = (continuousMin: number, burdenPctPerHour: number) => (continuousMin >= 10 || burdenPctPerHour >= 20 ? 1 : 0);

/* ═══════════════════════════ status epilepticus */
export type SePhase = 'stabilize' | 'initial' | 'second' | 'third';
/** AES 2016 time phases (minutes from seizure onset). */
export function sePhase(min: number): SePhase {
  const m = fin(min);
  if (m < 5) return 'stabilize';
  if (m < 20) return 'initial';
  if (m < 40) return 'second';
  return 'third';
}
export const PHASE_INDEX: Record<SePhase, number> = { stabilize: 1, initial: 2, second: 3, third: 4 };

export type BenzoKey = 'lorazepam-iv' | 'diazepam-iv' | 'midazolam-im' | 'diazepam-pr' | 'midazolam-in' | 'midazolam-buccal' | 'phenobarbital-iv';
export interface Dose { mg: number; perKg?: string; cap?: number; capped: boolean; low?: number; high?: number; unit: string; note: string; repeat: string; src: 'AES 2016' | 'CPS 2021' | 'UK SmPC' }

/** First-line benzodiazepine or alternative dose. ageY is used only for buccal midazolam bands. */
export function benzoDose(k: BenzoKey, weightKg: number, ageY = 30): Dose {
  const w = clamp(weightKg, 1, 200);
  switch (k) {
    case 'lorazepam-iv': {
      const raw = 0.1 * w;
      return { mg: r1(Math.min(raw, 4)), perKg: '0.1 mg/kg', cap: 4, capped: raw > 4, unit: 'mg', note: 'IV push', repeat: 'May repeat once at full dose if still seizing (AES).', src: 'AES 2016' };
    }
    case 'diazepam-iv': {
      const lo = 0.15 * w, hi = 0.2 * w;
      return { mg: r1(Math.min(hi, 10)), low: r1(Math.min(lo, 10)), high: r1(Math.min(hi, 10)), perKg: '0.15-0.2 mg/kg', cap: 10, capped: hi > 10, unit: 'mg', note: 'IV', repeat: 'May repeat once at full dose (AES).', src: 'AES 2016' };
    }
    case 'midazolam-im': {
      if (w > 40) return { mg: 10, cap: 10, capped: false, unit: 'mg', note: 'IM, weight >40 kg', repeat: 'Single dose (AES).', src: 'AES 2016' };
      if (w >= 13) return { mg: 5, cap: 5, capped: false, unit: 'mg', note: 'IM, weight 13-40 kg', repeat: 'Single dose (AES).', src: 'AES 2016' };
      const raw = 0.2 * w;
      return { mg: r1(Math.min(raw, 10)), perKg: '0.2 mg/kg', cap: 10, capped: raw > 10, unit: 'mg', note: 'Under 13 kg AES gives no band; CPS 2021 uses 0.2 mg/kg IM', repeat: 'CPS: first-line dose may be repeated once after 5 min.', src: 'CPS 2021' };
    }
    case 'diazepam-pr': {
      const lo = 0.2 * w, hi = 0.5 * w;
      return { mg: r1(Math.min(hi, 20)), low: r1(Math.min(lo, 20)), high: r1(Math.min(hi, 20)), perKg: '0.2-0.5 mg/kg', cap: 20, capped: hi > 20, unit: 'mg', note: 'Rectal, when IV, IM or intranasal options are unavailable', repeat: 'Single dose (AES).', src: 'AES 2016' };
    }
    case 'midazolam-in': {
      const raw = 0.2 * w;
      return { mg: r1(Math.min(raw, 10)), perKg: '0.2 mg/kg', cap: 10, capped: raw > 10, unit: 'mg', note: 'Intranasal, split between nostrils (max 5 mg per nostril)', repeat: 'AES lists intranasal midazolam without a dose (Level B).', src: 'CPS 2021' };
    }
    case 'midazolam-buccal': {
      const a = clamp(ageY, 0, 120);
      const band = a < 0.25 ? 0 : a < 1 ? 2.5 : a < 5 ? 5 : a < 10 ? 7.5 : 10;
      return { mg: band, cap: 10, capped: false, unit: 'mg', note: band === 0 ? 'Not licensed under 3 months' : a < 0.5 ? 'Age 3-6 months: hospital use only' : 'Age-banded prefilled syringe', repeat: 'One dose only; call for help if not stopped in 10 min (UK leaflet).', src: 'UK SmPC' };
    }
    case 'phenobarbital-iv':
      return { mg: Math.round(15 * w), perKg: '15 mg/kg', capped: false, unit: 'mg', note: 'IV, when the three first-choice benzodiazepines are unavailable', repeat: 'Single dose (AES).', src: 'AES 2016' };
  }
}

export type SecondKey = 'fosphenytoin' | 'valproate' | 'levetiracetam' | 'phenobarbital';
export interface SecondDose { mg: number; unit: string; perKg: number; cap?: number; capped: boolean; minInfusionMin: number; rateNote: string }
/** Second therapy (AES 2016 / ESETT doses). Pediatric fosphenytoin rate: 2 mg PE/kg/min or 150 mg PE/min, whichever is slower. */
export function secondDose(k: SecondKey, weightKg: number, child = false): SecondDose {
  const w = clamp(weightKg, 1, 200);
  if (k === 'fosphenytoin') {
    const raw = 20 * w, mg = Math.min(raw, 1500);
    const rate = child ? Math.min(2 * w, 150) : 150;
    return { mg, unit: 'mg PE', perKg: 20, cap: 1500, capped: raw > 1500, minInfusionMin: r1(mg / rate), rateNote: child ? `max ${r1(rate)} mg PE/min (2 mg PE/kg/min or 150, whichever slower)` : 'max 150 mg PE/min; continuous ECG and BP' };
  }
  if (k === 'valproate') {
    const raw = 40 * w;
    return { mg: Math.min(raw, 3000), unit: 'mg', perKg: 40, cap: 3000, capped: raw > 3000, minInfusionMin: 10, rateNote: 'ESETT infused over 10 min' };
  }
  if (k === 'levetiracetam') {
    const raw = 60 * w;
    return { mg: Math.min(raw, 4500), unit: 'mg', perKg: 60, cap: 4500, capped: raw > 4500, minInfusionMin: 10, rateNote: 'ESETT infused over 10 min; renal adjustment applies to maintenance only' };
  }
  return { mg: Math.round(15 * w), unit: 'mg', perKg: 15, capped: false, minInfusionMin: 10, rateNote: 'Alternative if the three are unavailable (AES); watch respiration and BP' };
}
/** Minutes to infuse a fosphenytoin dose at a rate (mg PE/min). */
export const fosMinutes = (mgPE: number, rate = 150) => r1(clamp(mgPE, 0, 5000) / clamp(rate, 1, 150));
/** Given dose as a fraction of the protocol dose; < 0.9 flags underdosing. */
export const doseFraction = (given: number, protocol: number) => (protocol > 0 ? Math.round((clamp(given, 0, 1e5) / protocol) * 100) / 100 : 0);

/* ═══════════════════════════ provoked (acute symptomatic) seizure */
export interface ProvokedInput {
  glucose?: number; sodium?: number; calcium?: number; magnesium?: number; bun?: number; creatinine?: number;
  alcoholHours?: number | null; insultDays?: number | null; insult?: 'stroke' | 'tbi' | 'anoxia' | 'surgery' | 'none';
  sdhNew?: boolean; cnsInfection?: boolean; intoxication?: boolean;
}
export interface Trigger { key: string; label: string; detail: string }
const ok = (v: number | undefined | null): v is number => v !== undefined && v !== null && Number.isFinite(v);
/** Beghi 2010 (ILAE) acute symptomatic criteria; metabolic cut-offs as tabulated by Sutton 2020. */
export function provokedCheck(i: ProvokedInput): Trigger[] {
  const t: Trigger[] = [];
  if (ok(i.glucose)) {
    if (i.glucose < 36) t.push({ key: 'glu-lo', label: 'Hypoglycemia', detail: `Glucose ${i.glucose} mg/dL < 36 mg/dL (2.0 mmol/L)` });
    else if (i.glucose > 450) t.push({ key: 'glu-hi', label: 'Hyperglycemia', detail: `Glucose ${i.glucose} mg/dL > 450 mg/dL (25 mmol/L); Beghi adds "with ketoacidosis"` });
  }
  if (ok(i.sodium) && i.sodium <= 115) t.push({ key: 'na', label: 'Hyponatremia', detail: `Sodium ${i.sodium} mmol/L ≤ 115 mmol/L` });
  if (ok(i.calcium) && i.calcium < 5) t.push({ key: 'ca', label: 'Hypocalcemia', detail: `Total calcium ${i.calcium} mg/dL < 5.0 mg/dL (1.2 mmol/L)` });
  if (ok(i.magnesium) && i.magnesium < 0.8) t.push({ key: 'mg', label: 'Hypomagnesemia', detail: `Magnesium ${i.magnesium} mg/dL < 0.8 mg/dL (about 0.3 mmol/L)` });
  if (ok(i.bun) && i.bun > 100) t.push({ key: 'bun', label: 'Uremia', detail: `BUN ${i.bun} mg/dL > 100 mg/dL` });
  if (ok(i.creatinine) && i.creatinine > 10) t.push({ key: 'cr', label: 'Renal failure', detail: `Creatinine ${i.creatinine} mg/dL > 10 mg/dL (884 µmol/L)` });
  if (ok(i.alcoholHours) && i.alcoholHours >= 6 && i.alcoholHours <= 48) t.push({ key: 'etoh', label: 'Alcohol withdrawal', detail: `${i.alcoholHours} h after the last drink: inside the 6-48 h window (Beghi: 7-48 h)` });
  if (i.insult && i.insult !== 'none' && ok(i.insultDays) && i.insultDays <= 7) {
    const name = { stroke: 'stroke', tbi: 'traumatic brain injury', anoxia: 'anoxic brain injury', surgery: 'intracranial surgery' }[i.insult];
    t.push({ key: 'insult', label: 'Acute brain insult', detail: `${i.insultDays} day(s) after ${name}: within the 1-week window` });
  }
  if (i.sdhNew) t.push({ key: 'sdh', label: 'Subdural hematoma', detail: 'Seizure at first identification of a subdural hematoma' });
  if (i.cnsInfection) t.push({ key: 'cns', label: 'Active CNS infection', detail: 'Seizure during active meningitis or encephalitis' });
  if (i.intoxication) t.push({ key: 'tox', label: 'Drug intoxication', detail: 'Intoxication or exposure to a well-defined epileptogenic drug' });
  return t;
}

/* ═══════════════════════════ recurrence after a first unprovoked seizure */
/* Teaching model, not a published calculator: a Weibull cumulative risk fitted through the AAN/AES 2015 anchors
   (32% at 1 year, 46% at 5 years). Risk factors multiply the cumulative hazard by the AAN rate/hazard/odds ratios. */
const W_K = Math.log(Math.log(0.54) / Math.log(0.68)) / Math.log(5);
const W_A = -Math.log(0.68);
export const RR = { insult: 2.55, eeg: 2.16, imaging: 2.44, nocturnal: 2.1 } as const;
export type RiskKey = keyof typeof RR;
export const baseHazard = (years: number) => W_A * Math.pow(clamp(years, 0, 20), W_K);
const mult = (f: Partial<Record<RiskKey, boolean>>) => (Object.keys(RR) as RiskKey[]).reduce((m, k) => (f[k] ? m * RR[k] : m), 1);
/** Cumulative recurrence risk (0-1) at `years` without treatment. */
export const recurrence = (years: number, f: Partial<Record<RiskKey, boolean>>) => 1 - Math.exp(-mult(f) * baseHazard(years));
/** Illustrative immediate-treatment curve: hazard multiplied by hr for the first 2 years, unchanged after (model assumption). */
export function recurrenceTreated(years: number, f: Partial<Record<RiskKey, boolean>>, hr = 0.5) {
  const y = clamp(years, 0, 20);
  const h = clamp(hr, 0, 1);
  const H = y <= 2 ? h * baseHazard(y) : h * baseHazard(2) + (baseHazard(y) - baseHazard(2));
  return 1 - Math.exp(-mult(f) * H);
}

/* ═══════════════════════════ drug-resistant epilepsy (Kwan 2010) */
export interface AsmTrial { drug: string; appropriate: boolean; adequate: boolean; tolerated: boolean; seizureFree: boolean }
export function dreStatus(trials: AsmTrial[]) {
  const informative = trials.filter((t) => t.appropriate && t.adequate && t.tolerated);
  const failures = informative.filter((t) => !t.seizureFree).length;
  return { failures, uninformative: trials.length - informative.length, met: failures >= 2 };
}

/* ═══════════════════════════ ASM chooser (teaching rules from SANAD II, Glauser 2010, AAN 2024, labels) */
export type SzType = 'focal' | 'generalized' | 'absence' | 'jme' | 'unknown';
export interface AsmInput {
  type: SzType; ageY: number; canBePregnant: boolean; male: boolean;
  renal: boolean; hepatic: boolean; depression: boolean; migraine: boolean; obesity: boolean;
  ocp: boolean; anticoag: boolean; hivOrOnc: boolean; hlaRisk: boolean;
}
export interface AsmOption { drug: string; score: number; why: string[]; flags: string[] }
export const ASM_DRUGS = ['lamotrigine', 'levetiracetam', 'valproate', 'ethosuximide', 'carbamazepine', 'oxcarbazepine', 'zonisamide', 'topiramate', 'lacosamide'] as const;
export function asmChoose(i: AsmInput): AsmOption[] {
  const o: Record<string, AsmOption> = Object.fromEntries(ASM_DRUGS.map((d) => [d, { drug: d, score: 0, why: [], flags: [] }]));
  const add = (d: string, s: number, why?: string, flag?: string) => { const x = o[d]; x.score += s; if (why) x.why.push(why); if (flag) x.flags.push(flag); };
  const gen = i.type === 'generalized' || i.type === 'jme' || i.type === 'unknown';
  if (i.type === 'focal') {
    add('lamotrigine', 5, 'SANAD II: best 12-month remission and fewest adverse reactions in focal epilepsy');
    add('levetiracetam', 3, 'Effective, but not non-inferior to lamotrigine in SANAD II (adverse reactions 44% vs 33%)');
    add('zonisamide', 3, 'Non-inferior to lamotrigine (ITT) in SANAD II');
    add('carbamazepine', 2, 'Established focal agent');
    add('oxcarbazepine', 2, 'Focal agent with fewer interactions than carbamazepine');
    add('lacosamide', 2, 'Focal agent with an IV form');
    add('ethosuximide', -10, undefined, 'Treats absence seizures only');
  }
  if (gen) {
    add('valproate', 5, 'SANAD II: superior to levetiracetam for generalized or unclassified epilepsy');
    add('levetiracetam', 3, 'Broad spectrum; the usual alternative when valproate is avoided');
    add('lamotrigine', 2, 'Broad spectrum', i.type === 'jme' ? 'May aggravate myoclonic seizures in some patients (ILAE 2022)' : undefined);
    add('topiramate', 1, 'Broad spectrum');
    add('zonisamide', 1, 'Broad spectrum');
    for (const d of ['carbamazepine', 'oxcarbazepine']) add(d, -8, undefined, 'Sodium-channel blockers can aggravate absence and myoclonic seizures (ILAE 2022)');
    add('ethosuximide', -10, undefined, 'No effect on tonic-clonic or myoclonic seizures');
  }
  if (i.type === 'absence') {
    add('ethosuximide', 6, 'Childhood absence: 53% free of failure at 16 weeks, with less attentional dysfunction than valproate (33% vs 49%)');
    add('valproate', 5, 'Childhood absence: 58% free of failure; also covers tonic-clonic seizures');
    add('lamotrigine', 1, 'Childhood absence: only 29% free of failure');
    for (const d of ['carbamazepine', 'oxcarbazepine']) add(d, -8, undefined, 'Can aggravate absence seizures (label; ILAE 2022)');
  }
  if (i.canBePregnant) {
    add('valproate', -9, undefined, 'Can become pregnant: avoid valproate (MCM 9.7%, lower IQ, autism; AAN 2024)');
    add('topiramate', -3, undefined, 'MCM 4.5% and small for gestational age (AAN 2024)');
    add('lamotrigine', 2, 'Lowest MCM rate (3.1%; AAN 2024)');
    add('levetiracetam', 2, 'Low MCM rate (3.5%; AAN 2024)');
    add('oxcarbazepine', 1, 'Low MCM rate (3.1%; AAN 2024)');
    if (i.ocp) {
      add('lamotrigine', 0, undefined, 'Estrogen-containing pills lower lamotrigine about 50%: adjust the dose when the pill starts or stops');
      for (const d of ['carbamazepine', 'oxcarbazepine', 'topiramate']) add(d, -2, undefined, 'Enzyme induction can make hormonal contraception fail');
    }
  }
  if (i.male && i.ageY < 55) add('valproate', -1, undefined, 'UK: under 55, a new start needs two specialists; men and partners should use effective contraception (MHRA 2024)');
  if (i.renal) add('levetiracetam', 0, undefined, 'Renally cleared: reduce the maintenance dose by creatinine clearance');
  if (i.hepatic) add('valproate', -9, undefined, 'Contraindicated in hepatic disease (label)');
  if (i.ageY < 2) add('valproate', -4, undefined, 'Boxed warning: fatal hepatotoxicity risk highest under 2 years; contraindicated with POLG disease');
  if (i.depression) { add('levetiracetam', -2, undefined, 'Behavioural adverse effects: irritability, depression'); add('lamotrigine', 1, 'Mood-stabilizing in bipolar disorder'); }
  if (i.migraine) { add('topiramate', 2, 'Also prevents migraine'); if (!i.canBePregnant) add('valproate', 1, 'Also prevents migraine'); }
  if (i.obesity) { add('topiramate', 1, 'Weight loss'); add('zonisamide', 1, 'Weight loss'); add('valproate', -2, undefined, 'Weight gain'); }
  if (i.anticoag || i.hivOrOnc) add('carbamazepine', -4, undefined, 'Strong CYP3A4 inducer: lowers DOAC, warfarin, antiretroviral and chemotherapy levels');
  if (i.hlaRisk) {
    add('carbamazepine', -8, undefined, 'At-risk ancestry: test HLA-B*15:02 first; positive = SJS/TEN risk (boxed warning)');
    add('oxcarbazepine', -3, undefined, 'HLA-B*15:02 also linked to SJS/TEN; test before use');
  }
  if (i.ageY >= 65) { add('lamotrigine', 1, 'Well tolerated in older adults'); add('carbamazepine', -2, undefined, 'Hyponatremia and interactions in older adults'); }
  return Object.values(o).filter((x) => x.score > -6).sort((a, b) => b.score - a.score || a.drug.localeCompare(b.drug));
}

/* ═══════════════════════════ self-tests (hand-worked) */
const phaseReversalAtF7 = () => {
  let best = 0, tb = 0;
  for (let t = 0; t < 20; t += 0.002) { const v = eegPotential('focal', 'F7', t); if (v < best) { best = v; tb = t; } }
  const a = bipolar('focal', ['Fp1', 'F7'], tb), b = bipolar('focal', ['F7', 'T3'], tb);
  return a * b < 0 ? 1 : 0;
};
export const TESTS: SelfTest[] = [
  ['seizure: IV lorazepam 70 kg capped at 4 mg', benzoDose('lorazepam-iv', 70).mg, 4, 0],
  ['seizure: IV lorazepam 25 kg = 2.5 mg', benzoDose('lorazepam-iv', 25).mg, 2.5, 0],
  ['seizure: IM midazolam 30 kg band = 5 mg', benzoDose('midazolam-im', 30).mg, 5, 0],
  ['seizure: IM midazolam 70 kg band = 10 mg', benzoDose('midazolam-im', 70).mg, 10, 0],
  ['seizure: levetiracetam 80 kg capped at 4500 mg', secondDose('levetiracetam', 80).mg, 4500, 0],
  ['seizure: fosphenytoin 60 kg = 1200 mg PE', secondDose('fosphenytoin', 60).mg, 1200, 0],
  ['seizure: valproate 80 kg capped at 3000 mg', secondDose('valproate', 80).mg, 3000, 0],
  ['seizure: fosphenytoin 1200 mg PE at 150 mg PE/min = 8 min', fosMinutes(1200, 150), 8, 0.01],
  ['seizure: fosphenytoin child 20 kg: 400 mg PE at 40 mg PE/min = 10 min', secondDose('fosphenytoin', 20, true).minInfusionMin, 10, 0.01],
  ['seizure: AES phase at 12 min = initial therapy (2)', PHASE_INDEX[sePhase(12)], 2, 0],
  ['seizure: recurrence model 1 year = 32%', recurrence(1, {}), 0.32, 0.001],
  ['seizure: recurrence model 5 years = 46%', recurrence(5, {}), 0.46, 0.001],
  ['seizure: provoked check sodium 112 flags 1 trigger', provokedCheck({ sodium: 112 }).length, 1, 0],
  ['seizure: provoked check stroke day 10 is not acute', provokedCheck({ insult: 'stroke', insultDays: 10 }).length, 0, 0],
  ['seizure: DRE counts 2 informative failures of 3 trials', dreStatus([
    { drug: 'a', appropriate: true, adequate: true, tolerated: true, seizureFree: false },
    { drug: 'b', appropriate: true, adequate: true, tolerated: false, seizureFree: false },
    { drug: 'c', appropriate: true, adequate: true, tolerated: true, seizureFree: false },
  ]).failures, 2, 0],
  ['seizure: ACNS electrographic status at 10 continuous minutes', acnsStatus(10, 0), 1, 0],
  ['seizure: ACNS 3 Hz for 12 s = electrographic seizure', acnsSeizure(3, 12, false) === 'ESz' ? 1 : 0, 1, 0],
  ['seizure: F7 spike phase-reverses between Fp1-F7 and F7-T3', phaseReversalAtF7(), 1, 0],
  ['seizure: buccal midazolam age 3 y = 5 mg', benzoDose('midazolam-buccal', 14, 3).mg, 5, 0],
  ['seizure: absence in a child ranks ethosuximide first', asmChoose({ type: 'absence', ageY: 7, canBePregnant: false, male: true, renal: false, hepatic: false, depression: false, migraine: false, obesity: false, ocp: false, anticoag: false, hivOrOnc: false, hlaRisk: false })[0].drug === 'ethosuximide' ? 1 : 0, 1, 0],
];
