/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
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

/* ═════════════════════════ registry */
export const TOOLS_PEDS: Record<string, () => ReactElement> = {
  'fs-classifier': () => <FsClassifier />,
  'fs-recurrence': () => <FsRecurrence />,
  'fs-counsel': () => <FsCounsel />,
};
