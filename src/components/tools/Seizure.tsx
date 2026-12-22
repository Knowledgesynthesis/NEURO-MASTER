/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Plus, Trash2, Square } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type TreeNode, type SortItem } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { Cite } from '@/components/ui/Cite';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as S from '@/lib/clinical/seizure';

/* Domain `seizure` tools. Checked facts: /mnt/project-files/neuro-work/verified-seizure.md */

const BLUE = 'hsl(215 75% 52%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 38%)';
const AMBER = 'hsl(38 92% 48%)';
const VIOLET = 'hsl(265 60% 58%)';
const GRAY = 'hsl(220 10% 50%)';
const f1 = (v: number) => (Number.isFinite(v) ? (Math.round(v * 10) / 10).toString() : '–');

/** Number box that never emits NaN: empty or invalid input falls back to the last valid value on blur. */
function NumBox({ label, value, onChange, min, max, step = 1, unit }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  const [txt, setTxt] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); setTxt(String(value)); }
  const commit = (s: string) => {
    const v = Number(s);
    if (s.trim() !== '' && Number.isFinite(v)) onChange(S.clamp(v, min, max));
    else setTxt(String(value));
  };
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <span className="mt-1 flex items-center gap-1">
        <input type="number" inputMode="decimal" min={min} max={max} step={step} value={txt} aria-label={label}
          onChange={(e) => { setTxt(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) onChange(v); }}
          onBlur={(e) => commit(e.target.value)}
          className="w-full min-w-0 rounded-lg border bg-background px-2 py-1.5 tabular-nums" />
        {unit && <span className="shrink-0 text-xs text-muted-foreground">{unit}</span>}
      </span>
    </label>
  );
}

/* ═══════════════════════════ 1. EEG generator */

interface PatternMeta { id: S.EegPattern; name: string; acns: string; sens: number; marks: [number, number, string][]; look: string[]; means: string; src: string[] }
const PATTERNS: PatternMeta[] = [
  { id: 'awake', name: 'Normal awake, eyes closed / open', acns: 'Posterior dominant rhythm (alpha), reactive', sens: 7, marks: [[5, 5.4, 'eyes open']], src: ['sz-ifcn2017'],
    look: ['8-13 Hz rhythm over the posterior head (T5-O1, P3-O1, T6-O2, P4-O2), largest with eyes closed', 'Blocks or attenuates on eye opening: reactivity is a sign of a normal, responsive cortex', 'Eye blinks: large downward deflections in Fp1-F7 and Fp2-F8 (the cornea is positive and Fp becomes positive)'],
    means: 'A reactive posterior alpha rhythm is the most useful single sign of a normal awake background. Use the eyes control to watch the alpha block.' },
  { id: 'sleep', name: 'Stage N2 sleep', acns: 'Sleep spindles, vertex waves, K-complex', sens: 7, marks: [[1.2, 2.1, 'spindle'], [2.75, 3.05, 'vertex'], [9.0, 10.0, 'K-complex'], [12.3, 13.5, 'spindle']], src: ['sz-ifcn2017'],
    look: ['Spindles: about 11-15 Hz waxing-waning runs, 0.5-1.5 s, maximal centrally', 'Vertex sharp waves: sharp, maximal at Cz, seen best in Fz-Cz and Cz-Pz', 'K-complex: large diphasic slow wave at the vertex, often followed by a spindle'],
    means: 'Normal sleep transients are sharp: do not call vertex waves "spikes". Their midline (Cz) maximum and symmetry give them away.' },
  { id: 'gsw3', name: '3 Hz generalized spike-wave (typical absence)', acns: 'Generalized spike-and-wave (GSW), 2.5-4 Hz', sens: 15, marks: [[3, 10.5, '3 Hz spike-wave: absence']], src: ['sz-ilae-ige2022'],
    look: ['Sudden onset and offset, bilateral and synchronous, frontal maximum', 'Regular spike-and-slow-wave at about 3 Hz (2.5-4 Hz), slowing slightly through the burst', 'Lasts 3-20 s in childhood absence epilepsy; hyperventilation provokes it in most untreated children'],
    means: 'The EEG signature of childhood absence epilepsy. 3 minutes of good hyperventilation without spike-wave in an untreated child argues strongly against CAE (ILAE 2022).' },
  { id: 'pspw', name: 'Generalized polyspike-wave (JME)', acns: 'Generalized polyspike-and-wave, >3-5.5 Hz', sens: 15, marks: [[2.2, 3.6, 'polyspike-wave'], [8.4, 9.4, 'polyspike-wave'], [14.3, 16.1, 'polyspike-wave']], src: ['sz-ilae-ige2022'],
    look: ['Brief irregular bursts: 2-4 spikes before each slow wave', 'Frequency faster than 3 Hz (>3-5.5 Hz in JME), frontocentral maximum', 'Photic stimulation provokes it in over one third of JME'],
    means: 'Juvenile myoclonic epilepsy: morning myoclonic jerks in a teenager. Carbamazepine, oxcarbazepine and phenytoin can aggravate it.' },
  { id: 'focal', name: 'Left anterior temporal spikes (phase reversal at F7)', acns: 'Focal (L) interictal epileptiform discharges', sens: 7, marks: [], src: ['sz-ifcn2017'],
    look: ['Spikes (<70 ms) followed by a slow wave in the left temporal chain only', 'Phase reversal: the deflection points down in Fp1-F7 and up in F7-T3, so the shared electrode F7 is the maximum (negative) point', 'Right temporal and parasagittal chains stay normal'],
    means: 'Interictal epileptiform discharges raise the probability of epilepsy and predict recurrence after a first seizure (AAN 2007: about 23% of first-seizure EEGs). The phase reversal localizes the field.' },
  { id: 'lpd', name: 'Lateralized periodic discharges (LPDs)', acns: 'LPDs at about 1 Hz', sens: 10, marks: [], src: ['sz-acns2021'],
    look: ['Sharp waves at regular intervals (about 1 per second) over one hemisphere', 'Uniform morphology and duration, with flattening of the background on the same side', 'Add "+F" or "+R" if fast or rhythmic activity is superimposed (more ictal-appearing)'],
    means: 'Seen after acute structural injury (stroke, herpes encephalitis, tumor). At 1 Hz without plus features it is not a seizure; at >1 to 2.5 Hz it sits on the ictal-interictal continuum (ACNS 2021).' },
  { id: 'gpd', name: 'GPDs with triphasic morphology', acns: 'GPDs, triphasic morphology, anterior-posterior lag', sens: 10, marks: [], src: ['sz-acns2021'],
    look: ['Generalized periodic discharges at about 1.5-2 Hz over a slow background', 'Three phases (negative-positive-negative), each longer than the one before, the second the largest', 'Anterior-posterior lag: the discharge reaches Fp leads a few tens of ms before occipital leads'],
    means: 'The classic "triphasic waves" of toxic-metabolic encephalopathy (hepatic, uremic, cefepime). ACNS 2021 calls them GPDs with triphasic morphology; they can also be part of nonconvulsive status, so a benzodiazepine trial with EEG may be needed.' },
  { id: 'bs', name: 'Burst-suppression', acns: 'Burst-suppression (>50% suppression)', sens: 10, marks: [], src: ['sz-ifcn2017', 'sz-acns2021'],
    look: ['Bursts of mixed theta and delta with sharp transients alternate with near-flat periods', 'Suppression: activity <10 µV for most of the record', 'Generalized and synchronous'],
    means: 'Seen with anesthetic coma (a target when treating refractory status), after cardiac arrest, or in severe encephalopathy. Interpret only with the sedation list in hand.' },
  { id: 'hyps', name: 'Hypsarrhythmia', acns: 'Hypsarrhythmia (infantile epileptic spasms syndrome)', sens: 20, marks: [], src: ['sz-ilae-infant2022', 'sz-ifcn2017'],
    look: ['Chaotic, very high amplitude (often >200 µV) asynchronous slow waves', 'Multifocal spikes that change location from moment to moment', 'No organized background; read at reduced sensitivity'],
    means: 'Interictal pattern typical of infantile epileptic spasms syndrome (onset 1-24 months). Hypsarrhythmia is often but not always present; do not withhold treatment of spasms without it (ILAE 2022).' },
  { id: 'seizure', name: 'Electrographic seizure: left temporal onset with evolution', acns: 'Electrographic seizure (ESz) with evolution', sens: 15, marks: [[4, 31, 'seizure']], src: ['sz-acns2021'],
    look: ['Onset at 4 s: low-amplitude 9 Hz rhythm at T3/F7', 'Evolution in frequency (9 → 5.5 → 3 → 1.5 Hz), amplitude and location: it spreads across the left chain, then to the right hemisphere about 18 s after onset', 'Abrupt end at 31 s, followed by left-sided postictal slowing and attenuation'],
    means: 'ACNS 2021: an electrographic seizure is a run of >2.5 Hz discharges for ≥10 s, or any pattern with definite evolution lasting ≥10 s. Electrographic status: ≥10 continuous minutes or ≥20% of any hour. Page forward to follow the evolution.' },
];
const PAT = Object.fromEntries(PATTERNS.map((p) => [p.id, p])) as Record<S.EegPattern, PatternMeta>;
const CHAIN_COL = [BLUE, RED, BLUE, RED, GRAY];

/** Generated EEG page. Exported for reuse (pediatric EEG patterns). */
export function EegPage({ pattern, montage = 'lb', sens = 7, speed = 30, page = 0, eyes = 'closed', marks = [] }: {
  pattern: S.EegPattern; montage?: 'lb' | 'compact'; sens?: number; speed?: number; page?: number; eyes?: S.Eyes; marks?: [number, number, string][];
}) {
  const pairs = montage === 'lb' ? S.MONTAGE_LB : S.MONTAGE_COMPACT;
  const spacing = montage === 'lb' ? 10 : 16;
  const LW = 20; // label column, mm
  const W = 300; // page width, mm
  const top = 8;
  const H = top + pairs.length * spacing + 12;
  const sec = S.secondsPerPage(speed);
  const t0 = page * sec;
  const fs = sec > 12 ? 100 : 128;
  const paths = useMemo(() => pairs.map((pr) => {
    const tr = S.eegTrace(pattern, pr, t0, sec, fs, { eyes });
    const lim = spacing * 2.6;
    return tr.map((v, i) => {
      const x = LW + (i / tr.length) * W;
      const y = S.clamp(-v / S.clamp(sens, 1, 100), -lim, lim);
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(2)}`;
    }).join(' ');
  }), [pairs, pattern, t0, sec, fs, eyes, sens, spacing]);
  const secTicks = Array.from({ length: Math.floor(sec) + 1 }, (_, i) => i);
  const barUv = sens <= 7 ? 50 : sens <= 15 ? 100 : 200;
  const barMm = barUv / S.clamp(sens, 1, 100);
  return (
    <div className="min-w-0 overflow-x-auto rounded-xl border bg-card">
      <svg viewBox={`0 0 ${LW + W + 4} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`Generated EEG, ${PAT[pattern]?.name ?? pattern}, ${f1(t0)} to ${f1(t0 + sec)} seconds`}>
        {marks.filter(([a, b]) => b > t0 && a < t0 + sec).map(([a, b, l]) => {
          const x1 = LW + ((Math.max(a, t0) - t0) / sec) * W, x2 = LW + ((Math.min(b, t0 + sec) - t0) / sec) * W;
          return (
            <g key={`${a}-${l}`}>
              <rect x={x1} y={top - 2} width={Math.max(0.5, x2 - x1)} height={H - top - 8} fill={AMBER} opacity={0.1} />
              <text x={x1 + 1} y={top - 3} fontSize={3.4} fill={AMBER}>{l}</text>
            </g>
          );
        })}
        <g className="text-muted-foreground">
          {secTicks.map((s) => <line key={s} x1={LW + (s / sec) * W} x2={LW + (s / sec) * W} y1={top - 2} y2={H - 10} stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.25} />)}
          {secTicks.map((s) => <text key={`t${s}`} x={LW + (s / sec) * W} y={H - 6} fontSize={3} textAnchor="middle" fill="currentColor">{f1(t0 + s)}</text>)}
        </g>
        {pairs.map((pr, i) => {
          const y0 = top + spacing / 2 + i * spacing;
          const col = CHAIN_COL[S.chainOf(pr)];
          return (
            <g key={pr.join('-')}>
              <text x={1} y={y0 + 1.2} fontSize={3.3} fill="currentColor" className="text-foreground">{pr[0]}-{pr[1]}</text>
              <path d={paths[i]} transform={`translate(0 ${y0})`} fill="none" stroke={col} strokeWidth={0.28} strokeLinejoin="round" />
            </g>
          );
        })}
        <g className="text-foreground">
          <line x1={LW + W - 8} x2={LW + W - 8} y1={H - 12} y2={H - 12 - barMm} stroke="currentColor" strokeWidth={0.5} />
          <line x1={LW + W - 8 - speed} x2={LW + W - 8} y1={H - 12} y2={H - 12} stroke="currentColor" strokeWidth={0.5} />
          <text x={LW + W - 9.5} y={H - 13 - barMm / 2} fontSize={3} textAnchor="end" fill="currentColor">{barUv} µV</text>
          <text x={LW + W - 8 - speed / 2} y={H - 13.5} fontSize={3} textAnchor="middle" fill="currentColor">1 s</text>
        </g>
      </svg>
    </div>
  );
}

/** Small 10-20 head map shaded by each electrode's RMS (average reference) over the page. */
function HeadMap({ pattern, t0, sec, eyes }: { pattern: S.EegPattern; t0: number; sec: number; eyes: S.Eyes }) {
  const rms = useMemo(() => {
    const n = 300;
    const pot = S.ELECTRODE_NAMES.map((e) => Array.from({ length: n }, (_, i) => S.eegPotential(pattern, e, t0 + (i / n) * sec, { eyes })));
    const out = S.ELECTRODE_NAMES.map((_, k) => {
      let s = 0;
      for (let i = 0; i < n; i++) {
        let avg = 0;
        for (let j = 0; j < pot.length; j++) avg += pot[j][i];
        avg /= pot.length;
        s += (pot[k][i] - avg) ** 2;
      }
      return Math.sqrt(s / n);
    });
    const mx = Math.max(1e-6, ...out);
    return out.map((v) => v / mx);
  }, [pattern, t0, sec, eyes]);
  return (
    <svg viewBox="-1.25 -1.25 2.5 2.6" className="mx-auto h-auto w-full max-w-[200px]" role="img" aria-label="Head map: shading shows where the activity on this page is largest">
      <circle cx={0} cy={0} r={1.1} fill="none" stroke="currentColor" strokeWidth={0.02} className="text-muted-foreground" />
      <path d="M -0.12 -1.09 L 0 -1.22 L 0.12 -1.09" fill="none" stroke="currentColor" strokeWidth={0.02} className="text-muted-foreground" />
      {S.ELECTRODE_NAMES.map((e, k) => {
        const [x, y] = S.ELECTRODES[e];
        return (
          <g key={e}>
            <circle cx={x} cy={-y} r={0.13} fill={`hsl(0 75% 52% / ${(0.08 + 0.85 * rms[k]).toFixed(2)})`} stroke="currentColor" strokeWidth={0.01} className="text-muted-foreground" />
            <text x={x} y={-y + 0.04} fontSize={0.1} textAnchor="middle" fill="currentColor" className="text-foreground">{e}</text>
          </g>
        );
      })}
      <text x={0} y={1.32} fontSize={0.11} textAnchor="middle" fill="currentColor" className="text-muted-foreground">nose up · left on left</text>
    </svg>
  );
}

function EegGenerator() {
  const [pattern, setPattern] = useState<S.EegPattern>('awake');
  const [montage, setMontage] = useState<'lb' | 'compact'>('lb');
  const [sens, setSens] = useState(7);
  const [speed, setSpeed] = useState(30);
  const [page, setPage] = useState(0);
  const [eyes, setEyes] = useState<S.Eyes>('opens');
  const meta = PAT[pattern];
  const sec = S.secondsPerPage(speed);
  const pages = Math.max(1, Math.ceil(S.PATTERN_LEN[pattern] / sec - 1e-9));
  const pg = Math.min(page, pages - 1);
  const pick = (p: S.EegPattern) => { setPattern(p); setPage(0); setSens(PAT[p].sens); };
  const t0 = pg * sec;
  const freqNow = pattern === 'seizure' ? S.seizureFreq(t0 + sec / 2) : 0;
  return (
    <Frame id="eeg-generator" title="EEG generator" sub="Deterministic, generated 10-20 EEG on a longitudinal bipolar montage. Negative is up. Change the pattern, montage, sensitivity and paper speed." src={['sz-ifcn2017', 'sz-acns2021']}>
      <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="EEG pattern">
        {PATTERNS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={pattern === p.id} onClick={() => pick(p.id)}
            className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', pattern === p.id ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{p.name.split(' (')[0]}</button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Segmented label="Montage" value={montage} onChange={setMontage} options={[{ v: 'lb', l: '18-ch banana' }, { v: 'compact', l: '8-ch temporal' }]} />
        <Segmented label="Sensitivity (µV/mm)" value={String(sens)} onChange={(v) => setSens(Number(v))} options={['5', '7', '10', '15', '20', '30'].map((v) => ({ v, l: v }))} />
        <Segmented label="Paper speed (mm/s)" value={String(speed)} onChange={(v) => { setSpeed(Number(v)); setPage(0); }} options={['15', '30', '60'].map((v) => ({ v, l: v }))} />
        {pattern === 'awake' ? (
          <Segmented label="Eyes" value={eyes} onChange={setEyes} options={[{ v: 'closed', l: 'Closed' }, { v: 'opens', l: 'Open at 5 s' }, { v: 'open', l: 'Open' }]} />
        ) : (
          <div className="text-sm">
            <div className="mb-1 font-medium">Page</div>
            <div className="flex items-center gap-1">
              <Button variant="outline" className="px-2" aria-label="Previous page" disabled={pg === 0} onClick={() => setPage(Math.max(0, pg - 1))}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="flex-1 text-center tabular-nums">{pg + 1} / {pages}</span>
              <Button variant="outline" className="px-2" aria-label="Next page" disabled={pg >= pages - 1} onClick={() => setPage(Math.min(pages - 1, pg + 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}
      </div>
      {pattern === 'awake' && pages > 1 && (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <Button variant="outline" className="px-2" aria-label="Previous page" disabled={pg === 0} onClick={() => setPage(Math.max(0, pg - 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="tabular-nums">Page {pg + 1} / {pages}</span>
          <Button variant="outline" className="px-2" aria-label="Next page" disabled={pg >= pages - 1} onClick={() => setPage(Math.min(pages - 1, pg + 1))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
      <div className="mt-3">
        <EegPage pattern={pattern} montage={montage} sens={sens} speed={speed} page={pg} eyes={eyes} marks={meta.marks} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {f1(sec)} s per page at {speed} mm/s · {sens} µV/mm · blue = left chains, red = right, grey = midline · old names T3/T4/T5/T6 = T7/T8/P7/P8.
        {pattern === 'seizure' && freqNow > 0 && <> · dominant frequency mid-page ≈ {f1(freqNow)} Hz</>}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="rounded-xl bg-muted/50 p-3 text-sm" aria-live="polite">
          <div className="font-semibold">{meta.name}</div>
          <div className="text-xs text-muted-foreground">ACNS / glossary term: {meta.acns}</div>
          <ul className="mt-2 list-disc space-y-1 pl-4">{meta.look.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="mt-2">{meta.means}</p>
          <Cite ids={meta.src} className="mt-2" />
        </div>
        <HeadMap pattern={pattern} t0={t0} sec={sec} eyes={eyes} />
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 2. Seizure classifier (ILAE 2025, with the 2017 term) */

const res = (tone: 'ok' | 'warn' | 'stop' | 'info', title: string, now: string, old: string, extra?: string) => ({
  tone, title, src: ['sz-ilae2025', 'sz-ilae2025guide'],
  body: <><p>{now}</p><p className="mt-1"><b>2017 term:</b> {old}</p>{extra && <p className="mt-1 text-muted-foreground">{extra}</p>}</>,
});
const CLASS_NODES: Record<string, TreeNode> = {
  start: { q: 'What do you know about how the seizure began?', help: 'Use the earliest sign, the EEG and imaging. "Onset" is no longer part of the class names (focal, generalized, unknown).', options: [
    { label: 'Started in one network (aura, focal motor sign, focal EEG or lesion)', next: 'focal' },
    { label: 'Bilateral networks from the start (generalized EEG, typical generalized semiology)', next: 'gen' },
    { label: 'Not known whether focal or generalized (unwitnessed onset, no EEG)', next: 'unk' },
    { label: 'Too little information to place it anywhere', result: res('info', 'Unclassified', 'Use "unclassified" when the information is insufficient or the features fit no other class.', 'Unclassified') },
  ] },
  focal: { q: 'Did it evolve into a bilateral tonic-clonic seizure?', options: [
    { label: 'Yes', result: res('stop', 'Focal-to-bilateral tonic-clonic seizure (FBTC)', 'A focal seizure that spreads to both hemispheres and becomes tonic-clonic. Consciousness is impaired. Record the focal start: it localizes, and it argues against a generalized epilepsy.', 'Focal to bilateral tonic-clonic seizure (1981: "secondarily generalized")') },
    { label: 'No', next: 'focal-c' },
  ] },
  'focal-c': { q: 'Consciousness during the seizure: were both awareness (recall) and responsiveness intact?', help: 'ILAE 2025 uses consciousness, defined by awareness AND responsiveness. If either is impaired, consciousness is impaired.', options: [
    { label: 'Both intact', result: res('ok', 'Focal preserved consciousness seizure (FPC)', 'Then add descriptors: with or without observable manifestations (a sensory aura or indescribable feeling is not observable; a jerking hand is).', 'Focal aware seizure (older: simple partial)') },
    { label: 'Either impaired', result: res('warn', 'Focal impaired consciousness seizure (FIC)', 'A seizure with impaired consciousness always counts as having observable manifestations. Add the semiology in time order in the expanded version (for example: epigastric aura → staring → oral automatisms).', 'Focal impaired awareness seizure (older: complex partial)') },
    { label: 'Cannot tell', result: res('info', 'Focal seizure (parent term)', 'When consciousness cannot be determined, classify under the parent term rather than guessing.', 'Focal onset seizure, awareness unknown') },
  ] },
  gen: { q: 'Which best describes it?', options: [
    { label: 'Brief stare with behavioural arrest', next: 'abs' },
    { label: 'Stiffening, then rhythmic jerking of all limbs', result: res('stop', 'Generalized tonic-clonic seizure (GTC)', 'A tonic phase of sustained muscle contraction, then a clonic phase. A myoclonic-tonic-clonic pattern (jerks before the GTC) suggests JME.', 'Generalized tonic-clonic seizure (motor onset)') },
    { label: 'Other motor pattern (jerks, stiffening, drops, spasms)', next: 'other' },
  ] },
  abs: { q: 'Which absence?', options: [
    { label: 'Abrupt on/off, seconds, 3 Hz spike-wave', result: res('warn', 'Typical absence seizure', 'Sudden onset, interruption of activity, blank stare; ends abruptly. EEG: 2.5-4 Hz generalized spike-wave. "Nonmotor" is no longer part of the absence name.', 'Generalized nonmotor (absence) seizure, typical') },
    { label: 'Gradual on/off, tone changes, slower spike-wave', result: res('warn', 'Atypical absence seizure', 'Impaired consciousness with less abrupt onset and offset; often with changes in tone. Seen in developmental and epileptic encephalopathies such as Lennox-Gastaut syndrome.', 'Generalized nonmotor (absence) seizure, atypical') },
    { label: 'Rhythmic 3 Hz jerks of the arms', result: res('warn', 'Myoclonic absence seizure', 'An absence with abrupt onset and offset accompanied by rhythmic 3 Hz jerks of the upper limbs.', 'Generalized absence seizure, myoclonic absence') },
    { label: 'Eyelid jerking, often on eye closure', result: res('warn', 'Eyelid myoclonia (with or without absence)', 'Brief, repetitive, often rhythmic 3-6 Hz myoclonic jerks of the eyelids, typically triggered by eye closure or light.', 'Eyelid myoclonia') },
  ] },
  other: { q: 'Which motor pattern?', options: [
    { label: 'Single brief jerk(s)', result: res('warn', 'Generalized myoclonic seizure', 'Bilateral but may predominate on one side. Typical of JME (on waking).', 'Generalized motor myoclonic') },
    { label: 'Regular repetitive jerks at low frequency', result: res('warn', 'Generalized clonic seizure', 'Regular, repetitive myoclonic jerks at a relatively low frequency, without a tonic phase.', 'Generalized motor clonic') },
    { label: 'Brief lapse of tone (<500 ms), not a drop', result: res('warn', 'Generalized negative myoclonic seizure', 'New in 2025 as a seizure type: a brief interruption of muscle tone (<500 ms) causing a sudden lapse in posture or movement.', 'Not a separate type in 2017') },
    { label: 'Axial flexion/extension clusters (≤2 s each)', result: res('stop', 'Generalized epileptic spasms', 'Brief contractions of axial and proximal muscles, each typically ≤2 s, often in clusters on waking. Urgent: delays to spasm-specific treatment worsen development. A focal spasm is a descriptor of a focal seizure.', 'Generalized (or focal) epileptic spasms') },
    { label: 'Sustained stiffening', result: res('warn', 'Generalized tonic seizure', 'Sustained contraction causing stiffness, usually in extension; common in sleep in Lennox-Gastaut syndrome.', 'Generalized motor tonic') },
    { label: 'Sudden drop from loss of tone', result: res('warn', 'Generalized atonic seizure', 'Sudden loss or decrease of tone without a preceding myoclonic or tonic event.', 'Generalized motor atonic') },
    { label: 'Jerk then drop', result: res('warn', 'Generalized myoclonic-atonic seizure', 'A brief proximal myoclonic jerk, often with a slight vocalization, then atonia. Hallmark of epilepsy with myoclonic-atonic seizures.', 'Generalized motor myoclonic-atonic') },
  ] },
  unk: { q: 'Was it a bilateral tonic-clonic seizure?', options: [
    { label: 'Yes', result: res('stop', 'Bilateral tonic-clonic seizure, unknown whether focal or generalized (BTC)', 'The usual label for an unwitnessed convulsion before EEG and MRI. Reclassify when the onset becomes clear.', 'Unknown onset tonic-clonic seizure') },
    { label: 'No: consciousness preserved', result: res('info', 'Seizure of unknown origin, preserved consciousness', 'Classified by consciousness, as for focal seizures.', 'Unknown onset (awareness not part of 2017 unknown class)') },
    { label: 'No: consciousness impaired', result: res('info', 'Seizure of unknown origin, impaired consciousness', 'Classified by consciousness, as for focal seizures.', 'Unknown onset seizure') },
    { label: 'No: consciousness undetermined', result: res('info', 'Seizure of unknown origin (parent term)', 'Parent term when consciousness cannot be judged.', 'Unknown onset seizure') },
  ] },
};
function SeizureClassifier() {
  return <Tree id="seizure-classifier" title="Classify a seizure (ILAE 2025)" sub="Four classes, consciousness as a classifier, 2017 equivalent shown with each result." src={['sz-ilae2025', 'sz-ilae2025guide']} start="start" nodes={CLASS_NODES} />;
}

/* ═══════════════════════════ 3. Seizure vs syncope vs functional seizure */
const SYNC_ITEMS: SortItem[] = [
  { text: 'Eyes closed throughout a 6-minute event with side-to-side head movements', bucket: 'fs', why: 'Closed eyes, long duration and side-to-side head or body movement are video-EEG-supported signs of functional (psychogenic nonepileptic) seizures.' },
  { text: 'Lateral tongue bite found after the event, with confusion for 20 minutes', bucket: 'es', why: 'A lateral tongue bite and postictal confusion favour an epileptic seizure (historical criteria; absence of postictal confusion favours functional seizures).' },
  { text: 'Felt hot and sweaty after standing in a queue, greyed-out vision, then fell; a few irregular jerks for 10 s', bucket: 'sy', why: 'Prodrome (diaphoresis, greying of vision, prolonged standing) then brief loss of consciousness. Myoclonic jerks occur in about 90% of induced syncope (multifocal and arrhythmic), so jerks do not prove a seizure.' },
  { text: 'Pelvic thrusting and asynchronous limb movements that wax and wane', bucket: 'fs', why: 'Asynchronous movements, pelvic thrusting and a fluctuating course are signs that distinguish functional seizures from epileptic seizures.' },
  { text: 'Loud stertorous breathing after a convulsion', bucket: 'es', why: 'Postictal stertorous breathing distinguishes generalized tonic-clonic seizures from convulsive functional seizures.' },
  { text: 'Unresponsive for 12 seconds, eyes open and rolled up, rapid full recovery', bucket: 'sy', why: 'Induced syncope lasted 12 ± 4 s; eyes stayed open with upward deviation; recovery is quick without prolonged confusion.' },
  { text: 'Crying during the event and can recall what was said during it', bucket: 'fs', why: 'Ictal crying and memory recall of a seemingly unresponsive event favour functional seizures.' },
  { text: 'Head turns forcibly to one side, then stiffening and rhythmic jerking of all limbs for 90 s', bucket: 'es', why: 'Forced head version then a tonic phase and clonic phase is the semiology of a focal-to-bilateral tonic-clonic seizure.' },
  { text: 'Event during exertion with palpitations just before collapse', bucket: 'sy', why: 'Exertional collapse with palpitations points to cardiac (arrhythmic or structural) syncope: urgent ECG and cardiac work-up.' },
  { text: 'Event "from sleep" while the EEG shows waking rhythms just before', bucket: 'fs', why: 'Apparent sleep with EEG-verified wakefulness at onset is a supported sign of functional seizures.' },
  { text: 'Déjà vu and a rising epigastric feeling, then staring and lip smacking', bucket: 'es', why: 'An epigastric aura and déjà vu followed by oral automatisms is classic for a focal impaired consciousness seizure of mesial temporal origin.' },
  { text: 'Fainted while having blood drawn, pale and clammy', bucket: 'sy', why: 'A trigger (pain, blood), pallor and diaphoresis are typical of reflex (vasovagal) syncope.' },
];
function SyncopeVsSeizure() {
  return <Sorter id="syncope-vs-seizure" title="Seizure, syncope or functional seizure?" sub="Sort each witnessed feature. No single sign decides; video-EEG is the reference test for functional seizures." src={['sz-avbersek2010', 'sz-lempert1994', 'sz-sheldon2002']}
    buckets={[{ id: 'es', label: 'Epileptic seizure', hue: 0 }, { id: 'sy', label: 'Syncope', hue: 210 }, { id: 'fs', label: 'Functional seizure', hue: 280, hint: 'psychogenic nonepileptic' }]} items={SYNC_ITEMS} />;
}

/* ═══════════════════════════ 4. Provoked (acute symptomatic) seizure check */
type Insult = 'none' | 'stroke' | 'tbi' | 'anoxia' | 'surgery';
const PROVOKED_PRESETS: { label: string; v: { glu: number; na: number; ca: number; mg: number; bun: number; cr: number; etoh: boolean; etohH: number; insult: Insult; days: number; sdh: boolean; cns: boolean; tox: boolean } }[] = [
  { label: 'Marathon runner, Na 112', v: { glu: 95, na: 112, ca: 9.2, mg: 2, bun: 14, cr: 0.9, etoh: false, etohH: 24, insult: 'none', days: 3, sdh: false, cns: false, tox: false } },
  { label: 'Stopped drinking 30 h ago', v: { glu: 110, na: 136, ca: 9, mg: 1.6, bun: 10, cr: 0.8, etoh: true, etohH: 30, insult: 'none', days: 3, sdh: false, cns: false, tox: false } },
  { label: 'Stroke 4 months ago', v: { glu: 102, na: 139, ca: 9.4, mg: 2, bun: 18, cr: 1, etoh: false, etohH: 24, insult: 'stroke', days: 120, sdh: false, cns: false, tox: false } },
  { label: 'Insulin overdose', v: { glu: 28, na: 138, ca: 9.4, mg: 2, bun: 15, cr: 0.9, etoh: false, etohH: 24, insult: 'none', days: 3, sdh: false, cns: false, tox: false } },
];
function ProvokedCheck() {
  const [v, setV] = useState(PROVOKED_PRESETS[0].v);
  const set = <K extends keyof typeof v>(k: K, x: (typeof v)[K]) => setV((o) => ({ ...o, [k]: x }));
  const trig = S.provokedCheck({ glucose: v.glu, sodium: v.na, calcium: v.ca, magnesium: v.mg, bun: v.bun, creatinine: v.cr, alcoholHours: v.etoh ? v.etohH : null, insult: v.insult, insultDays: v.days, sdhNew: v.sdh, cnsInfection: v.cns, intoxication: v.tox });
  const remote = v.insult !== 'none' && v.days > 7;
  return (
    <Frame id="provoked-check" title="Provoked or unprovoked?" sub="ILAE acute symptomatic seizure criteria (Beghi 2010): a seizure at the time of a systemic insult or within 1 week of an acute brain insult." src={['sz-beghi2010', 'sz-sutton2020']}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PROVOKED_PRESETS.map((p) => <Button key={p.label} variant="soft" className="px-2.5 py-1 text-xs" onClick={() => setV(p.v)}>{p.label}</Button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <NumBox label="Glucose" unit="mg/dL" value={v.glu} min={5} max={1500} onChange={(x) => set('glu', x)} />
        <NumBox label="Sodium" unit="mmol/L" value={v.na} min={90} max={180} onChange={(x) => set('na', x)} />
        <NumBox label="Total calcium" unit="mg/dL" value={v.ca} min={2} max={16} step={0.1} onChange={(x) => set('ca', x)} />
        <NumBox label="Magnesium" unit="mg/dL" value={v.mg} min={0.2} max={6} step={0.1} onChange={(x) => set('mg', x)} />
        <NumBox label="BUN" unit="mg/dL" value={v.bun} min={1} max={300} onChange={(x) => set('bun', x)} />
        <NumBox label="Creatinine" unit="mg/dL" value={v.cr} min={0.1} max={25} step={0.1} onChange={(x) => set('cr', x)} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Toggle label="Recent heavy drinking stopped" on={v.etoh} onChange={(x) => set('etoh', x)} />
          {v.etoh && <Slider label="Hours since the last drink" value={v.etohH} min={0} max={96} unit=" h" onChange={(x) => set('etohH', x)} />}
          <Toggle label="Subdural hematoma just found" on={v.sdh} onChange={(x) => set('sdh', x)} />
          <Toggle label="Active meningitis or encephalitis" on={v.cns} onChange={(x) => set('cns', x)} />
          <Toggle label="Intoxication or epileptogenic drug" hint="e.g. bupropion overdose, cocaine" on={v.tox} onChange={(x) => set('tox', x)} />
        </div>
        <div className="space-y-2">
          <Segmented label="Brain insult" value={v.insult} onChange={(x) => set('insult', x)} options={[{ v: 'none', l: 'None' }, { v: 'stroke', l: 'Stroke' }, { v: 'tbi', l: 'TBI' }, { v: 'anoxia', l: 'Anoxia' }, { v: 'surgery', l: 'Surgery' }]} />
          {v.insult !== 'none' && <Slider label="Days since the insult" value={v.days} min={0} max={365} unit=" d" onChange={(x) => set('days', x)} hint="Acute symptomatic window: within 7 days" />}
        </div>
      </div>
      <div className="mt-3">
        {trig.length ? (
          <Verdict tone="warn" title={`Acute symptomatic (provoked): ${trig.length} criterion${trig.length > 1 ? 'a' : ''} met`}>
            <ul className="list-disc pl-4">{trig.map((t) => <li key={t.key}><b>{t.label}:</b> {t.detail}</li>)}</ul>
            <p className="mt-1">Treat the cause. A provoked seizure does not count toward epilepsy, and long-term ASM is usually not needed once the cause is corrected.</p>
          </Verdict>
        ) : (
          <Verdict tone={remote ? 'stop' : 'info'} title={remote ? 'Unprovoked (remote symptomatic)' : 'Unprovoked: no acute symptomatic criterion met'}>
            {remote
              ? <>A seizure more than 7 days after a brain insult is unprovoked: the injury left an enduring tendency to seizures. One such seizure with recurrence risk ≥60% over 10 years can meet the ILAE practical definition of epilepsy.</>
              : <>Work up as a first unprovoked seizure: EEG and MRI (AAN 2007), recurrence counselling (21-45% over 2 years, AAN/AES 2015).</>}
          </Verdict>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Cut-offs: glucose &lt;36 or &gt;450 mg/dL, sodium ≤115 mmol/L, calcium &lt;5.0 mg/dL, magnesium &lt;0.8 mg/dL, BUN &gt;100 mg/dL, creatinine &gt;10 mg/dL, within 24 h of the seizure. Beghi's original table was not readable here; values are as tabulated by Sutton 2020.</p>
        <Cite ids={['sz-beghi2010', 'sz-sutton2020', 'sz-ilae2014def', 'sz-aan2015']} className="mt-1" />
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 5. Status epilepticus clock (AES 2016 phases over the ILAE t1/t2 figure) */
type LogItem = { t: number; text: string; warn?: string };
const PHASE_META: Record<S.SePhase, { label: string; range: string; color: string }> = {
  stabilize: { label: 'Stabilization', range: '0-5 min', color: BLUE },
  initial: { label: 'Initial therapy: benzodiazepine', range: '5-20 min', color: GREEN },
  second: { label: 'Second therapy', range: '20-40 min', color: AMBER },
  third: { label: 'Third therapy: refractory', range: '40-60 min and beyond', color: RED },
};
function useClock() {
  const [min, setMin] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(10);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!running || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (ts: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) {
        const dt = Math.min(250, ts - last.current);
        setMin((m) => Math.min(90, m + (dt / 60000) * speed));
      }
      last.current = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [running, speed]);
  useEffect(() => { if (min >= 90) setRunning(false); }, [min]);
  return { min, setMin, running, setRunning, speed, setSpeed };
}
function StatusClock() {
  const c = useClock();
  const [wt, setWt] = useState(70);
  const [age, setAge] = useState(40);
  const [iv, setIv] = useState(true);
  const [atRisk, setAtRisk] = useState(true);
  const [log, setLog] = useState<LogItem[]>([]);
  const [benzoGiven, setBenzoGiven] = useState(0);
  const [given, setGiven] = useState(4);
  const [second, setSecond] = useState<S.SecondKey>('levetiracetam');
  const [stopped, setStopped] = useState(false);
  const child = age < 18;
  const phase = S.sePhase(c.min);
  const benzoKey: S.BenzoKey = iv ? 'lorazepam-iv' : 'midazolam-im';
  const bz = S.benzoDose(benzoKey, wt, age);
  const sd = S.secondDose(second, wt, child);
  const frac = S.doseFraction(given, bz.mg);
  const benzoName = iv ? 'IV lorazepam' : 'IM midazolam';
  const add = (text: string, warn?: string) => setLog((l) => [...l, { t: c.min, text, warn }]);
  const reset = () => { c.setRunning(false); c.setMin(0); setLog([]); setBenzoGiven(0); setStopped(false); setGiven(bz.mg); };
  const giveBenzo = () => {
    const under = frac < 0.9;
    add(`${benzoName} ${f1(given)} mg (protocol ${f1(bz.mg)} mg)`, under ? `Underdosed: ${Math.round(frac * 100)}% of the protocol dose. Most real-world benzodiazepine doses are too low (76% in SENSE); give the full weight-based dose.` : undefined);
    setBenzoGiven((n) => n + 1);
  };
  const glucoseLine = child
    ? (age >= 2 ? 'If glucose <60 mg/dL: D25W 2 mL/kg IV' : 'If glucose <60 mg/dL: D12.5W 4 mL/kg IV')
    : `If glucose <60 mg/dL: ${atRisk ? 'thiamine 100 mg IV first, then ' : 'thiamine 100 mg IV then '}D50W 50 mL IV`;
  const todo: Record<S.SePhase, ReactNode> = {
    stabilize: <ul className="list-disc space-y-0.5 pl-4"><li>Airway, breathing, circulation; oxygen; cardiac monitor and pulse oximetry</li><li>Time the seizure from its start; IV access</li><li>Fingerstick glucose. {glucoseLine}</li><li>Labs: electrolytes, calcium, magnesium, blood count, toxicology, ASM levels</li></ul>,
    initial: <ul className="list-disc space-y-0.5 pl-4"><li>Give a full-dose benzodiazepine now: <b>{benzoName} {f1(bz.mg)} mg</b> ({bz.perKg ?? bz.note}{bz.capped ? `, capped at ${bz.cap} mg` : ''})</li><li>{iv ? 'IV lorazepam or diazepam may be repeated once at full dose if still seizing (NICE: 5-10 min after the first).' : 'IM midazolam is a single dose; superior to IV lorazepam when there is no IV access (Level A).'}</li><li>No IV and no IM option: intranasal or buccal midazolam, or rectal diazepam</li></ul>,
    second: <ul className="list-disc space-y-0.5 pl-4"><li>Benzodiazepine-refractory (established) status: load one of fosphenytoin, valproate or levetiracetam. ESETT: each stops it in about half.</li><li>Chosen: <b>{second} {sd.mg} {sd.unit}</b> ({sd.perKg} {sd.unit === 'mg PE' ? 'mg PE/kg' : 'mg/kg'}{sd.capped ? `, capped at ${sd.cap}` : ''}), at least {f1(sd.minInfusionMin)} min infusion · {sd.rateNote}</li><li>Phenobarbital 15 mg/kg if none of the three is available</li></ul>,
    third: <ul className="list-disc space-y-0.5 pl-4"><li>Refractory status: repeat second-line therapy or start an anesthetic infusion (midazolam, propofol, pentobarbital or thiopental)</li><li>Intubate, ICU, continuous EEG to titrate (seizure suppression or burst-suppression) and to detect nonconvulsive seizures</li><li>Search hard for the cause; still seizing ≥24 h after anesthesia started = super-refractory</li></ul>,
  };
  const t1 = 5, t2 = 30;
  return (
    <Frame id="status-clock" title="Status epilepticus clock" sub="A running seizure clock over the ILAE t1/t2 figure. The panel moves through the AES 2016 phases and computes each drug from weight." src={['sz-aes2016', 'sz-aes-chart', 'sz-trinka2015', 'sz-esett2019']}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Slider label="Weight" value={wt} min={3} max={150} unit=" kg" onChange={(v) => { setWt(v); setGiven(S.benzoDose(benzoKey, v, age).mg); }} />
        <Slider label="Age" value={age} min={0} max={95} unit=" y" onChange={(v) => setAge(v)} hint={child ? 'Child: pediatric glucose and fosphenytoin rate' : 'Adult'} />
        <Toggle label="IV access" on={iv} onChange={(v) => { setIv(v); setGiven(S.benzoDose(v ? 'lorazepam-iv' : 'midazolam-im', wt, age).mg); }} />
        <Toggle label="Thiamine risk" hint="Alcohol use, malnutrition" on={atRisk} onChange={setAtRisk} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={() => { if (stopped) return; c.setRunning(!c.running); }} aria-label={c.running ? 'Pause clock' : 'Start clock'} disabled={stopped}>{c.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{c.running ? 'Pause' : 'Start'}</Button>
        <Segmented value={String(c.speed)} onChange={(v) => c.setSpeed(Number(v))} options={[{ v: '1', l: '1×' }, { v: '10', l: '10×' }, { v: '60', l: '60×' }]} />
        {[2, 7, 22, 45].map((m) => <Button key={m} variant="outline" className="px-2.5 py-1 text-xs" onClick={() => c.setMin(m)}>Jump to {m} min</Button>)}
        <Button variant="ghost" onClick={reset} aria-label="Reset"><RotateCcw className="h-4 w-4" /> Reset</Button>
      </div>
      <div className="mt-3 min-w-0">
        <svg viewBox="0 0 360 74" className="h-auto w-full" role="img" aria-label={`Seizure clock at ${f1(c.min)} minutes, phase ${PHASE_META[phase].label}`}>
          {(['stabilize', 'initial', 'second', 'third'] as S.SePhase[]).map((p, k) => {
            const a = [0, 5, 20, 40][k], b = [5, 20, 40, 60][k];
            const x = 10 + (a / 60) * 340, w = ((b - a) / 60) * 340;
            return (
              <g key={p}>
                <rect x={x} y={18} width={w} height={18} fill={PHASE_META[p].color} opacity={phase === p ? 0.45 : 0.15} />
                <text x={x + w / 2} y={30} fontSize={6.5} textAnchor="middle" fill="currentColor" className="text-foreground">{['Stabilize', 'Benzo', 'Second line', 'Refractory'][k]}</text>
              </g>
            );
          })}
          {[t1, t2].map((t, k) => (
            <g key={t}>
              <line x1={10 + (t / 60) * 340} x2={10 + (t / 60) * 340} y1={8} y2={44} stroke={k ? RED : AMBER} strokeWidth={1} strokeDasharray="2 1.5" />
              <text x={10 + (t / 60) * 340} y={7} fontSize={6} textAnchor="middle" fill={k ? RED : AMBER}>{k ? 't2 30 min' : 't1 5 min'}</text>
            </g>
          ))}
          {log.map((l, i) => <circle key={i} cx={10 + (Math.min(l.t, 60) / 60) * 340} cy={40} r={2.2} fill={l.warn ? RED : GREEN} />)}
          <g className="text-muted-foreground">
            {[0, 10, 20, 30, 40, 50, 60].map((m) => <text key={m} x={10 + (m / 60) * 340} y={54} fontSize={6} textAnchor="middle" fill="currentColor">{m}</text>)}
            <text x={185} y={66} fontSize={6} textAnchor="middle" fill="currentColor">minutes since seizure onset (tonic-clonic)</text>
          </g>
          <line x1={10 + (Math.min(c.min, 60) / 60) * 340} x2={10 + (Math.min(c.min, 60) / 60) * 340} y1={14} y2={46} stroke="currentColor" strokeWidth={1.6} className="text-foreground" />
        </svg>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Stat label="Seizure time" value={`${Math.floor(c.min)}:${String(Math.floor((c.min % 1) * 60)).padStart(2, '0')}`} tone={c.min >= t2 ? RED : c.min >= t1 ? AMBER : undefined} />
        <Stat label="Phase" value={<span className="text-base">{PHASE_META[phase].label}</span>} tone={PHASE_META[phase].color} />
        <Stat label="Benzodiazepine doses" value={benzoGiven} tone={benzoGiven >= 2 ? AMBER : undefined} />
      </div>
      <div className="mt-3 rounded-xl border p-3 text-sm" aria-live="polite">
        <div className="mb-1 font-semibold" style={{ color: PHASE_META[phase].color }}>{stopped ? 'Seizure stopped' : `Now (${PHASE_META[phase].range}): ${PHASE_META[phase].label}`}</div>
        {stopped ? <p>Watch for return to baseline. If consciousness does not recover as expected, get EEG to look for nonconvulsive status. Start or adjust maintenance ASM, and treat the cause.</p> : todo[phase]}
        {c.min >= t2 && !stopped && <p className="mt-2 text-rose-600 dark:text-rose-300">Past t2 (30 min): ongoing tonic-clonic activity now carries risk of long-term consequences (neuronal injury, network change).</p>}
      </div>
      {!stopped && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-muted/50 p-3">
            <div className="mb-2 text-sm font-semibold">Give the benzodiazepine</div>
            <NumBox label={`${benzoName} dose given`} unit="mg" value={given} min={0} max={40} step={0.5} onChange={setGiven} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button disabled={phase === 'stabilize' || (iv ? benzoGiven >= 2 : benzoGiven >= 1)} onClick={giveBenzo}>Give {f1(given)} mg</Button>
              {frac < 0.9 && <span className="text-xs text-rose-600 dark:text-rose-300">{Math.round(frac * 100)}% of the protocol dose</span>}
            </div>
            {phase === 'stabilize' && <p className="mt-1 text-xs text-muted-foreground">AES gives the benzodiazepine at 5 min (in the clinic or ambulance, do not wait if the seizure is clearly continuing).</p>}
          </div>
          <div className="rounded-xl bg-muted/50 p-3">
            <div className="mb-2 text-sm font-semibold">Second-line load</div>
            <Segmented value={second} onChange={setSecond} options={[{ v: 'levetiracetam', l: 'LEV' }, { v: 'fosphenytoin', l: 'fPHT' }, { v: 'valproate', l: 'VPA' }, { v: 'phenobarbital', l: 'PB' }]} />
            <p className="mt-2 text-sm"><b>{sd.mg} {sd.unit}</b> over ≥{f1(sd.minInfusionMin)} min</p>
            <Button className="mt-2" disabled={phase === 'stabilize' || phase === 'initial'} onClick={() => add(`${second} ${sd.mg} ${sd.unit}`)}>Give load</Button>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" disabled={stopped} onClick={() => { setStopped(true); c.setRunning(false); add('Seizure stopped'); }}><Square className="h-4 w-4" /> Seizure stopped</Button>
      </div>
      {log.length > 0 && (
        <ol className="mt-3 space-y-1 text-sm">
          {log.map((l, i) => (
            <li key={i} className={cn('rounded-lg px-2 py-1', l.warn ? 'bg-rose-500/10' : 'bg-emerald-500/10')}>
              <span className="tabular-nums text-muted-foreground">{f1(l.t)} min · </span>{l.text}
              {l.warn && <div className="text-xs text-rose-700 dark:text-rose-300">{l.warn}</div>}
            </li>
          ))}
        </ol>
      )}
      <Cite ids={['sz-aes2016', 'sz-aes-chart', 'sz-nice-ng217', 'sz-punia2025', 'sz-shorvon2011']} className="mt-2" />
    </Frame>
  );
}

/* ═══════════════════════════ 6. ILAE t1/t2 figure */
const T12 = [
  { id: 'tc', name: 'Tonic-clonic', t1: 5, t2: 30 as number | null },
  { id: 'fic', name: 'Focal with impaired consciousness', t1: 10, t2: 60 as number | null },
  { id: 'abs', name: 'Absence', t1: 15, t2: null as number | null },
];
function T1T2Figure() {
  const [dur, setDur] = useState(12);
  const [sel, setSel] = useState('tc');
  const row = T12.find((r) => r.id === sel) ?? T12[0];
  const X = (m: number) => 120 + (S.clamp(m, 0, 90) / 90) * 230;
  const verdict = dur < row.t1
    ? { tone: 'info' as const, title: `Below t1 (${row.t1} min): a prolonged seizure, not yet status`, body: 'Prepare treatment; most seizures stop on their own before t1.' }
    : row.t2 !== null && dur >= row.t2
      ? { tone: 'stop' as const, title: `Past t2 (${row.t2} min): risk of long-term consequences`, body: 'Neuronal death, injury and altered networks become likely with continued seizure activity.' }
      : { tone: 'warn' as const, title: `Status epilepticus (past t1 = ${row.t1} min)`, body: row.t2 === null ? 'For absence status, t2 is unknown: no long-term consequence time has been established.' : 'Treat now: t1 is when emergency treatment should start.' };
  return (
    <Frame id="t1t2-figure" title="The two time points of status epilepticus (ILAE 2015)" sub="t1: when a seizure becomes 'continuous seizure activity' and treatment must start. t2: when long-term consequences become likely." src={['sz-trinka2015', 'sz-trinka-table']}>
      <Segmented label="Type" value={sel} onChange={setSel} options={T12.map((r) => ({ v: r.id, l: r.name.split(' with')[0] }))} />
      <div className="mt-2"><Slider label="Seizure duration" value={dur} min={0} max={90} unit=" min" onChange={setDur} /></div>
      <svg viewBox="0 0 360 120" className="mt-2 h-auto w-full" role="img" aria-label="t1 and t2 for three types of status epilepticus">
        {T12.map((r, i) => {
          const y = 14 + i * 30;
          const on = r.id === sel;
          return (
            <g key={r.id} opacity={on ? 1 : 0.45}>
              <text x={4} y={y + 10} fontSize={7} fill="currentColor" className="text-foreground">{r.name}</text>
              <rect x={X(0)} y={y + 2} width={X(r.t1) - X(0)} height={12} fill={BLUE} opacity={0.18} />
              <rect x={X(r.t1)} y={y + 2} width={(r.t2 === null ? X(90) : X(r.t2)) - X(r.t1)} height={12} fill={AMBER} opacity={0.3} />
              {r.t2 !== null ? <rect x={X(r.t2)} y={y + 2} width={X(90) - X(r.t2)} height={12} fill={RED} opacity={0.3} /> : <text x={X(r.t1) + 40} y={y + 11} fontSize={6.5} fill="currentColor" className="text-muted-foreground">t2 unknown</text>}
              <text x={X(r.t1)} y={y + 1} fontSize={6} textAnchor="middle" fill={AMBER}>t1 {r.t1}′</text>
              {r.t2 !== null && <text x={X(r.t2)} y={y + 1} fontSize={6} textAnchor="middle" fill={RED}>t2 {r.t2 >= 60 ? '>60' : r.t2}′</text>}
            </g>
          );
        })}
        <line x1={X(dur)} x2={X(dur)} y1={10} y2={102} stroke="currentColor" strokeWidth={1.4} className="text-foreground" />
        <g className="text-muted-foreground">{[0, 15, 30, 45, 60, 75, 90].map((m) => <text key={m} x={X(m)} y={112} fontSize={6} textAnchor="middle" fill="currentColor">{m}</text>)}</g>
      </svg>
      <Verdict tone={verdict.tone} title={verdict.title}>{verdict.body}</Verdict>
      <p className="mt-2 text-xs text-muted-foreground">Absence status t1 is given as 10-15 min in the ILAE report; secondary tables show 15 min. Focal status t2 is &gt;60 min. These are best estimates, based on animal and clinical data, not sharp biological limits.</p>
    </Frame>
  );
}

/* ═══════════════════════════ 7. ESETT second-line comparison */
const ESETT = {
  all: { lev: [47, 39, 55], fos: [45, 36, 54], vpa: [46, 38, 55] },
  child: { lev: [52, 41, 62], fos: [49, 38, 61], vpa: [52, 41, 63] },
  adult: { lev: [44, 33, 55], fos: [46, 34, 59], vpa: [46, 34, 58] },
  older: { lev: [37, 19, 59], fos: [35, 17, 59], vpa: [47, 25, 70] },
} as const;
const AE = [
  { k: 'Life-threatening hypotension', lev: 0.7, fos: 3.2, vpa: 1.6 },
  { k: 'Intubation within 60 min', lev: 20.0, fos: 26.4, vpa: 16.8 },
  { k: 'Death', lev: 4.7, fos: 2.4, vpa: 1.6 },
];
const DRUG3 = [
  { k: 'lev' as const, key: 'levetiracetam' as S.SecondKey, name: 'Levetiracetam', col: BLUE, cautions: ['Few interactions; no cardiac monitoring needed for the load', 'Renally cleared: reduce maintenance (not the load) in kidney failure', 'Behavioural effects (irritability) in maintenance'] },
  { k: 'fos' as const, key: 'fosphenytoin' as S.SecondKey, name: 'Fosphenytoin', col: AMBER, cautions: ['Boxed warning: hypotension and arrhythmia with fast infusion; max 150 mg PE/min (child 2 mg PE/kg/min or 150, whichever slower)', 'Contraindicated: sinus bradycardia, SA block, 2nd/3rd-degree AV block, Adams-Stokes', 'Consider avoiding if HLA-B*15:02 positive'] },
  { k: 'vpa' as const, key: 'valproate' as S.SecondKey, name: 'Valproate', col: GREEN, cautions: ['Contraindicated: liver disease, POLG mitochondrial disease, urea cycle disorders', 'Avoid in pregnancy and people who can become pregnant if another drug will do', 'Carbapenems drop valproate levels; check ammonia if drowsy'] },
];
function SecondLineCompare() {
  const [grp, setGrp] = useState<keyof typeof ESETT>('all');
  const [wt, setWt] = useState(70);
  const d = ESETT[grp];
  return (
    <Frame id="second-line-compare" title="Second-line drugs: ESETT side by side" sub="Benzodiazepine-refractory convulsive status: clinical seizure cessation with improved consciousness at 60 min, no rescue drug." src={['sz-esett2019', 'sz-esett2020', 'sz-fos-label', 'sz-vpa-label']}>
      <Segmented label="Age group" value={grp} onChange={setGrp} options={[{ v: 'all', l: 'All (NEJM 2019)' }, { v: 'child', l: '<18 y' }, { v: 'adult', l: '18-65 y' }, { v: 'older', l: '>65 y' }]} />
      <Plot w={360} h={190} x={[0, 3]} y={[0, 80]} yTicks={[0, 20, 40, 60, 80]} yLabel="% success" title="ESETT success with 95% credible intervals">
        {(sx, sy) => DRUG3.map((g, i) => {
          const [m, lo, hi] = d[g.k];
          const cx = sx(i + 0.5);
          return (
            <g key={g.k}>
              <rect x={cx - 26} y={sy(m)} width={52} height={sy(0) - sy(m)} fill={g.col} opacity={0.6} />
              <line x1={cx} x2={cx} y1={sy(lo)} y2={sy(hi)} stroke="currentColor" strokeWidth={1.4} className="text-foreground" />
              <line x1={cx - 6} x2={cx + 6} y1={sy(lo)} y2={sy(lo)} stroke="currentColor" className="text-foreground" />
              <line x1={cx - 6} x2={cx + 6} y1={sy(hi)} y2={sy(hi)} stroke="currentColor" className="text-foreground" />
              <text x={cx} y={sy(m) - 4} fontSize={10} textAnchor="middle" fill="currentColor" className="text-foreground">{m}%</text>
              <text x={cx} y={sy(0) + 12} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{g.name}</text>
            </g>
          );
        })}
      </Plot>
      <div className="min-w-0 overflow-x-auto">
        <table className="mt-2 w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Safety (all ages)</th>{DRUG3.map((g) => <th key={g.k} className="px-2">{g.name.slice(0, 4)}</th>)}</tr></thead>
          <tbody>{AE.map((a) => <tr key={a.k} className="border-t"><td className="py-1">{a.k}</td><td className="px-2 tabular-nums">{a.lev}%</td><td className="px-2 tabular-nums">{a.fos}%</td><td className="px-2 tabular-nums">{a.vpa}%</td></tr>)}</tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">No difference reached significance. 10% of enrolled patients turned out to have functional (psychogenic) seizures.</p>
      <div className="mt-3"><Slider label="Weight" value={wt} min={5} max={150} unit=" kg" onChange={setWt} /></div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {DRUG3.map((g) => {
          const sd = S.secondDose(g.key, wt, false);
          return (
            <div key={g.k} className="rounded-xl border p-3 text-sm" style={{ borderColor: g.col }}>
              <div className="font-semibold" style={{ color: g.col }}>{g.name}</div>
              <div className="text-lg font-bold tabular-nums">{sd.mg} {sd.unit}</div>
              <div className="text-xs text-muted-foreground">{sd.perKg} {sd.unit === 'mg PE' ? 'mg PE/kg' : 'mg/kg'}, max {sd.cap}{sd.capped ? ' (cap reached)' : ''} · ≥{f1(sd.minInfusionMin)} min</div>
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs">{g.cautions.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The equal efficacy holds only at full loading doses (20 mg PE/kg, 40 mg/kg, 60 mg/kg). Pediatric trials (ConSEPT, EcLiPSE) found levetiracetam 40 mg/kg and phenytoin 20 mg/kg similar (50% vs 60%; 70% vs 64%).</p>
      <Cite ids={['sz-consept2019', 'sz-eclipse2019', 'sz-punia2025']} className="mt-1" />
    </Frame>
  );
}

/* ═══════════════════════════ 8. Benzodiazepine dose by route and weight */
const BENZO_ROWS: { k: S.BenzoKey; name: string; route: string }[] = [
  { k: 'lorazepam-iv', name: 'Lorazepam', route: 'IV' },
  { k: 'diazepam-iv', name: 'Diazepam', route: 'IV' },
  { k: 'midazolam-im', name: 'Midazolam', route: 'IM' },
  { k: 'midazolam-in', name: 'Midazolam', route: 'Intranasal' },
  { k: 'midazolam-buccal', name: 'Midazolam', route: 'Buccal' },
  { k: 'diazepam-pr', name: 'Diazepam', route: 'Rectal' },
  { k: 'phenobarbital-iv', name: 'Phenobarbital', route: 'IV' },
];
function BenzoDose() {
  const [wt, setWt] = useState(18);
  const [age, setAge] = useState(4);
  const [k, setK] = useState<S.BenzoKey>('midazolam-im');
  const d = S.benzoDose(k, wt, age);
  const pct = d.cap ? S.clamp(((d.high ?? d.mg) / d.cap) * 100, 0, 100) : 0;
  return (
    <Frame id="benzo-dose" title="First-line dose by route and weight" sub="AES 2016 rows, with the Canadian Paediatric Society and UK label doses where AES gives none." src={['sz-aes2016', 'sz-aes-chart', 'sz-cps2021', 'sz-buccolam']}>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {[{ l: 'Toddler 12 kg, 2 y', w: 12, a: 2 }, { l: 'Child 18 kg, 4 y', w: 18, a: 4 }, { l: 'Teen 38 kg, 12 y', w: 38, a: 12 }, { l: 'Adult 80 kg', w: 80, a: 35 }].map((p) => (
          <Button key={p.l} variant="soft" className="px-2.5 py-1 text-xs" onClick={() => { setWt(p.w); setAge(p.a); }}>{p.l}</Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Weight" value={wt} min={3} max={150} unit=" kg" onChange={setWt} />
        <Slider label="Age" value={age} min={0} max={90} step={0.25} unit=" y" onChange={setAge} hint="Used for buccal midazolam bands" />
      </div>
      <div className="mt-3 min-w-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Drug</th><th>Route</th><th>Rule</th><th className="text-right">Dose</th><th className="pl-2">Source</th></tr></thead>
          <tbody>
            {BENZO_ROWS.map((r) => {
              const x = S.benzoDose(r.k, wt, age);
              return (
                <tr key={r.k} onClick={() => setK(r.k)} className={cn('cursor-pointer border-t', k === r.k && 'bg-primary/10')}>
                  <td className="py-1.5"><button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => setK(r.k)}>{r.name}</button></td>
                  <td>{r.route}</td>
                  <td className="text-xs text-muted-foreground">{x.perKg ?? x.note}{x.cap ? `, max ${x.cap} mg` : ''}</td>
                  <td className="text-right font-semibold tabular-nums">{x.low !== undefined && x.high !== undefined && x.low !== x.high ? `${f1(x.low)}-${f1(x.high)}` : f1(x.mg)} mg{x.capped ? ' ⚑' : ''}</td>
                  <td className="pl-2 text-xs text-muted-foreground">{x.src}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 rounded-xl bg-muted/50 p-3 text-sm" aria-live="polite">
        <div className="font-semibold">{BENZO_ROWS.find((r) => r.k === k)?.name} {BENZO_ROWS.find((r) => r.k === k)?.route}: {d.low !== undefined && d.high !== undefined && d.low !== d.high ? `${f1(d.low)}-${f1(d.high)}` : f1(d.mg)} {d.unit}</div>
        <div>{d.note}. {d.repeat}</div>
        {d.cap !== undefined && (
          <div className="mt-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: d.capped ? RED : GREEN }} /></div>
            <div className="mt-0.5 text-xs text-muted-foreground">{d.capped ? `Weight-based dose exceeds the ${d.cap} mg maximum: capped.` : `${Math.round(pct)}% of the ${d.cap} mg maximum.`}</div>
          </div>
        )}
      </div>
      <Verdict tone="info" title="Where guidelines differ">
        CPS 2021 uses IV diazepam 0.3 mg/kg (max 5 mg under 5 y, 10 mg from 5 y), rectal diazepam 0.5 mg/kg, and a lower levetiracetam cap (3000 mg) than AES/ESETT (4500 mg). NICE: buccal midazolam or rectal diazepam in the community, IV lorazepam in hospital.
      </Verdict>
      <Cite ids={['sz-cps2021', 'sz-nice-ng217']} className="mt-1" />
    </Frame>
  );
}

/* ═══════════════════════════ 9. ASM picker */
const ASM_SRC: Record<string, string[]> = {
  lamotrigine: ['sz-sanad2-focal', 'sz-aan2024preg', 'sz-ltg-label'],
  levetiracetam: ['sz-sanad2-focal', 'sz-sanad2-gen', 'sz-aan2024preg'],
  valproate: ['sz-sanad2-gen', 'sz-vpa-label', 'sz-aan2024preg', 'sz-mhra-vpa'],
  ethosuximide: ['sz-cae2010'],
  carbamazepine: ['sz-cbz-label', 'sz-ilae-ige2022'],
  oxcarbazepine: ['sz-aan2024preg', 'sz-ilae-ige2022'],
  zonisamide: ['sz-sanad2-focal'],
  topiramate: ['sz-aan2024preg'],
  lacosamide: ['sz-sanad2-focal'],
};
const ASM_PRESETS: { label: string; v: S.AsmInput }[] = [
  { label: '24-year-old woman, JME, on the pill', v: { type: 'jme', ageY: 24, canBePregnant: true, male: false, renal: false, hepatic: false, depression: false, migraine: false, obesity: false, ocp: true, anticoag: false, hivOrOnc: false, hlaRisk: false } },
  { label: '7-year-old, absence seizures', v: { type: 'absence', ageY: 7, canBePregnant: false, male: false, renal: false, hepatic: false, depression: false, migraine: false, obesity: false, ocp: false, anticoag: false, hivOrOnc: false, hlaRisk: false } },
  { label: '72-year-old man, focal, on apixaban', v: { type: 'focal', ageY: 72, canBePregnant: false, male: true, renal: true, hepatic: false, depression: false, migraine: false, obesity: false, ocp: false, anticoag: true, hivOrOnc: false, hlaRisk: false } },
  { label: '30-year-old Han Chinese man, focal', v: { type: 'focal', ageY: 30, canBePregnant: false, male: true, renal: false, hepatic: false, depression: true, migraine: false, obesity: false, ocp: false, anticoag: false, hivOrOnc: false, hlaRisk: true } },
];
function AsmPicker() {
  const [v, setV] = useState<S.AsmInput>(ASM_PRESETS[0].v);
  const set = <K extends keyof S.AsmInput>(k: K, x: S.AsmInput[K]) => setV((o) => ({ ...o, [k]: x }));
  const out = S.asmChoose(v);
  const top = out[0]?.score ?? 1;
  return (
    <Frame id="asm-picker" title="Choose a first antiseizure medication" sub="Ranks common ASMs by seizure type, then adjusts for pregnancy potential, age, comorbidity, interactions and HLA risk. Every reason carries its source." src={['sz-sanad2-focal', 'sz-sanad2-gen', 'sz-cae2010', 'sz-aan2024preg']}>
      <div className="mb-3 flex flex-wrap gap-1.5">{ASM_PRESETS.map((p) => <Button key={p.label} variant="soft" className="px-2.5 py-1 text-xs" onClick={() => setV(p.v)}>{p.label}</Button>)}</div>
      <Segmented label="Seizure / epilepsy type" value={v.type} onChange={(x) => set('type', x)} options={[{ v: 'focal', l: 'Focal' }, { v: 'generalized', l: 'Generalized TC' }, { v: 'absence', l: 'Absence (CAE)' }, { v: 'jme', l: 'JME' }, { v: 'unknown', l: 'Unclassified' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Age" value={v.ageY} min={1} max={90} unit=" y" onChange={(x) => set('ageY', x)} />
        <Segmented label="Sex" value={v.male ? 'm' : 'f'} onChange={(x) => setV((o) => ({ ...o, male: x === 'm', canBePregnant: x === 'm' ? false : o.canBePregnant }))} options={[{ v: 'f', l: 'Female' }, { v: 'm', l: 'Male' }]} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {!v.male && <Toggle label="Could become pregnant" on={v.canBePregnant} onChange={(x) => set('canBePregnant', x)} />}
        {!v.male && v.canBePregnant && <Toggle label="Estrogen-containing pill" on={v.ocp} onChange={(x) => set('ocp', x)} />}
        <Toggle label="Kidney impairment" on={v.renal} onChange={(x) => set('renal', x)} />
        <Toggle label="Liver disease" on={v.hepatic} onChange={(x) => set('hepatic', x)} />
        <Toggle label="Depression" on={v.depression} onChange={(x) => set('depression', x)} />
        <Toggle label="Migraine" on={v.migraine} onChange={(x) => set('migraine', x)} />
        <Toggle label="Obesity" on={v.obesity} onChange={(x) => set('obesity', x)} />
        <Toggle label="On DOAC or warfarin" on={v.anticoag} onChange={(x) => set('anticoag', x)} />
        <Toggle label="On antiretrovirals or chemotherapy" on={v.hivOrOnc} onChange={(x) => set('hivOrOnc', x)} />
        <Toggle label="HLA-B*15:02 risk ancestry" hint="e.g. Han Chinese, Thai, Malaysian, Indian" on={v.hlaRisk} onChange={(x) => set('hlaRisk', x)} />
      </div>
      <ol className="mt-4 space-y-2" aria-live="polite">
        {out.slice(0, 5).map((o, i) => (
          <li key={o.drug} className="rounded-xl border p-3 text-sm">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
              <span className="font-semibold capitalize">{o.drug}</span>
              <div className="ml-auto h-2 w-24 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${S.clamp((o.score / Math.max(1, top)) * 100, 4, 100)}%` }} /></div>
            </div>
            {o.why.length > 0 && <ul className="mt-1 list-disc pl-5">{o.why.map((w) => <li key={w}>{w}</li>)}</ul>}
            {o.flags.length > 0 && <ul className="mt-1 list-disc pl-5 text-rose-700 dark:text-rose-300">{o.flags.map((w) => <li key={w}>{w}</li>)}</ul>}
            <Cite ids={ASM_SRC[o.drug]} className="mt-1" />
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">A teaching ranking, not a prescription: scores weigh trial results and label warnings in a fixed way. Drugs scoring far below the rest are hidden.</p>
    </Frame>
  );
}

/* ═══════════════════════════ 10. Recurrence after a first unprovoked seizure */
function RecurrenceRisk() {
  const [f, setF] = useState<Partial<Record<S.RiskKey, boolean>>>({ eeg: true });
  const [horizon, setHorizon] = useState<'5' | '10'>('5');
  const H = Number(horizon);
  const pts = (fn: (y: number) => number) => Array.from({ length: 101 }, (_, i) => { const y = (i / 100) * H; return [y, 100 * fn(y)] as [number, number]; });
  const un = pts((y) => S.recurrence(y, f));
  const tr = pts((y) => S.recurrenceTreated(y, f));
  const r2 = S.recurrence(2, f), r2t = S.recurrenceTreated(2, f), r10 = S.recurrence(10, f);
  const LABEL: Record<S.RiskKey, string> = { insult: 'Prior brain insult (stroke, trauma, infection)', eeg: 'Epileptiform discharges on EEG', imaging: 'Significant brain-imaging abnormality', nocturnal: 'Seizure from sleep' };
  return (
    <Frame id="recurrence-risk" title="Recurrence after a first unprovoked seizure" sub="Untreated curve fitted through AAN/AES 2015 anchors (32% at 1 year, 46% at 5 years); each risk factor multiplies the hazard by its AAN ratio." src={['sz-aan2015', 'sz-ilae2014def']}>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(S.RR) as S.RiskKey[]).map((k) => <Toggle key={k} label={LABEL[k]} hint={`ratio ${S.RR[k]}`} on={!!f[k]} onChange={(x) => setF((o) => ({ ...o, [k]: x }))} />)}
      </div>
      <div className="mt-2"><Segmented label="Horizon" value={horizon} onChange={setHorizon} options={[{ v: '5', l: '5 years' }, { v: '10', l: '10 years' }]} /></div>
      <Plot w={360} h={220} x={[0, H]} y={[0, 100]} xTicks={Array.from({ length: H + 1 }, (_, i) => i)} yTicks={[0, 20, 40, 60, 80, 100]} xLabel="years after the first seizure" yLabel="% with a second seizure" title="Cumulative recurrence">
        {(sx, sy) => (
          <g>
            <line x1={sx(0)} x2={sx(H)} y1={sy(60)} y2={sy(60)} stroke={VIOLET} strokeDasharray="4 3" />
            <text x={sx(H) - 2} y={sy(60) - 3} fontSize={8} textAnchor="end" fill={VIOLET}>60%: ILAE threshold (over 10 y)</text>
            <path d={pathOf(un, sx, sy)} fill="none" stroke={RED} strokeWidth={2.2} />
            <path d={pathOf(tr, sx, sy)} fill="none" stroke={BLUE} strokeWidth={2} strokeDasharray="5 3" />
            <text x={sx(H * 0.62)} y={sy(100 * S.recurrence(H * 0.62, f)) - 5} fontSize={9} fill={RED}>no treatment</text>
            <text x={sx(H * 0.3)} y={sy(100 * S.recurrenceTreated(H * 0.3, f)) + 12} fontSize={9} fill={BLUE}>immediate ASM (model)</text>
          </g>
        )}
      </Plot>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Stat label="2-year risk, untreated" value={`${Math.round(r2 * 100)}%`} tone={RED} />
        <Stat label="2-year risk, immediate ASM (model)" value={`${Math.round(r2t * 100)}%`} tone={BLUE} />
        <Stat label="10-year risk, untreated" value={`${Math.round(r10 * 100)}%`} tone={r10 >= 0.6 ? VIOLET : undefined} />
      </div>
      <Verdict tone={r10 >= 0.6 ? 'warn' : 'info'} title={r10 >= 0.6 ? 'Modelled 10-year risk ≥60%: one seizure can meet the ILAE definition of epilepsy' : 'Below the 60% threshold: one unprovoked seizure, not yet epilepsy'}>
        Immediate treatment lowers recurrence over the next 2 years (AAN/AES pooled absolute reduction 35%, 95% CI 23-46%) but does not change remission beyond 3 years; adverse effects occur in 7-31%. Decide with the patient. The treated curve halves the hazard for 2 years: an illustration, not trial data.
      </Verdict>
    </Frame>
  );
}

/* ═══════════════════════════ 11. Interaction matrix */
type Eff = 'down' | 'up' | 'none' | 'mixed';
const IX_ROWS = ['Carbamazepine', 'Phenytoin', 'Phenobarbital', 'Oxcarbazepine', 'Topiramate', 'Valproate', 'Lamotrigine', 'Levetiracetam'] as const;
const IX_COLS = ['Estrogen pill', 'Warfarin', 'DOACs', 'Lamotrigine', 'Valproate'] as const;
const IX: Record<string, { e: Eff; text: string; memo?: boolean }> = {
  'Carbamazepine|Estrogen pill': { e: 'down', text: 'Carbamazepine lowers hormone levels and can make hormonal contraceptives fail (label).' },
  'Carbamazepine|Warfarin': { e: 'down', text: 'Strong CYP3A4 inducer: lowers warfarin effect; INR falls (label lists warfarin among reduced drugs).', memo: true },
  'Carbamazepine|DOACs': { e: 'down', text: 'Strong CYP3A4/P-gp induction lowers apixaban, rivaroxaban, edoxaban and dabigatran levels: avoid the combination.', memo: true },
  'Carbamazepine|Lamotrigine': { e: 'down', text: 'Lowers lamotrigine about 40% (lamotrigine label).' },
  'Carbamazepine|Valproate': { e: 'down', text: 'Induction lowers valproate levels.', memo: true },
  'Phenytoin|Estrogen pill': { e: 'down', text: 'Enzyme inducer: reduces contraceptive hormone levels.', memo: true },
  'Phenytoin|Warfarin': { e: 'mixed', text: 'Complex: early rise then fall of INR; monitor INR closely.', memo: true },
  'Phenytoin|DOACs': { e: 'down', text: 'Inducer: lowers DOAC levels; avoid.', memo: true },
  'Phenytoin|Lamotrigine': { e: 'down', text: 'Lowers lamotrigine about 40% (lamotrigine label).' },
  'Phenytoin|Valproate': { e: 'mixed', text: 'Valproate displaces phenytoin from albumin: total level misleads; check free phenytoin.', memo: true },
  'Phenobarbital|Estrogen pill': { e: 'down', text: 'Enzyme inducer: reduces contraceptive efficacy.', memo: true },
  'Phenobarbital|Warfarin': { e: 'down', text: 'Inducer: lowers warfarin effect.', memo: true },
  'Phenobarbital|DOACs': { e: 'down', text: 'Inducer: lowers DOAC levels; avoid.', memo: true },
  'Phenobarbital|Lamotrigine': { e: 'down', text: 'Lowers lamotrigine about 40% (lamotrigine label; also primidone).' },
  'Phenobarbital|Valproate': { e: 'mixed', text: 'Valproate raises phenobarbital levels (sedation); phenobarbital lowers valproate.', memo: true },
  'Oxcarbazepine|Estrogen pill': { e: 'down', text: 'Weaker, dose-dependent inducer: can still cause contraceptive failure.', memo: true },
  'Oxcarbazepine|Warfarin': { e: 'none', text: 'Little effect expected at usual doses.', memo: true },
  'Oxcarbazepine|DOACs': { e: 'mixed', text: 'Weak inducer: use with caution.', memo: true },
  'Oxcarbazepine|Lamotrigine': { e: 'down', text: 'Modest reduction in lamotrigine levels.', memo: true },
  'Oxcarbazepine|Valproate': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Topiramate|Estrogen pill': { e: 'down', text: 'Above about 200 mg/day it lowers ethinylestradiol.', memo: true },
  'Topiramate|Warfarin': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Topiramate|DOACs': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Topiramate|Lamotrigine': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Topiramate|Valproate': { e: 'mixed', text: 'Together they raise the risk of hyperammonemia (valproate label).' },
  'Valproate|Estrogen pill': { e: 'none', text: 'Valproate is not an inducer: the pill works, but valproate itself must be avoided in pregnancy.' , memo: true },
  'Valproate|Warfarin': { e: 'up', text: 'Displaces warfarin and inhibits platelets: bleeding risk; monitor INR.', memo: true },
  'Valproate|DOACs': { e: 'mixed', text: 'No major PK effect expected, but valproate causes thrombocytopenia: bleeding risk.', memo: true },
  'Valproate|Lamotrigine': { e: 'up', text: 'Raises lamotrigine more than 2-fold (half-life 26 → 70 h): halve the lamotrigine dose and titrate slowly; boxed rash risk.' },
  'Valproate|Valproate': { e: 'none', text: '—' },
  'Lamotrigine|Estrogen pill': { e: 'mixed', text: 'The pill lowers lamotrigine about 50% (adjust on start/stop; levels rise in the pill-free week). Lamotrigine has little effect on the pill.' },
  'Lamotrigine|Warfarin': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Lamotrigine|DOACs': { e: 'none', text: 'No important interaction expected.', memo: true },
  'Lamotrigine|Lamotrigine': { e: 'none', text: '—' },
  'Lamotrigine|Valproate': { e: 'mixed', text: 'Valproate raises lamotrigine (see the valproate row); lamotrigine slightly lowers valproate.', memo: true },
  'Levetiracetam|Estrogen pill': { e: 'none', text: 'No enzyme induction: no effect on the pill.', memo: true },
  'Levetiracetam|Warfarin': { e: 'none', text: 'No important interaction.', memo: true },
  'Levetiracetam|DOACs': { e: 'none', text: 'No important interaction: a reasonable choice with anticoagulation.', memo: true },
  'Levetiracetam|Lamotrigine': { e: 'none', text: 'No important interaction.', memo: true },
  'Levetiracetam|Valproate': { e: 'none', text: 'No important interaction.', memo: true },
};
const EFF: Record<Eff, { sym: string; col: string; label: string }> = {
  down: { sym: '↓', col: RED, label: 'lowers the other drug / its effect' },
  up: { sym: '↑', col: AMBER, label: 'raises the other drug / its effect' },
  mixed: { sym: '⇅', col: VIOLET, label: 'two-way or complex' },
  none: { sym: '·', col: GRAY, label: 'no important interaction' },
};
function InteractionMatrix() {
  const [cell, setCell] = useState('Valproate|Lamotrigine');
  const c = IX[cell];
  return (
    <Frame id="interaction-matrix" title="ASM interaction grid" sub="Row drug acting on the column drug. Tap a cell for the mechanism. Inducers (carbamazepine, phenytoin, phenobarbital) lower many drugs; valproate inhibits." src={['sz-cbz-label', 'sz-ltg-label', 'sz-vpa-label']}>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead><tr><th className="py-1 text-left text-xs text-muted-foreground">ASM ↓ acts on →</th>{IX_COLS.map((k) => <th key={k} className="px-1 text-xs font-medium">{k}</th>)}</tr></thead>
          <tbody>
            {IX_ROWS.map((r) => (
              <tr key={r} className="border-t">
                <td className="py-1 pr-2 font-medium">{r}</td>
                {IX_COLS.map((col) => {
                  const id = `${r}|${col}`;
                  const x = IX[id];
                  if (!x || x.text === '—') return <td key={col} className="text-center text-muted-foreground">—</td>;
                  const m = EFF[x.e];
                  return (
                    <td key={col} className="p-0.5 text-center">
                      <button type="button" aria-label={`${r} on ${col}: ${m.label}`} onClick={() => setCell(id)}
                        className={cn('h-8 w-full rounded-lg border text-lg font-bold transition', cell === id ? 'ring-2 ring-primary' : 'hover:bg-muted')} style={{ color: m.col }}>{m.sym}</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">{(Object.keys(EFF) as Eff[]).map((k) => <span key={k}><b style={{ color: EFF[k].col }}>{EFF[k].sym}</b> {EFF[k].label}</span>)}</div>
      {c && (
        <div className="mt-3 rounded-xl bg-muted/50 p-3 text-sm" aria-live="polite">
          <div className="font-semibold">{cell.replace('|', ' → ')}</div>
          <p>{c.text}</p>
          {c.memo && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Standard pharmacology, not re-read in a label for this app.</p>}
        </div>
      )}
    </Frame>
  );
}

/* ═══════════════════════════ 12. Drug-resistant epilepsy tally */
const DRUG_LIST = ['lamotrigine', 'levetiracetam', 'valproate', 'carbamazepine', 'oxcarbazepine', 'lacosamide', 'zonisamide', 'topiramate', 'cenobamate', 'clobazam'];
function DrugResistant() {
  const [trials, setTrials] = useState<(S.AsmTrial & { id: number })[]>([
    { id: 1, drug: 'levetiracetam', appropriate: true, adequate: true, tolerated: true, seizureFree: false },
    { id: 2, drug: 'lamotrigine', appropriate: true, adequate: false, tolerated: true, seizureFree: false },
  ]);
  const nextId = useRef(3);
  const st = S.dreStatus(trials);
  const upd = (id: number, k: keyof S.AsmTrial, x: boolean | string) => setTrials((t) => t.map((r) => (r.id === id ? { ...r, [k]: x } : r)));
  return (
    <Frame id="drug-resistant" title="Is this drug-resistant epilepsy?" sub="ILAE 2010: failure of adequate trials of two tolerated, appropriately chosen and used ASM schedules (alone or combined) to achieve sustained seizure freedom." src={['sz-kwan2010', 'sz-wiebe2001']}>
      <ol className="space-y-2">
        {trials.map((r, i) => {
          const informative = r.appropriate && r.adequate && r.tolerated;
          return (
            <li key={r.id} className="rounded-xl border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Trial {i + 1}</span>
                <select value={r.drug} onChange={(e) => upd(r.id, 'drug', e.target.value)} aria-label={`Drug for trial ${i + 1}`} className="rounded-lg border bg-background px-2 py-1">
                  {DRUG_LIST.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <span className={cn('ml-auto rounded-full px-2 py-0.5 text-xs', informative ? (r.seizureFree ? 'bg-emerald-500/15' : 'bg-rose-500/15') : 'bg-muted')}>{informative ? (r.seizureFree ? 'success' : 'counts as a failure') : 'uninformative'}</span>
                <Button variant="ghost" className="px-2" aria-label={`Remove trial ${i + 1}`} onClick={() => setTrials((t) => t.filter((x) => x.id !== r.id))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                <Toggle label="Right drug for the type" on={r.appropriate} onChange={(x) => upd(r.id, 'appropriate', x)} />
                <Toggle label="Adequate dose and duration" on={r.adequate} onChange={(x) => upd(r.id, 'adequate', x)} />
                <Toggle label="Tolerated" on={r.tolerated} onChange={(x) => upd(r.id, 'tolerated', x)} />
                <Toggle label="Seizure-free on it" on={r.seizureFree} onChange={(x) => upd(r.id, 'seizureFree', x)} />
              </div>
            </li>
          );
        })}
      </ol>
      <Button variant="outline" className="mt-2" disabled={trials.length >= 6} onClick={() => { const id = nextId.current++; setTrials((t) => [...t, { id, drug: 'lacosamide', appropriate: true, adequate: true, tolerated: true, seizureFree: false }]); }}><Plus className="h-4 w-4" /> Add trial</Button>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Stat label="Informative failures" value={`${st.failures} / 2`} tone={st.met ? RED : undefined} />
        <Stat label="Uninformative trials" value={st.uninformative} />
      </div>
      <div className="mt-2">
        {st.met ? (
          <Verdict tone="stop" title="Drug-resistant epilepsy">
            Refer to a comprehensive epilepsy centre for video-EEG and surgical evaluation. In temporal lobe epilepsy, surgery left 58% free of seizures impairing awareness at 1 year versus 8% with continued medical therapy (Wiebe 2001). Also check the diagnosis (functional seizures, syncope) and adherence.
          </Verdict>
        ) : (
          <Verdict tone="info" title="Not yet drug-resistant by the ILAE definition">
            {st.uninformative > 0 ? `${st.uninformative} trial(s) do not count: a wrong drug for the seizure type, too low a dose or too short a time, or stopping for side effects tells you nothing about resistance. ` : ''}Optimize the current trial before calling it a failure.
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

export const TOOLS_SEIZURE: Record<string, () => ReactElement> = {
  'eeg-generator': () => <EegGenerator />,
  'seizure-classifier': () => <SeizureClassifier />,
  'syncope-vs-seizure': () => <SyncopeVsSeizure />,
  'provoked-check': () => <ProvokedCheck />,
  'status-clock': () => <StatusClock />,
  't1t2-figure': () => <T1T2Figure />,
  'second-line-compare': () => <SecondLineCompare />,
  'benzo-dose': () => <BenzoDose />,
  'asm-picker': () => <AsmPicker />,
  'recurrence-risk': () => <RecurrenceRisk />,
  'interaction-matrix': () => <InteractionMatrix />,
  'drug-resistant': () => <DrugResistant />,
};
