/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { cn } from '@/lib/utils';
import * as P from '@/lib/clinical/peds';

/* ───────────────────────── shared bits */
const RED = 'hsl(352 75% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';
const fmt = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Chips<K extends string>({ items, onPick, label }: { items: { v: K; l: string }[]; onPick: (v: K) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5">
          {p.l}
        </button>
      ))}
    </div>
  );
}

/** A tappable yes/no finding with a tag. */
function Item({ label, tag, on, onChange, danger }: { label: string; tag?: string; on: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? (danger ? 'border-rose-500 bg-rose-500/10' : 'border-primary bg-primary/10') : 'hover:bg-muted')}>
      <span className="min-w-0">{label}</span>
      {tag && <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? (danger ? 'bg-rose-600 text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground')}>{tag}</span>}
    </button>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/** Horizontal band with zones and a marker. */
function Band({ min, max, value, zones, label, unit, ticks }: { min: number; max: number; value: number; zones: { from: number; to: number; color: string; text: string }[]; label: string; unit: string; ticks: number[] }) {
  const w = 340, pad = 12;
  const sx = (v: number) => pad + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (w - 2 * pad);
  return (
    <svg viewBox={`0 0 ${w} 56`} className="h-auto w-full" role="img" aria-label={`${label}: ${value} ${unit}`}>
      {zones.map((z) => (
        <g key={`${z.from}-${z.text}`}>
          <rect x={sx(z.from)} y={14} width={Math.max(0, sx(z.to) - sx(z.from))} height={14} fill={z.color} opacity={0.3} />
          <text x={(sx(z.from) + sx(z.to)) / 2} y={10} fontSize={7.5} textAnchor="middle" fill={z.color}>{z.text}</text>
        </g>
      ))}
      {ticks.map((t) => (
        <g key={`t${t}`} className="text-muted-foreground">
          <line x1={sx(t)} x2={sx(t)} y1={28} y2={33} stroke="currentColor" strokeOpacity={0.6} />
          <text x={sx(t)} y={43} fontSize={7.5} textAnchor="middle" fill="currentColor">{t}</text>
        </g>
      ))}
      <text x={w - pad} y={53} fontSize={7.5} textAnchor="end" fill="currentColor" className="text-muted-foreground">{unit}</text>
      <path d={`M${sx(value)} 30 l-5 -10 h10 z`} transform={`translate(0 -2)`} fill="currentColor" />
      <line x1={sx(value)} x2={sx(value)} y1={12} y2={30} stroke="currentColor" strokeWidth={2} />
    </svg>
  );
}

/** Pausable animation clock: paused when the user prefers reduced motion or the page is hidden; stops on unmount. */
function useAnim(periodMs: number) {
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const [phase, setPhase] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (ts: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) { const d = ts - last.current; if (d > 0 && d < 500) setPhase((p) => (p + d / periodMs) % 1); }
      last.current = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing, periodMs]);
  return { phase, setPhase, playing, setPlaying };
}

/* ═════════════════════════ Topic 1: febrile seizures */

/* ───────────── Febrile seizure classifier with AAP evaluation */
const FS_PRESETS: Record<string, { l: string; v: P.FsInput }> = {
  simple: { l: '18 mo, 3 min', v: { ageMonths: 18, tempC: 39.2, durationMin: 3, focal: false, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: false, onAntibiotics: false } },
  complex: { l: 'Focal 20 min', v: { ageMonths: 30, tempC: 39.8, durationMin: 20, focal: true, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: false, onAntibiotics: false } },
  unimm: { l: '9 mo, no vaccines', v: { ageMonths: 9, tempC: 39.0, durationMin: 4, focal: false, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: true, onAntibiotics: false } },
  young: { l: '4 mo infant', v: { ageMonths: 4, tempC: 38.9, durationMin: 2, focal: false, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: false, onAntibiotics: false } },
  status: { l: '40 min', v: { ageMonths: 11, tempC: 39.5, durationMin: 40, focal: true, recur24h: false, cnsSigns: false, priorAfebrile: false, metabolic: false, meningealSigns: false, immunIncomplete: false, onAntibiotics: false } },
};
const FS_TONE = { simple: 'ok', complex: 'warn', status: 'stop', 'not-fs': 'stop' } as const;
const FS_TITLE = { simple: 'Simple febrile seizure', complex: 'Complex febrile seizure', status: 'Febrile status epilepticus', 'not-fs': 'Not a febrile seizure' } as const;

function FsClassifier() {
  const [v, setV] = useState<P.FsInput>(FS_PRESETS.simple.v);
  const set = <K extends keyof P.FsInput>(k: K, x: P.FsInput[K]) => setV((o) => ({ ...o, [k]: x }));
  const r = P.fsClassify(v);
  return (
    <Frame id="fs-classifier" title="Febrile seizure classifier" sub="Enter the event; get the class, the AAP evaluation and what not to order." src={['pd-aap2008', 'pd-aap2011', 'pd-afp2019', 'pd-febstat2012']}>
      <Chips label="Presets" items={Object.entries(FS_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} onPick={(k) => setV(FS_PRESETS[k].v)} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Age" value={v.ageMonths} min={0} max={72} unit=" months" onChange={(x) => set('ageMonths', x)} />
          <Band min={0} max={72} value={v.ageMonths} label="Age" unit="months" ticks={[0, 6, 12, 24, 36, 48, 60, 72]} zones={[{ from: 6, to: 60, color: GREEN, text: 'febrile seizure age window 6-60 months' }]} />
          <Slider label="Peak temperature" value={v.tempC} min={36} max={41.5} step={0.1} unit=" °C" onChange={(x) => set('tempC', Math.round(x * 10) / 10)} hint={`${fmt(v.tempC * 9 / 5 + 32, 1)} °F; threshold 38.0 °C (100.4 °F)`} />
          <Slider label="Seizure duration" value={v.durationMin} min={0} max={60} unit=" min" onChange={(x) => set('durationMin', x)} />
          <Band min={0} max={60} value={v.durationMin} label="Duration" unit="minutes" ticks={[0, 5, 15, 30, 45, 60]} zones={[
            { from: 0, to: 5, color: GREEN, text: 'usually stops' },
            { from: 5, to: 15, color: AMBER, text: 'give rescue' },
            { from: 15, to: 30, color: RED, text: 'complex' },
            { from: 30, to: 60, color: VIOLET, text: 'febrile status' },
          ]} />
        </div>
        <div className="grid content-start gap-2">
          <Item label="Focal features (one side, eye or head deviation)" on={v.focal} onChange={(x) => set('focal', x)} />
          <Item label="Another seizure within 24 h" on={v.recur24h} onChange={(x) => set('recur24h', x)} />
          <Item label="Meningeal signs or symptoms of concern" on={v.meningealSigns} onChange={(x) => set('meningealSigns', x)} danger />
          <Item label="Signs of CNS infection (encephalopathy, bulging fontanelle)" on={v.cnsSigns} onChange={(x) => set('cnsSigns', x)} danger />
          <Item label="Prior afebrile seizure" on={v.priorAfebrile} onChange={(x) => set('priorAfebrile', x)} danger />
          <Item label="Metabolic cause (glucose, sodium)" on={v.metabolic} onChange={(x) => set('metabolic', x)} danger />
          <Item label="Hib/pneumococcal vaccines missing or unknown" on={v.immunIncomplete} onChange={(x) => set('immunIncomplete', x)} />
          <Item label="Already on antibiotics" on={v.onAntibiotics} onChange={(x) => set('onAntibiotics', x)} />
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Verdict tone={FS_TONE[r.kind]} title={FS_TITLE[r.kind]}>
          <Bullets items={r.why} />
        </Verdict>
        <Verdict tone={r.lp === 'perform' ? 'stop' : r.lp === 'option' ? 'warn' : 'info'} title={r.lp === 'perform' ? 'Lumbar puncture: perform' : r.lp === 'option' ? 'Lumbar puncture: an option' : 'Lumbar puncture: not routine'}>
          <Bullets items={r.lpWhy} />
        </Verdict>
      </div>
      <div className="mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
        <div className="font-semibold">Next steps</div>
        {r.kind === 'simple' && <Bullets items={['Find and treat the source of fever.', 'No routine EEG, blood studies or neuroimaging (AAP 2011).', 'No daily or intermittent antiseizure medicine; antipyretics for comfort only (AAP 2008).', 'Teach first aid and when to call: seizure longer than 5 min.']} />}
        {r.kind === 'complex' && <Bullets items={['Examine carefully: imaging only if the examination is abnormal or focal.', 'Look harder for meningitis if the child is not back to baseline.', 'Epilepsy risk is about 6-8% (vs 2.4% after simple): arrange follow-up.', 'Give a rescue benzodiazepine plan.']} />}
        {r.kind === 'status' && <Bullets items={['Stop it: benzodiazepine now, then second-line therapy as for status epilepticus.', 'Raise suspicion for serious bacterial infection; LP if no contraindication.', 'FEBSTAT: acute hippocampal T2 change in 11.5% after febrile status.', 'In infants with repeated prolonged hemiclonic seizures, think Dravet syndrome.']} />}
        {r.kind === 'not-fs' && <Bullets items={['Use the work-up for the real problem: CNS infection, metabolic disturbance, or epilepsy.', 'Under 6 months: seizures with fever need evaluation for infection and other causes.', 'A child with prior afebrile seizures has epilepsy with a fever-provoked seizure.']} />}
      </div>
    </Frame>
  );
}

/* ───────────── Recurrence risk (Berg 1997) */
function FsRecurrence() {
  const [b, setB] = useState<P.BergInput>({ under18mo: true, tempUnder40: true, feverUnder1h: false, familyHx: false });
  const [complex, setComplex] = useState(false);
  const n = P.bergCount(b);
  const risk = P.bergRisk(b);
  const dots = Array.from({ length: 100 }, (_, i) => i < risk);
  return (
    <Frame id="fs-recurrence" title="Will it happen again?" sub="Berg's four predictors of recurrence, and the separate question of later epilepsy." src={['pd-berg1997', 'pd-afp2020', 'pd-afp2019']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Item label="Age under 18 months at the first seizure" tag="+1" on={b.under18mo} onChange={(x) => setB({ ...b, under18mo: x })} />
          <Item label="Temperature under 40 °C at the seizure" tag="+1" on={b.tempUnder40} onChange={(x) => setB({ ...b, tempUnder40: x })} />
          <Item label="Fever under 1 hour before the seizure" tag="+1" on={b.feverUnder1h} onChange={(x) => setB({ ...b, feverUnder1h: x })} />
          <Item label="Febrile seizure in a first-degree relative" tag="+1" on={b.familyHx} onChange={(x) => setB({ ...b, familyHx: x })} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Risk factors" value={`${n} / 4`} />
            <Stat label="Recurrence risk" value={`${risk}%`} tone={risk >= 60 ? RED : risk >= 30 ? AMBER : GREEN} />
          </div>
          <p className="text-xs text-muted-foreground">Low fever and short fever duration predict recurrence because the child seizes at a lower threshold. They do not predict epilepsy.</p>
        </div>
        <div>
          <Plot w={340} h={180} x={[-0.5, 4.5]} y={[0, 100]} xTicks={[0, 1, 2, 3, 4]} yTicks={[0, 25, 50, 75, 100]} xLabel="Number of Berg factors" yLabel="Recurrence %" title="Recurrence risk by number of factors">
            {(sx, sy) => P.BERG_PCT.map((p, i) => (
              <g key={i}>
                <rect x={sx(i) - 18} y={sy(p)} width={36} height={Math.max(0, sy(0) - sy(p))} fill={i === n ? BLUE : 'currentColor'} opacity={i === n ? 0.9 : 0.18} />
                <text x={sx(i)} y={sy(p) - 3} fontSize={10} textAnchor="middle" fill="currentColor" fontWeight={i === n ? 700 : 400}>{p}%</text>
              </g>
            ))}
          </Plot>
          <svg viewBox="0 0 200 104" className="mx-auto mt-2 h-auto w-full max-w-[260px]" role="img" aria-label={`${risk} of 100 similar children would have another febrile seizure`}>
            {dots.map((on, i) => <circle key={i} cx={10 + (i % 10) * 20} cy={8 + Math.floor(i / 10) * 10} r={3.6} fill={on ? BLUE : 'currentColor'} opacity={on ? 0.9 : 0.2} />)}
          </svg>
          <p className="text-center text-xs text-muted-foreground" aria-live="polite">{risk} of 100 children like this one will have another febrile seizure.</p>
        </div>
      </div>
      <div className="mt-4 rounded-xl border p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold">Later epilepsy</div>
          <Segmented value={complex ? 'c' : 's'} onChange={(x) => setComplex(x === 'c')} options={[{ v: 's', l: 'Simple' }, { v: 'c', l: 'Complex' }]} label="Febrile seizure type" />
        </div>
        <svg viewBox="0 0 340 40" className="h-auto w-full" role="img" aria-label={`Epilepsy risk ${complex ? '6-8%' : '2.4%'}`}>
          <rect x={10} y={8} width={320} height={14} rx={4} fill="currentColor" opacity={0.12} />
          <rect x={10} y={8} width={320 * (P.epilepsyRiskAfterFs(complex) / 20)} height={14} rx={4} fill={complex ? AMBER : GREEN} />
          <text x={14 + 320 * (P.epilepsyRiskAfterFs(complex) / 20)} y={19} fontSize={9} fill="currentColor">{complex ? '6-8%' : '2.4%'}</text>
          <text x={330} y={36} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">scale 0-20%</text>
        </svg>
        <p className="text-xs text-muted-foreground">Recurrence of febrile seizures is common and benign; epilepsy is uncommon and tracks with complex features, not with Berg's factors.</p>
      </div>
    </Frame>
  );
}

/* ───────────── Parent counselling tree */
const COUNSEL: Record<string, TreeNode> = {
  start: { q: 'What do the parents ask first?', options: [
    { label: 'Did this damage the brain?', next: 'damage' },
    { label: 'Will a fever medicine prevent it?', next: 'antipyretic' },
    { label: 'Should my child take daily seizure medicine?', next: 'asm' },
    { label: 'What do we do if it happens again?', next: 'plan' },
    { label: 'Is it from the vaccine?', next: 'vaccine' },
  ] },
  damage: { q: 'Was it simple (generalized, <15 min, single)?', options: [
    { label: 'Yes, simple', result: { tone: 'ok', title: 'Reassure with numbers', body: <>Simple febrile seizures do not need EEG or imaging. Later epilepsy risk is about 2.4%. About one child in three has another febrile seizure, usually just as harmless.</>, src: ['pd-afp2019', 'pd-aap2011'] } },
    { label: 'No, it was prolonged (>30 min)', result: { tone: 'warn', title: 'Febrile status needs follow-up', body: <>In FEBSTAT, 11.5% had acute hippocampal T2 change after febrile status. Arrange neurology follow-up and a rescue plan; consider Dravet syndrome in an infant with repeated prolonged hemiclonic seizures.</>, src: ['pd-febstat2012', 'pd-ed-dravet'] } },
  ] },
  antipyretic: { q: 'Are they planning scheduled antipyretics to prevent seizures?', options: [
    { label: 'Yes', result: { tone: 'info', title: 'Antipyretics do not prevent recurrence', body: <>Use acetaminophen or ibuprofen for comfort, not prevention: trials show no reduction in recurrence (SORT A). Avoid alternating schedules that risk dosing errors.</>, src: ['pd-afp2019', 'pd-aap2008'] } },
    { label: 'No, just asking', result: { tone: 'info', title: 'Comfort, not prevention', body: <>Fever medicine makes the child comfortable; it does not stop febrile seizures.</>, src: ['pd-afp2019'] } },
  ] },
  asm: { q: 'Has the child had only febrile seizures (no afebrile ones)?', options: [
    { label: 'Yes', result: { tone: 'ok', title: 'No daily or intermittent antiseizure medicine', body: <>AAP 2008: the small benefit of continuous or intermittent therapy does not outweigh adverse effects after simple febrile seizures. A rescue benzodiazepine for prolonged seizures is the practical plan.</>, src: ['pd-aap2008', 'pd-afp2019'] } },
    { label: 'No, there were afebrile seizures', result: { tone: 'warn', title: 'This is epilepsy, not febrile seizures', body: <>A prior afebrile seizure excludes the diagnosis; evaluate and treat as epilepsy.</>, src: ['pd-aap2008'] } },
  ] },
  plan: { q: 'How long did the seizure last?', options: [
    { label: 'Under 5 min', result: { tone: 'ok', title: 'First aid at home', body: <Bullets items={['Lay the child on the side, nothing in the mouth, time it.', 'Call emergency services if it lasts more than 5 min, breathing is a problem, or the child does not wake up.', 'Most febrile seizures stop by themselves within a few minutes.']} />, src: ['pd-afp2019'] } },
    { label: '5 min or longer, or high recurrence risk', result: { tone: 'warn', title: 'Prescribe a rescue benzodiazepine', body: <Bullets items={['Seizures over 5 min rarely stop on their own.', 'Buccal midazolam or rectal diazepam when no IV access.', 'Rectal diazepam gel 0.5 mg/kg at 2-5 y, 0.3 mg/kg at 6-11 y, rounded up to the next unit dose (2.5-20 mg).', 'Call emergency services if the seizure continues after the rescue dose.']} />, src: ['pd-afp2019', 'pd-diastat'] } },
  ] },
  vaccine: { q: 'Which vaccine and age?', options: [
    { label: 'MMRV at 12-23 months', result: { tone: 'info', title: 'Small, real, temporary risk', body: <>First-dose MMRV roughly doubles febrile seizures 7-10 days later (about one extra per 2,300 children) compared with separate MMR and varicella. Since Oct 2025 the CDC does not recommend MMRV before age 4.</>, src: ['pd-cdc-mmrv', 'pd-acip2025'] } },
    { label: 'MMR alone', result: { tone: 'info', title: 'Lower at younger ages', body: <>MMR adds about 4 febrile seizures per 10,000 at 12-15 months and 10 per 10,000 at 16-23 months, so vaccinate on time. A febrile seizure after a vaccine is still a febrile seizure, with the same good outlook.</>, src: ['pd-afp2019'] } },
  ] },
};
function FsCounsel() {
  return <Tree id="fs-counsel" title="Parent questions, evidence-based answers" sub="Walk through what families ask after a febrile seizure." src={['pd-aap2008', 'pd-afp2019']} start="start" nodes={COUNSEL} />;
}

/* ═════════════════════════ Topic 2: childhood epilepsy syndromes */

/* ───────────── Syndrome finder */
const BANDS: { v: P.OnsetBand; l: string }[] = [
  { v: 'neonate', l: 'Neonate (<28 d)' }, { v: 'infant', l: 'Infant (1-24 mo)' }, { v: 'child', l: 'Child (2-12 y)' }, { v: 'teen', l: 'Adolescent' },
];
const SZ: { v: P.SzType; l: string }[] = [
  { v: 'neoFocal', l: 'Focal motor (neonate)' }, { v: 'spasms', l: 'Epileptic spasms in clusters' }, { v: 'febProlonged', l: 'Prolonged febrile hemiclonic' },
  { v: 'absence', l: 'Absences (staring, seconds)' }, { v: 'myoclonic', l: 'Myoclonic jerks' }, { v: 'myoAtonic', l: 'Myoclonic-atonic drops' },
  { v: 'tonicSleep', l: 'Tonic seizures in sleep' }, { v: 'facialSleep', l: 'Hemifacial, drooling, speech arrest in sleep' }, { v: 'gtc', l: 'Generalized tonic-clonic' },
];
const EEGS: { v: P.EegPat | 'unknown'; l: string }[] = [
  { v: 'unknown', l: 'Not done' }, { v: 'normal', l: 'Normal' }, { v: 'hyps', l: 'Hypsarrhythmia' }, { v: 'cts', l: 'Centrotemporal spikes' },
  { v: 'gsw3', l: '2.5-4 Hz spike-wave' }, { v: 'sssw', l: 'Slow spike-wave <2.5 Hz' }, { v: 'psw', l: 'Polyspike-wave' },
];
const FINDER_PRESETS: Record<string, { l: string; v: P.FinderInput }> = {
  iess: { l: '6 mo, spasms', v: { band: 'infant', types: ['spasms'], eeg: 'hyps', dev: 'impaired' } },
  cae: { l: '7 y, staring', v: { band: 'child', types: ['absence'], eeg: 'gsw3', dev: 'normal' } },
  selects: { l: '8 y, night drooling', v: { band: 'child', types: ['facialSleep'], eeg: 'cts', dev: 'normal' } },
  jme: { l: '15 y, morning jerks', v: { band: 'teen', types: ['myoclonic', 'gtc'], eeg: 'psw', dev: 'normal' } },
};
function SyndromeFinder() {
  const [v, setV] = useState<P.FinderInput>(FINDER_PRESETS.iess.v);
  const ranked = useMemo(() => P.syndromeScores(v), [v]);
  const top = ranked.filter((r) => r.score > 0).slice(0, 3);
  const toggle = (t: P.SzType) => setV((o) => ({ ...o, types: o.types.includes(t) ? o.types.filter((x) => x !== t) : [...o.types, t] }));
  const max = Math.max(1, ranked[0]?.score ?? 1);
  return (
    <Frame id="syndrome-finder" title="Syndrome finder" sub="Age at onset, seizure types, EEG and development point to an ILAE syndrome, its first-line drug and what to avoid." src={['pd-zuberi2022', 'pd-specchio2022', 'pd-hirsch2022']}>
      <Chips label="Presets" items={Object.entries(FINDER_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} onPick={(k) => setV(FINDER_PRESETS[k].v)} />
      <div className="mt-3 space-y-3">
        <div className="overflow-x-auto"><Segmented value={v.band} onChange={(x) => setV({ ...v, band: x })} options={BANDS} label="Age at onset" /></div>
        <div>
          <div className="mb-1 text-sm font-medium">Seizure types (tap all that apply)</div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {SZ.map((t) => <Item key={t.v} label={t.l} on={v.types.includes(t.v)} onChange={() => toggle(t.v)} />)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="EEG">
          <span className="text-sm font-medium">EEG:</span>
          {EEGS.map((e) => (
            <button key={e.v} type="button" aria-pressed={v.eeg === e.v} onClick={() => setV({ ...v, eeg: e.v })} className={cn('rounded-full border px-2.5 py-1 text-xs', v.eeg === e.v ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{e.l}</button>
          ))}
        </div>
        <Segmented value={v.dev} onChange={(x) => setV({ ...v, dev: x })} options={[{ v: 'normal', l: 'Development normal' }, { v: 'impaired', l: 'Delay or regression' }]} label="Development" />
      </div>
      <div className="mt-4 space-y-2" aria-live="polite">
        {top.length === 0 && <Verdict tone="info" title="No syndrome fits well">Many children have an epilepsy that is not a syndrome. Classify seizure type and etiology instead.</Verdict>}
        {top.map((r, k) => (
          <div key={r.s.id} className={cn('rounded-xl border p-3', k === 0 && 'border-primary bg-primary/5')}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-semibold">{k + 1}. {r.s.name}</div>
              <div className="text-xs text-muted-foreground">Onset {r.s.onset}</div>
            </div>
            <div className="mt-1 h-1.5 w-full rounded bg-muted"><div className="h-1.5 rounded bg-primary" style={{ width: `${Math.max(4, (r.score / max) * 100)}%` }} /></div>
            <p className="mt-1 text-sm">{r.s.key}</p>
            <div className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
              <div><span className="font-medium text-emerald-600 dark:text-emerald-400">First: </span>{r.s.first}</div>
              <div><span className="font-medium text-rose-600 dark:text-rose-400">Avoid: </span>{r.s.avoid}</div>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Why it ranks: {r.why.join(', ') || 'partial match'}.</div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/* ───────────── Pediatric EEG patterns */
const PED_PAT: Record<P.PedPattern, { name: string; sens: number; how: string[]; src: string[] }> = {
  normal: { name: 'Normal awake child', sens: 7, how: ['Posterior dominant rhythm about 8-9 Hz, largest over O1/O2 (P3-O1, P4-O2).', 'Symmetric, no spikes.'], src: ['pd-ed-cae'] },
  hyps: { name: 'Hypsarrhythmia (IESS)', sens: 30, how: ['Very high voltage (often >200 µV), chaotic irregular slow waves.', 'Multifocal spikes that jump from place to place, no organized background.', 'Turn on "spasm": a generalized slow transient, then electrodecrement with low-amplitude fast activity.'], src: ['pd-ed-iess-eeg'] },
  cts: { name: 'Centrotemporal spikes (SeLECTS)', sens: 10, how: ['Normal background.', 'High-amplitude diphasic spikes with a slow wave, phase-reversing around C3/T3 (F3-C3/C3-P3 and T3-T5).', 'Turn on sleep: spikes become far more frequent.'], src: ['pd-ed-selects', 'pd-schn-selects'] },
  gsw3: { name: '3 Hz spike-wave on hyperventilation (CAE)', sens: 15, how: ['Abrupt, generalized, symmetric spike-wave from second 3, frontal maximum.', 'Starts about 3.5 Hz and slows toward 2.5 Hz; ends abruptly; the child stares then resumes.', 'ILAE range 2.5-4 Hz; hyperventilation provokes it.'], src: ['pd-ed-cae'] },
  sssw: { name: 'Slow spike-wave (LGS)', sens: 10, how: ['Diffuse spike-wave slower than 2.5 Hz (here about 2 Hz) on a slow, disorganized background.', 'In sleep, look also for generalized paroxysmal fast activity with tonic seizures.'], src: ['pd-ed-lgs'] },
  neonatal: { name: 'Neonatal electrographic seizure', sens: 7, how: ['Focal rhythmic sharp waves at C3 that evolve: frequency rises (1.5 to 2.7 Hz) and amplitude grows.', 'Evolution separates a seizure from rhythmic artifact.', 'Often no visible movement: only EEG shows it (ILAE 2021).'], src: ['pd-ilae-neo2021'] },
};
function PedEegPage({ pattern, sens, sleep, spasm }: { pattern: P.PedPattern; sens: number; sleep: boolean; spasm: boolean }) {
  const pairs = P.PED_MONTAGE;
  const spacing = 10, LW = 20, W = 300, top = 8;
  const H = top + pairs.length * spacing + 12;
  const sec = P.PED_PAGE_S;
  const paths = useMemo(() => pairs.map((pr) => {
    const tr = P.pedTrace(pattern, pr, 100, { sleep, spasm });
    const lim = spacing * 2.6;
    return tr.map((u, i) => {
      const x = LW + (i / tr.length) * W;
      const y = P.clamp(-u / P.clamp(sens, 1, 100), -lim, lim);
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(2)}`;
    }).join(' ');
  }), [pairs, pattern, sens, sleep, spasm]);
  const barUv = sens <= 7 ? 50 : sens <= 15 ? 100 : 200;
  const barMm = barUv / P.clamp(sens, 1, 100);
  const cols = [BLUE, TEAL, RED, VIOLET];
  return (
    <div className="min-w-0 overflow-x-auto rounded-xl border bg-card">
      <svg viewBox={`0 0 ${LW + W + 4} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`Generated pediatric EEG: ${PED_PAT[pattern].name}`}>
        {pattern === 'gsw3' && <rect x={LW + (P.GSW_ON / sec) * W} y={top - 2} width={((P.GSW_OFF - P.GSW_ON) / sec) * W} height={H - top - 8} fill={AMBER} opacity={0.08} />}
        <g className="text-muted-foreground">
          {Array.from({ length: sec + 1 }, (_, i) => i).map((t) => <line key={t} x1={LW + (t / sec) * W} x2={LW + (t / sec) * W} y1={top - 2} y2={H - 10} stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.25} />)}
          {Array.from({ length: sec + 1 }, (_, i) => i).map((t) => <text key={`l${t}`} x={LW + (t / sec) * W} y={H - 6} fontSize={3} textAnchor="middle" fill="currentColor">{t}</text>)}
        </g>
        {pairs.map((pr, i) => {
          const y0 = top + spacing / 2 + i * spacing;
          return (
            <g key={pr.join('-')}>
              <text x={1} y={y0 + 1.2} fontSize={3.3} fill="currentColor" className="text-foreground">{pr[0]}-{pr[1]}</text>
              <path d={paths[i]} transform={`translate(0 ${y0})`} fill="none" stroke={cols[Math.floor(i / 4)]} strokeWidth={0.28} strokeLinejoin="round" />
            </g>
          );
        })}
        <g className="text-foreground">
          <line x1={LW + W - 8} x2={LW + W - 8} y1={H - 12} y2={H - 12 - barMm} stroke="currentColor" strokeWidth={0.5} />
          <line x1={LW + W - 38} x2={LW + W - 8} y1={H - 12} y2={H - 12} stroke="currentColor" strokeWidth={0.5} />
          <text x={LW + W - 9.5} y={H - 13 - barMm / 2} fontSize={3} textAnchor="end" fill="currentColor">{barUv} µV</text>
          <text x={LW + W - 23} y={H - 13.5} fontSize={3} textAnchor="middle" fill="currentColor">1 s</text>
        </g>
      </svg>
    </div>
  );
}
function PedsEeg() {
  const [pat, setPat] = useState<P.PedPattern>('cts');
  const [sens, setSens] = useState(PED_PAT.cts.sens);
  const [sleep, setSleep] = useState(true);
  const [spasm, setSpasm] = useState(false);
  const info = PED_PAT[pat];
  const pick = (p: P.PedPattern) => { setPat(p); setSens(PED_PAT[p].sens); };
  return (
    <Frame id="peds-eeg" title="Pediatric EEG patterns" sub="Generated 10-s pages, bipolar longitudinal (double banana), 30 mm/s. Learn the five patterns that name childhood syndromes." src={['pd-ed-iess-eeg', 'pd-ed-cae', 'pd-ed-selects', 'pd-ed-lgs', 'pd-ilae-neo2021']}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pattern">
        {(Object.keys(PED_PAT) as P.PedPattern[]).map((k) => (
          <button key={k} type="button" aria-pressed={pat === k} onClick={() => pick(k)} className={cn('rounded-full border px-2.5 py-1 text-xs', pat === k ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{PED_PAT[k].name}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Segmented value={String(sens)} onChange={(x) => setSens(Number(x))} options={[{ v: '7', l: '7' }, { v: '10', l: '10' }, { v: '15', l: '15' }, { v: '30', l: '30 µV/mm' }]} label="Sensitivity" />
        {pat === 'cts' && <Toggle label="Drowsy/asleep" on={sleep} onChange={setSleep} hint="Sleep activates the spikes" />}
        {pat === 'hyps' && <Toggle label="Capture a spasm" on={spasm} onChange={setSpasm} hint="Electrodecrement at 5.3-7.3 s" />}
      </div>
      <div className="mt-3"><PedEegPage pattern={pat} sens={sens} sleep={sleep} spasm={spasm} /></div>
      <div className="mt-3 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
        <div className="font-semibold">How to recognize it</div>
        <Bullets items={info.how} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Synthetic teaching traces, deterministic for each setting; not real recordings. Rows: left temporal, left parasagittal, right parasagittal, right temporal.</p>
    </Frame>
  );
}

/* ───────────── IESS pathway */
function SpasmPathway() {
  const [tsc, setTsc] = useState(false);
  const [w, setW] = useState(7.5);
  const [len, setLen] = useState(67);
  const [vgb, setVgb] = useState(100);
  const [day7, setDay7] = useState(false);
  const [resp, setResp] = useState<'yes' | 'no'>('yes');
  const pred = P.predIess(day7);
  const v = P.vgbDose(w, vgb);
  const a = P.acthDose(w, len);
  const steps = [
    { t: 'Recognize', d: 'Clusters of brief flexor or extensor spasms, often on waking; plateau or regression.' },
    { t: 'EEG within days', d: 'Awake and sleep EEG: hypsarrhythmia, ictal electrodecrement.' },
    { t: 'Etiology', d: 'Wood lamp skin exam for TSC, MRI, genetics, metabolic screen.' },
    { t: 'Treat now', d: tsc ? 'TSC: vigabatrin first line.' : 'Hormonal: prednisolone (or ACTH/tetracosactide); ICISS added vigabatrin.' },
    { t: 'Day 14 review', d: 'Spasm count and repeat EEG about 2 weeks after starting.' },
  ];
  return (
    <Frame id="spasm-pathway" title="Infantile epileptic spasms: the 2-week pathway" sub="From the first cluster to the day-14 EEG, with doses." src={['pd-rch-is', 'pd-iciss2017', 'pd-iciss2023', 'pd-vgb-label', 'pd-acthar', 'pd-aan2012']}>
      <svg viewBox="0 0 360 74" className="h-auto w-full" role="img" aria-label="Pathway steps">
        {steps.map((s, i) => (
          <g key={s.t}>
            <circle cx={30 + i * 75} cy={22} r={14} fill={i === 3 ? (tsc ? VIOLET : BLUE) : 'currentColor'} opacity={i === 3 ? 0.9 : 0.15} />
            <text x={30 + i * 75} y={26} fontSize={11} textAnchor="middle" fill="currentColor" fontWeight={700}>{i + 1}</text>
            {i < steps.length - 1 && <line x1={46 + i * 75} x2={89 + i * 75} y1={22} y2={22} stroke="currentColor" strokeOpacity={0.4} />}
            <text x={30 + i * 75} y={50} fontSize={8.5} textAnchor="middle" fill="currentColor">{s.t}</text>
          </g>
        ))}
        <text x={180} y={68} fontSize={7.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Shorter lag to treatment possibly improves long-term development (AAN 2012)</text>
      </svg>
      <ol className="mt-1 grid gap-1 text-sm sm:grid-cols-2">{steps.map((s, i) => <li key={s.t}><b>{i + 1}. {s.t}:</b> {s.d}</li>)}</ol>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="space-y-3">
          <Toggle label="Tuberous sclerosis complex" on={tsc} onChange={setTsc} hint="Hypopigmented macules, cardiac rhabdomyoma, cortical tubers" />
          <Slider label="Weight" value={w} min={3} max={15} step={0.5} unit=" kg" onChange={setW} />
          <Slider label="Length" value={len} min={45} max={95} unit=" cm" onChange={setLen} hint={`BSA ${fmt(a.bsa, 2)} m² (Mosteller)`} />
        </div>
        <div className="grid content-start gap-2">
          {!tsc && (
            <div className="rounded-xl border p-3 text-sm">
              <div className="font-semibold">Prednisolone (ICISS/UKISS)</div>
              <Toggle label="Spasms still present on day 7" on={day7} onChange={setDay7} />
              <div className="mt-1 grid grid-cols-2 gap-2"><Stat label="Daily dose" value={`${pred} mg`} tone={day7 ? AMBER : undefined} /><Stat label="Regimen" value={day7 ? '20 mg TID' : '10 mg QID'} /></div>
              <p className="mt-1 text-xs text-muted-foreground">Fixed dose, not per kg. 2 weeks, then taper; stop after day 29. Monitor BP, glucose and weight twice weekly.</p>
            </div>
          )}
          {!tsc && (
            <div className="rounded-xl border p-3 text-sm">
              <div className="font-semibold">ACTH (US label, &lt;2 y)</div>
              <div className="mt-1 grid grid-cols-2 gap-2"><Stat label="Per dose IM, twice daily" value={`${a.perDoseU} U`} /><Stat label="Per day" value={`${a.dailyU} U`} /></div>
              <p className="mt-1 text-xs text-muted-foreground">75 U/m² twice daily for 2 weeks, then a 2-week taper. AAN 2012: low-dose ACTH probably as effective as high-dose. UK alternative: tetracosactide depot 0.5 mg on alternate days.</p>
            </div>
          )}
          <div className={cn('rounded-xl border p-3 text-sm', tsc && 'border-violet-500/60')}>
            <div className="font-semibold">Vigabatrin {tsc ? '(first line in TSC)' : '(add-on, ICISS)'}</div>
            <Slider label="Target" value={vgb} min={50} max={150} step={25} unit=" mg/kg/day" onChange={setVgb} />
            <div className="mt-1 grid grid-cols-3 gap-2"><Stat label="Per day" value={`${v.dailyMg} mg`} /><Stat label="Per dose (BID)" value={`${v.perDoseMg} mg`} /><Stat label="Days to target" value={P.vgbDaysToTarget(vgb)} /></div>
            <p className="mt-1 text-xs text-muted-foreground">Start 50 mg/kg/day; +25-50 mg/kg/day every 3 days; max 150 mg/kg/day. Boxed warning: permanent vision loss; vision checks at baseline and every 3 months; REMS.</p>
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-xl border p-3">
        <Segmented value={resp} onChange={setResp} options={[{ v: 'yes', l: 'Spasm-free, EEG improved' }, { v: 'no', l: 'Spasms persist' }]} label="Day-14 response" />
        <div className="mt-2" aria-live="polite">
          {resp === 'yes'
            ? <Verdict tone="ok" title="Electroclinical response">Complete the course and taper steroids (hydrocortisone cover if vomiting; delay vaccines until 1 month after stopping prednisolone). Keep vigabatrin vision monitoring if used.</Verdict>
            : <Verdict tone="warn" title="Non-response: escalate with neurology">Confirm adherence and dose; repeat EEG; review the cause (surgical lesion, metabolic). The guideline sources do not define the second step; common practice is to add or switch to the other first-line class.</Verdict>}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Neonatal seizure loading */
function NeonatalSeizure() {
  const [w, setW] = useState(3.2);
  const [extra, setExtra] = useState(0);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const pb = P.pbLoad(w, extra);
  const CAUSES = [
    'Glucose (point of care now)', 'Calcium and magnesium', 'Sodium', 'Hypoxic-ischemic encephalopathy: cooling criteria (≥36 wk, ≤6 h)',
    'Infection: blood culture and LP', 'Stroke or hemorrhage: brain imaging (MRI)',
    'Family history of neonatal seizures: likely channelopathy - phenytoin or carbamazepine first', 'Refractory after second line: pyridoxine trial',
  ];
  return (
    <Frame id="neonatal-seizure" title="Neonatal seizure: load and look for the cause" sub="Phenobarbital first (ILAE 2023, NEOLEV2), confirmed and tracked on EEG." src={['pd-ilae-neo2023', 'pd-neolev2', 'pd-ilae-neo2021', 'pd-shankaran2005']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Weight" value={w} min={0.5} max={5} step={0.1} unit=" kg" onChange={(x) => setW(Math.round(x * 10) / 10)} />
          <Segmented value={String(extra)} onChange={(x) => setExtra(Number(x))} options={[{ v: '0', l: 'Load only' }, { v: '10', l: '+10 mg/kg' }, { v: '20', l: '+20 mg/kg' }]} label="Seizures persist after the first load?" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Load 20 mg/kg IV over 15 min" value={`${fmt(pb.load, 1)} mg`} />
            <Stat label="Additional" value={`${fmt(pb.extra, 1)} mg`} />
            <Stat label="Total (cap 40 mg/kg)" value={`${fmt(pb.total, 1)} mg`} tone={pb.totalMgKg >= 40 ? AMBER : undefined} />
            <Stat label="Maintenance 1.5 mg/kg q8h" value={`${fmt(pb.maint, 1)} mg`} />
          </div>
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <div className="font-semibold">Second line</div>
            <Bullets items={[`Levetiracetam 40 mg/kg (${fmt(P.levLoad(w), 0)} mg), then 20 mg/kg (total ${fmt(P.levLoad(w, true), 0)} mg) as in NEOLEV2; preferred with cardiac disease.`, 'Or phenytoin, midazolam or lidocaine.', 'NEOLEV2 24-h seizure freedom: phenobarbital 80% vs levetiracetam 28%.']} />
          </div>
        </div>
        <div>
          <Plot w={340} h={150} x={[0, 45]} y={[0, 3]} xTicks={[0, 20, 40]} xLabel="Cumulative phenobarbital (mg/kg)" title="Dose ladder">
            {(sx, sy) => (
              <g>
                <rect x={sx(0)} y={sy(2.6)} width={sx(20) - sx(0)} height={sy(1.8) - sy(2.6)} fill={BLUE} opacity={0.8} />
                <text x={sx(10)} y={sy(2.1)} fontSize={9} textAnchor="middle" fill="white">Load 20</text>
                <rect x={sx(20)} y={sy(2.6)} width={Math.max(0, sx(pb.totalMgKg) - sx(20))} height={sy(1.8) - sy(2.6)} fill={AMBER} opacity={0.85} />
                <line x1={sx(40)} x2={sx(40)} y1={sy(2.9)} y2={sy(0.2)} stroke={RED} strokeDasharray="3 3" />
                <text x={sx(40)} y={sy(0.9)} fontSize={8} textAnchor="middle" fill={RED}>40 mg/kg cap</text>
                <text x={sx(pb.totalMgKg)} y={sy(1.3)} fontSize={9} textAnchor="middle" fill="currentColor" fontWeight={700}>{pb.totalMgKg} mg/kg</text>
              </g>
            )}
          </Plot>
          <div className="mt-2 text-sm font-semibold">Causes checklist</div>
          <div className="mt-1 grid gap-1.5">
            {CAUSES.map((c) => <Item key={c} label={c} on={!!checks[c]} onChange={(x) => setChecks({ ...checks, [c]: x })} />)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">{Object.values(checks).filter(Boolean).length} of {CAUSES.length} checked. After acute provoked seizures, stop antiseizure drugs before discharge (ILAE 2023).</p>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ Topic 3: the floppy infant */

/* ───────────── Floppy infant localizer */
const FL_BASE: P.FloppyInput = { antigravity: false, reflexes: 'reduced', alert: true, dysmorphic: false, seizures: false, tongueFasc: true, ptosis: false, constipationBulbar: false, facialWeak: false, maternalMg: false, poorSuckNeonate: false };
const FL_PRESETS: Record<string, { l: string; v: P.FloppyInput }> = {
  sma: { l: 'Alert, frog-legged, fasciculating tongue', v: FL_BASE },
  pws: { l: 'Neonate, poor suck, strong reflexes', v: { ...FL_BASE, antigravity: true, reflexes: 'normal', tongueFasc: false, poorSuckNeonate: true, dysmorphic: true } },
  bot: { l: '3 mo, constipated, ptosis', v: { ...FL_BASE, tongueFasc: false, ptosis: true, constipationBulbar: true, facialWeak: true } },
  hie: { l: 'Seizures, brisk reflexes', v: { ...FL_BASE, antigravity: true, reflexes: 'brisk', alert: false, seizures: true, tongueFasc: false } },
};
/** Neuraxis ladder with the active level highlighted. */
function Ladder({ level }: { level: P.Level }) {
  const rows: { k: P.Level | 'nerve'; l: string; d: string }[] = [
    { k: 'central', l: 'Brain', d: 'HIE, chromosomal, Prader-Willi, malformation' },
    { k: 'anterior horn', l: 'Anterior horn cell', d: 'SMA' },
    { k: 'nerve', l: 'Peripheral nerve', d: 'Rare in infants (hereditary neuropathy)' },
    { k: 'neuromuscular junction', l: 'Neuromuscular junction', d: 'Botulism, transient neonatal MG, congenital myasthenic syndromes' },
    { k: 'muscle', l: 'Muscle', d: 'Congenital myopathy or dystrophy, Pompe' },
  ];
  return (
    <svg viewBox="0 0 300 178" className="h-auto w-full" role="img" aria-label={`Localization: ${level}`}>
      {rows.map((r, i) => {
        const on = r.k === level || (level === 'peripheral (level unclear)' && i > 0);
        return (
          <g key={r.l}>
            <rect x={6} y={6 + i * 34} width={288} height={28} rx={7} fill={on ? (i === 0 ? BLUE : AMBER) : 'currentColor'} opacity={on ? 0.25 : 0.06} stroke={on ? (i === 0 ? BLUE : AMBER) : 'none'} />
            <text x={16} y={19 + i * 34} fontSize={10} fontWeight={700} fill="currentColor">{r.l}</text>
            <text x={16} y={30 + i * 34} fontSize={8} fill="currentColor" className="text-muted-foreground">{r.d}</text>
          </g>
        );
      })}
    </svg>
  );
}
function FloppyLocalizer() {
  const [v, setV] = useState<P.FloppyInput>(FL_BASE);
  const set = <K extends keyof P.FloppyInput>(k: K, x: P.FloppyInput[K]) => setV((o) => ({ ...o, [k]: x }));
  const r = P.floppy(v);
  return (
    <Frame id="floppy-localizer" title="Floppy infant localizer" sub="Is it the brain or the motor unit? Then which part of the motor unit, and the first test." src={['pd-hypotonia-sp', 'pd-gr-sma', 'pd-cdc-botulism', 'pd-tnmg2024']}>
      <Chips label="Presets" items={Object.entries(FL_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} onPick={(k) => setV(FL_PRESETS[k].v)} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Item label="Moves limbs against gravity" on={v.antigravity} onChange={(x) => set('antigravity', x)} />
          <Segmented value={v.reflexes} onChange={(x) => set('reflexes', x)} options={[{ v: 'brisk', l: 'Brisk' }, { v: 'normal', l: 'Normal' }, { v: 'reduced', l: 'Reduced/absent' }]} label="Reflexes" />
          <Item label="Alert, social, tracks faces" on={v.alert} onChange={(x) => set('alert', x)} />
          <Item label="Dysmorphic features" on={v.dysmorphic} onChange={(x) => set('dysmorphic', x)} />
          <Item label="Seizures" on={v.seizures} onChange={(x) => set('seizures', x)} />
          <Item label="Tongue fasciculations" on={v.tongueFasc} onChange={(x) => set('tongueFasc', x)} />
          <Item label="Ptosis or ophthalmoplegia" on={v.ptosis} onChange={(x) => set('ptosis', x)} />
          <Item label="Constipation, weak cry, then bulbar and descending weakness" on={v.constipationBulbar} onChange={(x) => set('constipationBulbar', x)} danger />
          <Item label="Facial weakness" on={v.facialWeak} onChange={(x) => set('facialWeak', x)} />
          <Item label="Mother has myasthenia gravis" on={v.maternalMg} onChange={(x) => set('maternalMg', x)} />
          <Item label="Neonate with poor suck and feeding" on={v.poorSuckNeonate} onChange={(x) => set('poorSuckNeonate', x)} />
        </div>
        <div>
          <div className="mb-2 grid grid-cols-2 gap-2"><Stat label="Central points" value={r.c} tone={BLUE} /><Stat label="Peripheral points" value={r.p} tone={AMBER} /></div>
          <Ladder level={r.level} />
          <div className="mt-2" aria-live="polite">
            <Verdict tone={r.kind === 'central' ? 'info' : r.kind === 'mixed' ? 'warn' : 'stop'} title={r.kind === 'central' ? 'Central hypotonia (60-80% of cases)' : r.kind === 'mixed' ? 'Mixed: central and peripheral features' : `Peripheral: ${r.level}`}>
              <Bullets items={r.why} />
              <div className="mt-2 font-semibold">First tests</div>
              <Bullets items={r.tests} />
            </Verdict>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── SMA types and treatments */
const SMA_INFO: Record<P.SmaType, { name: string; onset: string; best: string; course: string }> = {
  0: { name: 'Type 0', onset: 'Prenatal', best: 'None', course: 'Weakness before birth; no motor milestones achieved.' },
  1: { name: 'Type I', onset: '<6 months', best: 'Sits only with support', course: 'Most die by 2 years without treatment.' },
  2: { name: 'Type II', onset: '6-18 months', best: 'Sits independently, never walks', course: '70% alive at 25 years.' },
  3: { name: 'Type III', onset: '>18 months', best: 'Walks independently', course: 'Normal life span.' },
  4: { name: 'Type IV', onset: 'Adulthood', best: 'Normal motor milestones', course: 'Adult onset; mild course.' },
};
function SmaTypes() {
  const [copies, setCopies] = useState(2);
  const [onset, setOnset] = useState(3);
  const [ageY, setAgeY] = useState(0.5);
  const tC = P.smaTypeByCopies(copies);
  const tO = P.smaTypeByOnset(onset);
  const ageM = ageY * 12;
  const tx = [
    { n: 'Nusinersen (Spinraza)', how: 'Intrathecal ASO, SMN2 splicing', age: 'All ages', dose: '12 mg: 4 loading doses (days 0, 14, 28, 58), then every 4 months. High-dose option (Mar 2026): 50 mg ×2, 14 days apart, then 28 mg every 4 months. Check platelets, coagulation, urine protein before each dose.', ok: true },
    { n: 'Onasemnogene IV (Zolgensma)', how: 'One-time AAV9 SMN1 gene therapy', age: '<2 years', dose: '1.1 × 10¹⁴ vg/kg IV over 60 min once; prednisolone 1 mg/kg/day from the day before, 30 days then taper. Boxed warning: acute serious liver injury/failure.', ok: ageM < 24 },
    { n: 'Onasemnogene IT (Itvisma)', how: 'One-time intrathecal gene therapy', age: '≥2 years incl. adults (Nov 2025)', dose: 'Single fixed intrathecal dose, not weight-based; hepatotoxicity boxed warning retained.', ok: ageM >= 24 },
    { n: 'Risdiplam (Evrysdi)', how: 'Oral SMN2 splicing modifier, daily', age: 'All ages (from birth since 2022)', dose: '5 mg tablet for ≥2 years and >20 kg (Feb 2025); oral solution otherwise.', ok: true },
  ];
  return (
    <Frame id="sma-types" title="SMA: copy number, type and treatment" sub="SMN1 is absent (exon 7 deleted in >95%); SMN2 copies set the severity; newborn screening finds babies before weakness." src={['pd-gr-sma', 'pd-calucho2018', 'pd-rusp2018', 'pd-nus-label', 'pd-nus-hd', 'pd-zol-label', 'pd-itvisma', 'pd-ris-tab', 'pd-ris-2022']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Slider label="SMN2 copy number" value={copies} min={1} max={5} onChange={setCopies} hint="More SMN2 copies, more full-length SMN protein, milder disease (a correlation, not a rule)" />
          <svg viewBox="0 0 300 50" className="h-auto w-full" role="img" aria-label={`${copies} SMN2 copies`}>
            <rect x={4} y={8} width={60} height={22} rx={4} fill={RED} opacity={0.15} stroke={RED} strokeDasharray="4 3" />
            <text x={34} y={23} fontSize={9} textAnchor="middle" fill={RED}>SMN1 ✕</text>
            {Array.from({ length: copies }, (_, i) => (
              <g key={i}><rect x={76 + i * 44} y={8} width={38} height={22} rx={4} fill={GREEN} opacity={0.75} /><text x={95 + i * 44} y={23} fontSize={9} textAnchor="middle" fill="white">SMN2</text></g>
            ))}
            <text x={150} y={44} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">SMN2 makes a little SMN protein; ≥3 copies usually mean milder disease</text>
          </svg>
          <Slider label="Age at symptom onset" value={onset} min={-1} max={240} unit=" months" onChange={setOnset} hint={onset < 0 ? 'Prenatal' : undefined} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Most likely by copies" value={SMA_INFO[tC].name} />
            <Stat label="Type by onset" value={SMA_INFO[tO].name} tone={tC === tO ? GREEN : AMBER} />
          </div>
          <Verdict tone={tC === tO ? 'ok' : 'info'} title={`${SMA_INFO[tO].name}: ${SMA_INFO[tO].best}`}>
            Onset {SMA_INFO[tO].onset}. {SMA_INFO[tO].course}{tC !== tO && ' Copy number and onset disagree here: classify by onset and best milestone; copy number is a correlation (4 copies → type III in 88%).'}
          </Verdict>
        </div>
        <div>
          <Plot w={340} h={170} x={[0, 36]} y={[0, 5]} xTicks={[0, 6, 12, 18, 24, 36]} xLabel="Age (months)" title="Natural history: best motor milestone by type">
            {(sx, sy) => (
              <g>
                {([1, 2, 3] as const).map((t, i) => {
                  const end = t === 1 ? 6 : t === 2 ? 18 : 36;
                  const st = t === 1 ? 0 : t === 2 ? 6 : 18;
                  return (
                    <g key={t}>
                      <rect x={sx(st)} y={sy(4.4 - i * 1.4)} width={sx(end) - sx(st)} height={sy(3.4) - sy(4.4)} fill={[RED, AMBER, GREEN][i]} opacity={t === tO ? 0.75 : 0.25} />
                      <text x={sx(st) + 3} y={sy(3.75 - i * 1.4)} fontSize={9} fill="currentColor">{SMA_INFO[t].name} onset · {SMA_INFO[t].best.toLowerCase()}</text>
                    </g>
                  );
                })}
                <line x1={sx(4)} x2={sx(4)} y1={sy(5)} y2={sy(0)} stroke="currentColor" strokeDasharray="2 3" opacity={0.5} />
                <text x={sx(4) + 2} y={sy(0.3)} fontSize={7.5} fill="currentColor">4 mo: head steady</text>
                <line x1={sx(9)} x2={sx(9)} y1={sy(5)} y2={sy(0)} stroke="currentColor" strokeDasharray="2 3" opacity={0.5} />
                <text x={sx(9) + 2} y={sy(0.7)} fontSize={7.5} fill="currentColor">9 mo: sits</text>
                <line x1={sx(18)} x2={sx(18)} y1={sy(5)} y2={sy(0)} stroke="currentColor" strokeDasharray="2 3" opacity={0.5} />
                <text x={sx(18) + 2} y={sy(0.3)} fontSize={7.5} fill="currentColor">18 mo: walks</text>
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">Milestones: CDC/AAP 2022, age by which most (≥75%) children do it. SMA joined the US newborn screening panel (RUSP) on 2 July 2018.</p>
        </div>
      </div>
      <div className="mt-3">
        <Slider label="Child's age now" value={ageY} min={0} max={18} step={0.5} unit=" y" onChange={setAgeY} />
        <div className="mt-2 grid gap-2 sm:grid-cols-2" aria-live="polite">
          {tx.map((t) => (
            <div key={t.n} className={cn('rounded-xl border p-3 text-sm', t.ok ? 'border-emerald-500/50' : 'opacity-60')}>
              <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{t.n}</span><span className={cn('shrink-0 rounded px-1.5 text-xs', t.ok ? 'bg-emerald-600 text-white' : 'bg-muted')}>{t.ok ? 'age fits' : 'not at this age'}</span></div>
              <div className="text-xs text-muted-foreground">{t.how} · {t.age}</div>
              <p className="mt-1">{t.dose}</p>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── DMD timeline */
function DmdTimeline() {
  const [age, setAge] = useState(8);
  const [st, setSt] = useState<P.DmdSteroid>('deflazacort');
  const due = P.dmdDue(age, st);
  const loa = P.DMD_LOA[st];
  return (
    <Frame id="dmd-timeline" title="Duchenne across the lifespan" sub="Natural history, the effect of steroids on walking, and what Care Considerations 2018 asks for at each age." src={['pd-dmd-cc1', 'pd-dmd-cc2', 'pd-gr-dmd', 'pd-elevidys', 'pd-givinostat', 'pd-vamorolone', 'pd-ajmc-dmd', 'pd-essence']}>
      <Segmented value={st} onChange={setSt} options={[{ v: 'none', l: 'Steroids <1 y' }, { v: 'prednisone', l: 'Daily prednisone' }, { v: 'deflazacort', l: 'Daily deflazacort' }]} label="Glucocorticoid exposure" />
      <div className="mt-2 min-w-0 overflow-x-auto">
        <Plot w={360} h={200} x={[0, 30]} y={[0, 6]} xTicks={[0, 5, 10, 15, 20, 25, 30]} xLabel="Age (years)" title="DMD timeline">
          {(sx, sy) => {
            const lane = (i: number) => sy(5.4 - i);
            return (
              <g fontSize={8.5}>
                <rect x={sx(0)} y={lane(0) - 6} width={sx(loa) - sx(0)} height={12} fill={GREEN} opacity={0.6} />
                <rect x={sx(loa)} y={lane(0) - 6} width={sx(30) - sx(loa)} height={12} fill={AMBER} opacity={0.35} />
                <text x={sx(0.3)} y={lane(0) + 3} fill="currentColor">Walking → wheelchair at mean {loa} y</text>
                {(['none', 'prednisone', 'deflazacort'] as const).map((k) => <circle key={k} cx={sx(P.DMD_LOA[k])} cy={lane(0)} r={k === st ? 4 : 2.5} fill="currentColor" opacity={k === st ? 1 : 0.4} />)}
                <rect x={sx(1)} y={lane(1) - 6} width={sx(5) - sx(1)} height={12} fill={BLUE} opacity={0.4} />
                <text x={sx(1.2)} y={lane(1) + 3} fill="currentColor">Delayed milestones, Gowers, calves</text>
                <rect x={sx(5)} y={lane(2) - 6} width={sx(30) - sx(5)} height={12} fill={TEAL} opacity={0.3} />
                <text x={sx(5.3)} y={lane(2) + 3} fill="currentColor">Spirometry from 5-6 y; ventilation support when FVC &lt;50%</text>
                <rect x={sx(10)} y={lane(3) - 6} width={sx(30) - sx(10)} height={12} fill={RED} opacity={0.25} />
                <text x={sx(10.3)} y={lane(3) + 3} fill="currentColor">ACEI/ARB by 10 y; cardiomyopathy ~1/3 by 14, all after 18</text>
                <rect x={sx(0)} y={lane(4) - 6} width={sx(30) - sx(0)} height={12} fill={VIOLET} opacity={0.2} />
                <text x={sx(0.3)} y={lane(4) + 3} fill="currentColor">Steroids before decline, continue after loss of ambulation</text>
                <line x1={sx(age)} x2={sx(age)} y1={sy(6)} y2={sy(0)} stroke="currentColor" strokeWidth={2} />
                <text x={sx(age) + 2} y={sy(0.15)} fontSize={9} fontWeight={700} fill="currentColor">{age} y</text>
              </g>
            );
          }}
        </Plot>
      </div>
      <Slider label="Age" value={age} min={0} max={30} step={0.5} unit=" y" onChange={setAge} />
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Verdict tone={due.ambulant ? 'ok' : 'warn'} title={`At ${age} y: ${due.ambulant ? 'likely still walking' : 'likely non-ambulatory'} (${st === 'none' ? 'no steroids' : `daily ${st}`})`}>
          <Bullets items={due.items} />
          <div className="mt-1 text-xs">Steroid doses in trials: prednisone 0.75 mg/kg/day, deflazacort 0.9 mg/kg/day. Assisted cough and nocturnal ventilation when FVC &lt;50% or peak cough flow &lt;270 L/min.</div>
        </Verdict>
        <div className="rounded-xl border p-3 text-sm">
          <div className="font-semibold">Disease-modifying drugs (status Dec 2026)</div>
          <Bullets items={[
            'Vamorolone (Agamree): dissociative steroid, ≥2 y, 6 mg/kg/day (max 300 mg).',
            'Givinostat (Duvyzat): HDAC inhibitor, ≥6 y, any variant (2024); watch platelets, triglycerides.',
            'Exon skipping, all still accelerated approval: eteplirsen (exon 51), golodirsen and viltolarsen (53), casimersen (45). ESSENCE missed its primary endpoint; decision due 28 Feb 2027.',
            'Delandistrogene (Elevidys) gene therapy: since Nov 2025 only ambulatory ≥4 y; boxed warning for acute liver failure after deaths in non-ambulatory boys.',
          ]} />
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Gowers maneuver */
type Pose = { hip: [number, number]; sh: [number, number]; head: [number, number]; hand: [number, number]; knee: [number, number]; foot: [number, number] };
const POSES: Pose[] = [
  { hip: [120, 150], sh: [70, 150], head: [52, 146], hand: [60, 168], knee: [150, 165], foot: [185, 168] },
  { hip: [125, 120], sh: [80, 140], head: [62, 138], hand: [78, 168], knee: [130, 155], foot: [150, 168] },
  { hip: [120, 95], sh: [95, 135], head: [82, 138], hand: [100, 168], knee: [118, 132], foot: [122, 168] },
  { hip: [118, 92], sh: [104, 108], head: [96, 98], hand: [117, 128], knee: [118, 130], foot: [120, 168] },
  { hip: [118, 92], sh: [112, 72], head: [110, 58], hand: [118, 104], knee: [119, 130], foot: [120, 168] },
  { hip: [118, 92], sh: [118, 56], head: [118, 40], hand: [124, 96], knee: [119, 130], foot: [120, 168] },
];
const POSE_TEXT = ['Prone on the floor', 'Up onto hands and knees', 'Wide stance, bottom raised first', 'Hands push on the knees', 'Hands "climb" up the thighs', 'Upright: hip extensors too weak to do it alone'];
function lerpPose(a: Pose, b: Pose, f: number): Pose {
  const l = (p: [number, number], q: [number, number]): [number, number] => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  return { hip: l(a.hip, b.hip), sh: l(a.sh, b.sh), head: l(a.head, b.head), hand: l(a.hand, b.hand), knee: l(a.knee, b.knee), foot: l(a.foot, b.foot) };
}
function Gowers() {
  const { phase, setPhase, playing, setPlaying } = useAnim(6000);
  const n = POSES.length - 1;
  const pos = Math.min(n, phase * (n + 0.8));
  const i = Math.min(n - 1, Math.floor(pos));
  const pose = lerpPose(POSES[i], POSES[i + 1], Math.min(1, pos - i));
  const step = Math.min(n, Math.round(pos));
  const seg = (a: [number, number], b: [number, number], k: string) => <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="currentColor" strokeWidth={5} strokeLinecap="round" />;
  return (
    <Frame id="gowers" title="Gowers maneuver" sub="Proximal (hip girdle) weakness: the child uses the arms to climb up the legs to stand." src={['pd-gr-dmd', 'pd-dmd-cc1']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <svg viewBox="0 0 240 180" className="h-auto w-full max-w-md" role="img" aria-label={`Gowers maneuver, step ${step + 1}: ${POSE_TEXT[step]}`}>
            <line x1={10} y1={170} x2={230} y2={170} stroke="currentColor" strokeOpacity={0.4} />
            <g className="text-foreground">
              {seg(pose.hip, pose.sh, 'trunk')}
              {seg(pose.sh, pose.hand, 'arm')}
              {seg(pose.hip, pose.knee, 'thigh')}
              {seg(pose.knee, pose.foot, 'leg')}
              <circle cx={pose.head[0]} cy={pose.head[1]} r={9} fill="currentColor" />
            </g>
            <ellipse cx={(pose.knee[0] + pose.foot[0]) / 2} cy={(pose.knee[1] + pose.foot[1]) / 2} rx={5} ry={9} fill={AMBER} opacity={0.6} transform={`rotate(${(Math.atan2(pose.foot[1] - pose.knee[1], pose.foot[0] - pose.knee[0]) * 180) / Math.PI - 90} ${(pose.knee[0] + pose.foot[0]) / 2} ${(pose.knee[1] + pose.foot[1]) / 2})`} />
            <circle cx={pose.hand[0]} cy={pose.hand[1]} r={4} fill={RED} />
          </svg>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? 'Pause' : 'Play'}</Button>
            <Button variant="outline" onClick={() => { setPhase(0); }} aria-label="Restart"><RotateCcw className="h-4 w-4" /></Button>
          </div>
          <Slider label="Step" value={step + 1} min={1} max={POSES.length} onChange={(x) => { setPlaying(false); setPhase((x - 1) / (n + 0.8)); }} />
        </div>
        <div className="space-y-2 text-sm">
          <ol className="space-y-1">{POSE_TEXT.map((t, k) => <li key={t} className={cn('rounded-lg px-2 py-1', k === step && 'bg-primary/10 font-semibold')}>{k + 1}. {t}</li>)}</ol>
          <Verdict tone="info" title="What it means">
            A positive Gowers sign shows weak hip and thigh extensors. It is classic for Duchenne (with firm, enlarged calves, shown in amber) but not specific: any cause of proximal leg weakness can produce it. Next: creatine kinase, then dystrophin gene testing.
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ Topic 4: pediatric head */

/* ───────────── PECARN head trauma */
const PEC_NONE: P.PecarnInput = { band: 'under2', gcs14OrAms: false, skullFx: false, loc: false, severeMech: false, hematomaNonFrontal: false, notActingNormal: false, vomiting: false, severeHeadache: false };
const PEC_PRESETS: Record<string, { l: string; v: P.PecarnInput }> = {
  vlr: { l: '10 mo, couch fall, well', v: PEC_NONE },
  hem: { l: '14 mo, parietal hematoma', v: { ...PEC_NONE, hematomaNonFrontal: true } },
  vom: { l: '6 y, vomited twice', v: { ...PEC_NONE, band: 'over2', vomiting: true } },
  ams: { l: '9 y, repetitive questions', v: { ...PEC_NONE, band: 'over2', gcs14OrAms: true } },
};
function PecarnHead() {
  const [v, setV] = useState<P.PecarnInput>(PEC_NONE);
  const set = <K extends keyof P.PecarnInput>(k: K, x: P.PecarnInput[K]) => setV((o) => ({ ...o, [k]: x }));
  const r = P.pecarn(v);
  const u2 = v.band === 'under2';
  const risks = P.PECARN_RISK[v.band];
  const tierCol = [GREEN, AMBER, RED];
  const nodes = [
    { y: 18, t: u2 ? 'GCS 14, altered mental status, or palpable skull fracture?' : 'GCS 14, altered mental status, or signs of basilar skull fracture?', yes: 'CT recommended', risk: risks[2], tier: 2 },
    { y: 78, t: u2 ? 'Occipital/parietal/temporal hematoma, LOC ≥5 s, severe mechanism, or not acting normally?' : 'Any LOC, vomiting, severe mechanism, or severe headache?', yes: 'Observation vs CT', risk: risks[1], tier: 1 },
  ];
  return (
    <Frame id="pecarn-head" title="PECARN head trauma rule" sub="Children <18 y, GCS 14-15, within 24 h of head trauma: who needs a CT, who can be observed, who can go home." src={['pd-kuppermann2009', 'pd-wikem-pecarn', 'pd-rowe2020', 'pd-radiopaedia-pecarn', 'pd-mdcalc-pecarn', 'pd-babl2017']}>
      <Chips label="Presets" items={Object.entries(PEC_PRESETS).map(([k, p]) => ({ v: k, l: p.l }))} onPick={(k) => setV(PEC_PRESETS[k].v)} />
      <div className="mt-3"><Segmented value={v.band} onChange={(x) => setV({ ...PEC_NONE, band: x })} options={[{ v: 'under2', l: 'Younger than 2 y' }, { v: 'over2', l: '2 y and older' }]} label="Age" /></div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <div className="text-xs font-semibold uppercase text-rose-600 dark:text-rose-400">High risk</div>
          <Item label="GCS 14 or altered mental status (agitation, somnolence, repetitive questioning, slow response)" on={v.gcs14OrAms} onChange={(x) => set('gcs14OrAms', x)} danger />
          <Item label={u2 ? 'Palpable skull fracture' : 'Signs of basilar skull fracture (hemotympanum, raccoon eyes, Battle sign, CSF leak)'} on={v.skullFx} onChange={(x) => set('skullFx', x)} danger />
          <div className="mt-1 text-xs font-semibold uppercase text-amber-600 dark:text-amber-400">Intermediate</div>
          {u2 && <Item label="Occipital, parietal or temporal scalp hematoma" on={v.hematomaNonFrontal} onChange={(x) => set('hematomaNonFrontal', x)} />}
          <Item label={u2 ? 'Loss of consciousness ≥5 s' : 'Any loss of consciousness'} on={v.loc} onChange={(x) => set('loc', x)} />
          {!u2 && <Item label="Vomiting" on={v.vomiting} onChange={(x) => set('vomiting', x)} />}
          <Item label={`Severe mechanism (ejection, rollover, death in vehicle; pedestrian or unhelmeted cyclist struck; fall >${u2 ? '3' : '5'} ft; high-impact object)`} on={v.severeMech} onChange={(x) => set('severeMech', x)} />
          {u2 && <Item label="Not acting normally per parent" on={v.notActingNormal} onChange={(x) => set('notActingNormal', x)} />}
          {!u2 && <Item label="Severe headache" on={v.severeHeadache} onChange={(x) => set('severeHeadache', x)} />}
        </div>
        <div>
          <svg viewBox="0 0 320 200" className="h-auto w-full" role="img" aria-label={`PECARN result: ${r.rec} risk ${r.risk}`}>
            {nodes.map((n) => {
              const active = r.tier === n.tier;
              const passed = r.tier < n.tier;
              return (
                <g key={n.y}>
                  <rect x={6} y={n.y} width={196} height={44} rx={8} fill="currentColor" opacity={passed ? 0.12 : 0.05} stroke={active ? tierCol[n.tier] : 'currentColor'} strokeOpacity={active ? 1 : 0.25} strokeWidth={active ? 2 : 1} />
                  <foreignObject x={10} y={n.y + 2} width={188} height={42}><div className="text-[9px] leading-tight">{n.t}</div></foreignObject>
                  <line x1={202} x2={224} y1={n.y + 22} y2={n.y + 22} stroke={tierCol[n.tier]} strokeWidth={active ? 2.5 : 1} />
                  <text x={213} y={n.y + 18} fontSize={7} textAnchor="middle" fill="currentColor">yes</text>
                  <rect x={224} y={n.y + 6} width={90} height={32} rx={6} fill={tierCol[n.tier]} opacity={active ? 0.85 : 0.25} />
                  <text x={269} y={n.y + 19} fontSize={8.5} textAnchor="middle" fill={active ? 'white' : 'currentColor'} fontWeight={700}>{n.yes}</text>
                  <text x={269} y={n.y + 31} fontSize={8.5} textAnchor="middle" fill={active ? 'white' : 'currentColor'}>ciTBI {n.risk}</text>
                  <line x1={104} x2={104} y1={n.y + 44} y2={n.y + 60} stroke="currentColor" strokeOpacity={0.5} />
                  <text x={110} y={n.y + 55} fontSize={7} fill="currentColor">no</text>
                </g>
              );
            })}
            <rect x={6} y={140} width={308} height={40} rx={8} fill={GREEN} opacity={r.tier === 0 ? 0.85 : 0.2} />
            <text x={160} y={157} fontSize={10} textAnchor="middle" fontWeight={700} fill={r.tier === 0 ? 'white' : 'currentColor'}>No predictors: CT not recommended</text>
            <text x={160} y={171} fontSize={9} textAnchor="middle" fill={r.tier === 0 ? 'white' : 'currentColor'}>ciTBI {risks[0]} (NPV {u2 ? '100% (1176/1176)' : '99.95% (3798/3800)'} in validation)</text>
          </svg>
          <div className="mt-2" aria-live="polite">
            <Verdict tone={r.tier === 2 ? 'stop' : r.tier === 1 ? 'warn' : 'ok'} title={`${r.rec.split(':')[0].replace(/\.$/, '')} (ciTBI ${r.risk})`}>
              {r.fired.length > 0 && <div>Fired: {r.fired.join('; ')}.</div>}
              {r.tier === 1 && <div className="mt-1">Decide by clinical experience, single versus multiple findings, worsening during observation, age and parental preference.</div>}
              {r.tier === 0 && <div>Discharge with head-injury return precautions.</div>}
            </Verdict>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">ciTBI: death from TBI, neurosurgery, intubation &gt;24 h, or admission ≥2 nights for TBI with CT findings. Derivation/validation 42,412 children. PREDICT (2017): PECARN sensitivity 100% (&lt;2 y) and 99.0% (≥2 y), higher than CATCH and CHALICE.</p>
    </Frame>
  );
}

/* ───────────── TEN-4-FACESp */
const REGION_LABEL: Record<P.Region, string> = {
  torso: 'Torso (chest, abdomen, back, buttocks, genitourinary)', ear: 'Ear', neck: 'Neck', frenulum: 'Frenulum', jaw: 'Angle of jaw', cheek: 'Cheek (fleshy)', eyelid: 'Eyelid', subconj: 'Subconjunctiva',
  forehead: 'Forehead', shin: 'Shin', knee: 'Knee', arm: 'Forearm', hand: 'Hand',
};
function Ten4Faces() {
  const [age, setAge] = useState(8);
  const [hit, setHit] = useState<P.Region[]>(['shin']);
  const [patterned, setPatterned] = useState(false);
  const r = P.ten4(age, hit, patterned);
  const tog = (k: P.Region) => setHit((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  const fillFor = (k: P.Region) => (hit.includes(k) ? (P.TEN4_REGIONS.includes(k) ? RED : BLUE) : 'currentColor');
  const opFor = (k: P.Region) => (hit.includes(k) ? 0.75 : 0.12);
  const zone = (k: P.Region, children: ReactNode) => (
    <g role="button" tabIndex={0} aria-label={`${REGION_LABEL[k]}${hit.includes(k) ? ', bruised' : ''}`} aria-pressed={hit.includes(k)} onClick={() => tog(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(k); } }} className="cursor-pointer" fill={fillFor(k)} fillOpacity={opFor(k)} stroke="currentColor" strokeOpacity={0.4}>
      {children}
    </g>
  );
  return (
    <Frame id="ten4-faces" title="TEN-4-FACESp bruising rule" sub="Children under 4 y with a bruise: tap where the bruises are. A positive screen needs an abuse evaluation, not a diagnosis." src={['pd-pierce2021']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <svg viewBox="0 0 300 230" className="mx-auto h-auto w-full max-w-sm" role="group" aria-label="Body map: tap a region">
            <text x={60} y={12} fontSize={9} textAnchor="middle" fill="currentColor">Body</text>
            {zone('neck', <><rect x={53} y={46} width={14} height={10} rx={3} /></>)}
            <circle cx={60} cy={32} r={15} fill="currentColor" opacity={0.1} />
            {zone('torso', <><rect x={40} y={56} width={40} height={66} rx={10} /></>)}
            {zone('arm', <><rect x={22} y={60} width={14} height={58} rx={6} /><rect x={84} y={60} width={14} height={58} rx={6} /></>)}
            {zone('hand', <><circle cx={29} cy={124} r={6} /><circle cx={91} cy={124} r={6} /></>)}
            {zone('knee', <><circle cx={50} cy={160} r={7} /><circle cx={70} cy={160} r={7} /></>)}
            {zone('shin', <><rect x={44} y={168} width={12} height={40} rx={5} /><rect x={64} y={168} width={12} height={40} rx={5} /></>)}
            <rect x={44} y={122} width={12} height={32} rx={5} fill="currentColor" opacity={0.1} /><rect x={64} y={122} width={12} height={32} rx={5} fill="currentColor" opacity={0.1} />
            <text x={215} y={12} fontSize={9} textAnchor="middle" fill="currentColor">Face (enlarged)</text>
            <ellipse cx={215} cy={95} rx={55} ry={70} fill="currentColor" opacity={0.06} />
            {zone('forehead', <><rect x={185} y={38} width={60} height={18} rx={8} /></>)}
            {zone('eyelid', <><ellipse cx={195} cy={70} rx={12} ry={5} /><ellipse cx={235} cy={70} rx={12} ry={5} /></>)}
            {zone('subconj', <><circle cx={195} cy={80} r={4} /><circle cx={235} cy={80} r={4} /></>)}
            {zone('cheek', <><ellipse cx={186} cy={104} rx={12} ry={14} /><ellipse cx={244} cy={104} rx={12} ry={14} /></>)}
            {zone('ear', <><ellipse cx={157} cy={92} rx={7} ry={15} /><ellipse cx={273} cy={92} rx={7} ry={15} /></>)}
            {zone('frenulum', <><rect x={207} y={126} width={16} height={8} rx={3} /></>)}
            {zone('jaw', <><path d="M168 130 q8 22 26 30 l4 -8 q-14 -8 -20 -26 z" /><path d="M262 130 q-8 22 -26 30 l-4 -8 q14 -8 20 -26 z" /></>)}
            <text x={215} y={185} fontSize={7.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Red = TEN-FACES region · blue = other</text>
          </svg>
          <div className="mt-2 flex flex-wrap gap-1">{hit.map((k) => <span key={k} className="rounded-full bg-muted px-2 py-0.5 text-xs">{REGION_LABEL[k]}</span>)}</div>
        </div>
        <div className="space-y-3">
          <Slider label="Age" value={age} min={0} max={60} unit=" months" onChange={setAge} hint="The rule applies under 48 months; any bruise counts at ≤4.99 months" />
          <Toggle label="Patterned bruise (bite, loop, slap, squeeze, grab, multilinear)" on={patterned} onChange={setPatterned} />
          <div aria-live="polite">
            {!r.applies
              ? <Verdict tone="info" title="Rule does not apply (≥4 y)">TEN-4-FACESp was derived and validated in children younger than 4.0 years with bruising. Use clinical judgment and a full history.</Verdict>
              : <Verdict tone={r.positive ? 'stop' : 'ok'} title={r.positive ? 'Positive TEN-4-FACESp screen' : 'Negative screen'}>
                  {r.positive ? <Bullets items={[...r.hits, 'Next: full abuse evaluation per local child protection pathway (skeletal survey, neuroimaging when indicated); report concerns as required by law.']} /> : 'No TEN-FACES region bruise, no patterned bruise, and older than 4.99 months. A negative screen does not exclude abuse if the history does not fit.'}
                </Verdict>}
          </div>
          <div className="rounded-xl bg-muted/60 p-3 text-xs">TEN: Torso, Ear, Neck. FACES: Frenulum, Angle of jaw, Cheeks (fleshy), Eyelids, Subconjunctivae. 4: any bruise anywhere at ≤4.99 months. p: patterned. Validation: sensitivity 95.6%, specificity 87.1%.</div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Head circumference z-score (WHO) */
function HeadCirc() {
  const [sex, setSex] = useState<P.Sex>('boy');
  const [age, setAge] = useState(12);
  const [hc, setHc] = useState(46.1);
  const z = P.hcZ(sex, age, hc);
  const pct = P.normCdf(z) * 100;
  const cat = P.hcCategory(z);
  const curves = [-3, -2, 0, 2, 3];
  const pts = (zz: number): [number, number][] => Array.from({ length: 61 }, (_, m) => [m, P.hcAtZ(sex, m, zz)]);
  const pathFor = (zz: number, sx: (v: number) => number, sy: (v: number) => number) => pts(zz).map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)},${sy(b).toFixed(1)}`).join(' ');
  return (
    <Frame id="head-circ" title="Head circumference z-score (WHO 0-5 y)" sub="Exact WHO LMS values for each month; z = (HC/M − 1)/S because L = 1 for head circumference." src={['pd-who-hc', 'pd-ashwal2009']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Segmented value={sex} onChange={setSex} options={[{ v: 'boy', l: 'Boy' }, { v: 'girl', l: 'Girl' }]} label="Sex" />
          <Slider label="Age" value={age} min={0} max={60} step={0.5} unit=" months" onChange={setAge} />
          <Slider label="Head circumference" value={hc} min={28} max={56} step={0.1} unit=" cm" onChange={(x) => setHc(Math.round(x * 10) / 10)} hint={`WHO median at this age: ${fmt(P.hcAtZ(sex, age, 0), 1)} cm; −2 SD ${fmt(P.hcAtZ(sex, age, -2), 1)}; +2 SD ${fmt(P.hcAtZ(sex, age, 2), 1)}`} />
          <div className="grid grid-cols-2 gap-2"><Stat label="z-score" value={fmt(z, 2)} tone={Math.abs(z) > 2 ? RED : GREEN} /><Stat label="Percentile" value={pct < 0.1 ? '<0.1' : pct > 99.9 ? '>99.9' : fmt(pct, 1)} /></div>
          <div aria-live="polite">
            <Verdict tone={cat.tone} title={cat.label}>
              {z < -3 && 'Severe microcephaly: imaging abnormal in about 80% (vs about 40% at −2 to −3 SD). MRI, genetic testing, and congenital infection screen.'}
              {z >= -3 && z < -2 && 'Microcephaly: plot serial measurements, check parental head sizes, development and neurologic exam; imaging yield 43-80%.'}
              {z > 2 && 'Macrocephaly: check the trend (crossing centiles?), fontanelle, development and parental head sizes; signs of raised pressure need urgent imaging.'}
              {Math.abs(z) <= 2 && 'One value inside ±2 SD is normal; the trend across visits matters more than one point.'}
            </Verdict>
          </div>
        </div>
        <div>
          <Plot w={340} h={240} x={[0, 60]} y={[28, 56]} xTicks={[0, 12, 24, 36, 48, 60]} yTicks={[30, 35, 40, 45, 50, 55]} xLabel="Age (months)" yLabel="Head circumference (cm)" title={`WHO head circumference for age, ${sex}s`}>
            {(sx, sy) => (
              <g>
                <path d={`${pathFor(2, sx, sy)} ${pts(-2).reverse().map(([a, b]) => `L${sx(a).toFixed(1)},${sy(b).toFixed(1)}`).join(' ')} Z`} fill={GREEN} opacity={0.1} />
                {curves.map((c) => <path key={c} d={pathFor(c, sx, sy)} fill="none" stroke={c === 0 ? GREEN : Math.abs(c) === 2 ? AMBER : RED} strokeWidth={c === 0 ? 1.8 : 1.1} strokeDasharray={Math.abs(c) === 3 ? '4 3' : undefined} />)}
                {curves.map((c) => <text key={`t${c}`} x={sx(60) - 2} y={sy(P.hcAtZ(sex, 60, c)) - 2} fontSize={8} textAnchor="end" fill="currentColor">{c > 0 ? `+${c}` : c}</text>)}
                <circle cx={sx(age)} cy={sy(P.clamp(hc, 28, 56))} r={5} fill={Math.abs(z) > 2 ? RED : BLUE} stroke="white" strokeWidth={1.5} />
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">Lines: median (green), ±2 SD (amber), ±3 SD (red, dashed). Definitions: microcephaly &lt; −2 SD, severe &lt; −3 SD; macrocephaly &gt; +2 SD.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Pediatric GCS */
const GCS_E = ['No response', 'To pain only', 'To voice', 'Spontaneously'];
const GCS_V_INF = ['No response', 'Moans to pain', 'Cries to pain', 'Irritable cry', 'Coos and babbles'];
const GCS_V_CH = ['No response', 'Incomprehensible words or sounds', 'Inappropriate words', 'Confused', 'Oriented, appropriate'];
const GCS_M_INF = ['No response', 'Extension to pain', 'Abnormal flexion to pain', 'Withdraws to pain', 'Withdraws to touch', 'Moves spontaneously and purposefully'];
const GCS_M_CH = ['No response', 'Extension to pain', 'Abnormal flexion to pain', 'Withdraws to pain', 'Localizes pain', 'Obeys commands'];
function ScoreRow({ title, items, value, onChange }: { title: string; items: string[]; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1 text-sm font-semibold">{title}: {value}</div>
      <div className="grid gap-1">
        {items.map((_, k) => k + 1).reverse().map((pts) => (
          <button key={pts} type="button" aria-pressed={value === pts} onClick={() => onChange(pts)} className={cn('flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-left text-xs', value === pts ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>
            <span>{items[pts - 1]}</span><span className="tabular-nums">{pts}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
function PedsGcs() {
  const [infant, setInfant] = useState(true);
  const [e, setE] = useState(3);
  const [vb, setVb] = useState(4);
  const [m, setM] = useState(5);
  const total = P.gcsTotal(e, vb, m);
  const sev = P.tbiSeverity(total);
  return (
    <Frame id="peds-gcs" title="Pediatric Glasgow Coma Scale" sub="The verbal and motor items change for preverbal children; eyes are scored as in adults." src={['pd-msd-gcs', 'pd-btf-peds', 'pd-kuppermann2009']}>
      <Segmented value={infant ? 'i' : 'c'} onChange={(x) => setInfant(x === 'i')} options={[{ v: 'i', l: 'Infant / preverbal' }, { v: 'c', l: 'Verbal child' }]} label="Scale" />
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <ScoreRow title="Eyes" items={GCS_E} value={e} onChange={setE} />
        <ScoreRow title="Verbal" items={infant ? GCS_V_INF : GCS_V_CH} value={vb} onChange={setVb} />
        <ScoreRow title="Motor" items={infant ? GCS_M_INF : GCS_M_CH} value={m} onChange={setM} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_2fr]">
        <Stat label={`GCS E${e} V${vb} M${m}`} value={`${total} / 15`} tone={total <= 8 ? RED : total <= 12 ? AMBER : GREEN} />
        <div aria-live="polite">
          <Verdict tone={sev === 'severe' ? 'stop' : sev === 'moderate' ? 'warn' : 'ok'} title={`${sev[0].toUpperCase()}${sev.slice(1)} TBI range (${sev === 'severe' ? '3-8' : sev === 'moderate' ? '9-12' : '13-15'})`}>
            {sev === 'severe' && 'GCS ≤8: secure the airway; ICP monitoring is suggested. Pediatric BTF 2019: treat ICP ≥20 mmHg, keep CPP at least 40 mmHg (40-50 by age), 3% saline 2-5 mL/kg over 10-20 min for raised ICP, avoid prophylactic hyperventilation to PaCO2 <30 mmHg in the first 48 h.'}
            {sev === 'moderate' && 'GCS 9-12: CT and admission; watch for deterioration.'}
            {sev === 'mild' && (total === 15 ? 'GCS 15: apply PECARN to decide on CT.' : 'GCS 13-14: GCS 14 is a PECARN high-risk predictor (CT recommended).')}
          </Verdict>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">In intubated, unconscious or preverbal children the motor score carries the most information.</p>
    </Frame>
  );
}

/* ═════════════════════════ registry */
export const TOOLS_PEDS: Record<string, () => ReactElement> = {
  'fs-classifier': () => <FsClassifier />,
  'fs-recurrence': () => <FsRecurrence />,
  'fs-counsel': () => <FsCounsel />,
  'syndrome-finder': () => <SyndromeFinder />,
  'peds-eeg': () => <PedsEeg />,
  'spasm-pathway': () => <SpasmPathway />,
  'neonatal-seizure': () => <NeonatalSeizure />,
  'floppy-localizer': () => <FloppyLocalizer />,
  'sma-types': () => <SmaTypes />,
  'dmd-timeline': () => <DmdTimeline />,
  'gowers': () => <Gowers />,
  'pecarn-head': () => <PecarnHead />,
  'ten4-faces': () => <Ten4Faces />,
  'head-circ': () => <HeadCirc />,
  'peds-gcs': () => <PedsGcs />,
};
