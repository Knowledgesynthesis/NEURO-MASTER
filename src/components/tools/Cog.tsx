/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as C from '@/lib/clinical/cog';

/* ───────────────────────── shared bits */
const RED = 'hsl(352 75% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(280 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';
const GRAY = 'hsl(220 10% 55%)';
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
function Item({ label, tag, on, onChange, danger, hint }: { label: string; tag: string; on: boolean; onChange: (v: boolean) => void; danger?: boolean; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? (danger ? 'border-rose-500 bg-rose-500/10' : 'border-primary bg-primary/10') : 'hover:bg-muted')}>
      <span className="min-w-0">
        <span>{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? (danger ? 'bg-rose-600 text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground')}>{tag}</span>
    </button>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/** Horizontal score line with band colors and the current value. */
function BandLine({ min, max, value, bands, label }: { min: number; max: number; value: number; bands: { from: number; to: number; color: string; text: string }[]; label: string }) {
  const w = 340, pad = 14;
  const sx = (v: number) => pad + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (w - 2 * pad);
  const ticks: number[] = [];
  for (let t = min; t <= max; t++) ticks.push(t);
  return (
    <svg viewBox={`0 0 ${w} 64`} className="h-auto w-full" role="img" aria-label={`${label}: ${value}`}>
      {bands.map((b) => (
        <g key={b.text}>
          <rect x={sx(b.from)} y={22} width={Math.max(2, sx(b.to) - sx(b.from))} height={14} rx={3} fill={b.color} fillOpacity={0.25} />
          <text x={(sx(b.from) + sx(b.to)) / 2} y={16} fontSize={8} textAnchor="middle" fill={b.color}>{b.text}</text>
        </g>
      ))}
      {ticks.map((t) => (
        <text key={t} x={sx(t)} y={50} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>
      ))}
      <circle cx={sx(value)} cy={29} r={8} fill="hsl(var(--foreground))" />
      <text x={sx(value)} y={32} fontSize={8} fontWeight={700} textAnchor="middle" fill="hsl(var(--background))">{value}</text>
    </svg>
  );
}

/* ═════════════════════════ Topic 1: delirium */

/* ───────────── CAM and CAM-ICU walker with the logic diagram */
const CAM_FEATS = [
  { k: 'acuteFluct', n: 1, name: 'Acute onset and fluctuating course', hint: 'Change from baseline in hours to days that waxes and wanes (ask family, nurses, notes).' },
  { k: 'inattention', n: 2, name: 'Inattention', hint: 'Easily distracted, loses track: months backwards, digit span, counting down.' },
  { k: 'disorganized', n: 3, name: 'Disorganized thinking', hint: 'Rambling, illogical flow, unpredictable switching of subjects.' },
  { k: 'altered', n: 4, name: 'Altered level of consciousness', hint: 'Anything other than alert: vigilant, lethargic, stuporous.' },
] as const;
type CamKey = (typeof CAM_FEATS)[number]['k'];
const CAM_PRESETS: Record<string, { l: string; f: Record<CamKey, boolean> }> = {
  hypo: { l: 'Quiet post-op patient', f: { acuteFluct: true, inattention: true, disorganized: false, altered: true } },
  hyper: { l: 'Agitated, rambling', f: { acuteFluct: true, inattention: true, disorganized: true, altered: false } },
  dementia: { l: 'Stable dementia', f: { acuteFluct: false, inattention: false, disorganized: true, altered: false } },
  partial: { l: 'Acute + inattentive only', f: { acuteFluct: true, inattention: true, disorganized: false, altered: false } },
};

function LogicDiagram({ lit, result, labels }: { lit: boolean[]; result: boolean | null; labels: string[] }) {
  const box = (i: number, x: number, y: number) => (
    <g key={i}>
      <rect x={x} y={y} width={70} height={34} rx={8} fill={lit[i] ? GREEN : 'transparent'} fillOpacity={lit[i] ? 0.25 : 1} stroke={lit[i] ? GREEN : 'currentColor'} strokeOpacity={lit[i] ? 1 : 0.4} strokeWidth={1.5} />
      <text x={x + 35} y={y + 14} fontSize={10} fontWeight={700} textAnchor="middle" fill="currentColor">{i + 1}</text>
      <text x={x + 35} y={y + 27} fontSize={7.5} textAnchor="middle" fill="currentColor">{labels[i]}</text>
    </g>
  );
  const or = lit[2] || lit[3];
  const col = result === null ? GRAY : result ? RED : GREEN;
  return (
    <svg viewBox="0 0 360 150" className="h-auto w-full" role="img" aria-label={`CAM logic: 1 AND 2 AND (3 OR 4). Result ${result === null ? 'not assessable' : result ? 'delirium' : 'no delirium'}`}>
      {box(0, 6, 10)}
      {box(1, 6, 58)}
      {box(2, 120, 10)}
      {box(3, 120, 58)}
      {/* OR gate */}
      <path d="M210 22 Q236 45 210 68 Q250 68 262 45 Q250 22 210 22 Z" fill={or ? GREEN : 'transparent'} fillOpacity={0.2} stroke={or ? GREEN : 'currentColor'} strokeOpacity={or ? 1 : 0.5} />
      <text x={233} y={48} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor">OR</text>
      <line x1={190} y1={27} x2={214} y2={34} stroke="currentColor" strokeOpacity={0.5} />
      <line x1={190} y1={75} x2={214} y2={58} stroke="currentColor" strokeOpacity={0.5} />
      {/* AND gate */}
      <path d="M150 104 h40 a22 22 0 0 1 0 44 h-40 z" transform="translate(40,-14)" fill={result ? RED : 'transparent'} fillOpacity={0.18} stroke={col} />
      <text x={222} y={115} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor">AND</text>
      <path d="M76 27 C110 27 120 100 190 100" fill="none" stroke={lit[0] ? GREEN : 'currentColor'} strokeOpacity={lit[0] ? 1 : 0.4} />
      <path d="M76 75 C110 75 130 112 190 112" fill="none" stroke={lit[1] ? GREEN : 'currentColor'} strokeOpacity={lit[1] ? 1 : 0.4} />
      <path d="M262 45 C285 45 280 90 230 124" fill="none" stroke={or ? GREEN : 'currentColor'} strokeOpacity={or ? 1 : 0.4} />
      <line x1={252} y1={112} x2={290} y2={112} stroke={col} strokeWidth={2} />
      <rect x={290} y={96} width={64} height={32} rx={8} fill={col} fillOpacity={0.2} stroke={col} />
      <text x={322} y={116} fontSize={9} fontWeight={700} textAnchor="middle" fill={col}>{result === null ? 'Reassess' : result ? 'DELIRIUM' : 'Negative'}</text>
    </svg>
  );
}

function CamTool() {
  const [mode, setMode] = useState<'cam' | 'icu'>('cam');
  const [f, setF] = useState<Record<CamKey, boolean>>(CAM_PRESETS.hypo.f);
  const [rass, setRass] = useState(-1);
  const [letters, setLetters] = useState(4);
  const [think, setThink] = useState(1);
  const [f1icu, setF1icu] = useState(true);
  const cam = C.camPositive(f);
  const icu = C.camIcu(rass, f1icu, letters, think);
  const lit = mode === 'cam' ? [f.acuteFluct, f.inattention, f.disorganized, f.altered] : [icu.f1, icu.f2, icu.f3, icu.f4];
  const result = mode === 'cam' ? cam : icu.state === 'unable' ? null : icu.state === 'positive';
  const lv = C.rassLevel(rass);
  const why = mode === 'cam'
    ? (!f.acuteFluct ? 'Feature 1 is absent: without an acute change and fluctuation the picture is not delirium (think dementia, depression or baseline).'
      : !f.inattention ? 'Feature 2 (inattention) is the core: without it the CAM is negative whatever else is present.'
      : !(f.disorganized || f.altered) ? 'Features 1 and 2 are present but neither 3 nor 4: the CAM needs one of them. Re-test; fluctuation can hide features.'
      : `Features 1 and 2 plus ${f.disorganized && f.altered ? '3 and 4' : f.disorganized ? '3' : '4'}: CAM positive. Now find the cause.`)
    : icu.state === 'unable' ? `RASS ${rass} (${lv.name}): stop and reassess later. The patient is too deeply sedated or comatose for delirium testing.`
      : !icu.f1 ? 'Feature 1 absent (no change from baseline and no fluctuation in 24 h): negative.'
      : !icu.f2 ? `Letters test ${letters} error${letters === 1 ? '' : 's'}: feature 2 needs more than 2. Negative.`
      : icu.state === 'positive' ? `1 + 2 + ${icu.f3 ? `3 (RASS ${rass} is not 0)` : '4 (more than 1 thinking error)'}: CAM-ICU positive.`
      : 'RASS is 0 and thinking errors are 1 or fewer: features 3 and 4 both absent. Negative.';
  return (
    <Frame id="cam" title="Confusion Assessment Method: the logic" sub="Tick the features you find. The diagram lights the rule 1 AND 2 AND (3 OR 4); switch to CAM-ICU to see the RASS gate." src={['cg-inouye1990', 'cg-camicu-ws', 'cg-ely2001']}>
      <Segmented value={mode} onChange={setMode} label="Version" options={[{ v: 'cam', l: 'CAM (ward)' }, { v: 'icu', l: 'CAM-ICU (nonverbal)' }]} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          {mode === 'cam' ? (
            <>
              <Chips label="Presets" items={Object.entries(CAM_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setF(CAM_PRESETS[v].f)} />
              {CAM_FEATS.map((x) => (
                <Item key={x.k} label={`${x.n}. ${x.name}`} hint={x.hint} tag={f[x.k] ? 'present' : 'absent'} on={f[x.k]} onChange={(v) => setF({ ...f, [x.k]: v })} />
              ))}
            </>
          ) : (
            <>
              <Slider label="Step 1: RASS" value={rass} min={-5} max={4} onChange={setRass} hint={`${lv.name}: ${lv.desc}`} />
              {rass <= -4 ? (
                <Verdict tone="info" title="Stop: RASS -4 or -5">Reassess later. CAM-ICU proceeds only at RASS -3 to +4.</Verdict>
              ) : (
                <>
                  <Item label="1. Acute change OR fluctuation in 24 h" hint="An OR here, unlike the ward CAM." tag={f1icu ? 'yes' : 'no'} on={f1icu} onChange={setF1icu} />
                  <Slider label="2. Letters attention test errors (of 10)" value={letters} min={0} max={10} onChange={setLetters} hint="Squeeze on each A; a miss or a squeeze on another letter is an error. Positive if more than 2." />
                  <div className="rounded-xl bg-muted/60 px-3 py-2 text-sm">3. Altered consciousness: <b>{icu.f3 ? 'present' : 'absent'}</b> <span className="text-muted-foreground">(any RASS other than 0)</span></div>
                  <Slider label="4. Disorganized thinking errors (4 questions + command)" value={think} min={0} max={5} onChange={setThink} hint="Positive if more than 1 error." />
                </>
              )}
            </>
          )}
        </div>
        <div className="min-w-0">
          <LogicDiagram lit={lit} result={result} labels={['acute/fluct', 'inattention', 'disorganized', 'altered LOC']} />
          <Verdict tone={result === null ? 'info' : result ? 'stop' : 'ok'} title={result === null ? 'Not assessable now' : result ? `${mode === 'cam' ? 'CAM' : 'CAM-ICU'} positive: delirium` : `${mode === 'cam' ? 'CAM' : 'CAM-ICU'} negative`}>
            {why}
          </Verdict>
          <p className="mt-2 text-xs text-muted-foreground">CAM: sensitivity 94-100%, specificity 90-95% (Inouye 1990). CAM-ICU: 93-100% and 98-100% (Ely 2001). The CAM-ICU worksheet is copyrighted; its exact items are on the Vanderbilt and UCSF sites.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── RASS ladder */
function RassTool() {
  const [v, setV] = useState(-2);
  const lv = C.rassLevel(v);
  const h = 22;
  const color = (x: number) => (x >= 2 ? RED : x === 1 ? AMBER : x === 0 ? GREEN : x >= -3 ? BLUE : GRAY);
  const stim = v >= -1 ? 'none or voice' : v >= -3 ? 'voice' : v === -4 ? 'physical stimulation' : 'nothing works';
  return (
    <Frame id="rass" title="Richmond Agitation-Sedation Scale" sub="Slide through the 10 levels. The ladder shows which stimulus is needed and whether the CAM-ICU can be done." src={['cg-qut-rass', 'cg-sessler2002', 'cg-camicu-ws']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <Slider label="RASS" value={v} min={-5} max={4} onChange={setV} />
          <svg viewBox={`0 0 300 ${10 * h + 20}`} className="mt-2 h-auto w-full" role="img" aria-label={`RASS ladder at ${v}`}>
            {C.RASS.map((x, i) => {
              const y = 10 + i * h;
              const on = x.v === v;
              return (
                <g key={x.v} onClick={() => setV(x.v)} style={{ cursor: 'pointer' }}>
                  <rect x={4} y={y} width={292} height={h - 3} rx={5} fill={color(x.v)} fillOpacity={on ? 0.45 : 0.12} stroke={on ? color(x.v) : 'none'} strokeWidth={2} />
                  <text x={22} y={y + 13} fontSize={10} fontWeight={700} textAnchor="middle" fill="currentColor">{x.v > 0 ? `+${x.v}` : x.v}</text>
                  <text x={44} y={y + 13} fontSize={9.5} fill="currentColor">{x.name}</text>
                  <text x={292} y={y + 13} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">{x.v <= -4 ? 'no CAM-ICU' : 'CAM-ICU ok'}</text>
                </g>
              );
            })}
            <line x1={4} x2={296} y1={10 + 8 * h - 1.5} y2={10 + 8 * h - 1.5} stroke={RED} strokeDasharray="4 3" />
          </svg>
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Level" value={`${v > 0 ? '+' : ''}${v} ${lv.name}`} tone={color(v)} />
            <Stat label="Stimulus needed" value={stim} />
          </div>
          <div className="rounded-xl bg-muted/60 p-3 text-sm">{lv.desc}</div>
          <Verdict tone={v <= -4 ? 'info' : v === 0 ? 'ok' : 'warn'} title={v <= -4 ? 'Deep sedation or coma: do not run the CAM-ICU' : 'Proceed to the CAM-ICU'}>
            {v <= -4 ? 'Stop and reassess later. Consider whether the sedation target is deeper than needed.' : v === 0 ? 'Feature 3 (altered consciousness) is absent; delirium needs features 1, 2 and 4.' : `Feature 3 is already present because RASS is not 0. ${v > 0 ? 'Agitation: look for pain, withdrawal, hypoxia, retention.' : 'Light sedation targets (around -2 to 0) allow assessment and earlier liberation.'}`}
          </Verdict>
          <p className="text-xs text-muted-foreground">Method: observe 30 s (0 to +4). If not alert, call the name and ask to open eyes and look (-1 to -3). If no response, shake the shoulder or rub the sternum (-4, -5).</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 4AT */
const FOURAT_PRESETS: Record<string, { l: string; s: { alert: number; amt4: number; months: number; acute: number } }> = {
  drowsy: { l: 'Drowsy after surgery', s: { alert: 4, amt4: 2, months: 2, acute: 4 } },
  dementia: { l: 'Known dementia, stable', s: { alert: 0, amt4: 2, months: 1, acute: 0 } },
  normal: { l: 'Well, alert', s: { alert: 0, amt4: 0, months: 0, acute: 0 } },
  subtle: { l: 'Alert but new confusion', s: { alert: 0, amt4: 1, months: 1, acute: 4 } },
};
function FourAtTool() {
  const [s, setS] = useState(FOURAT_PRESETS.subtle.s);
  const r = C.fourAT(s);
  const opt = (k: keyof typeof s, label: string, sub: string, options: { v: string; l: string }[]) => (
    <div className="rounded-xl border p-2.5">
      <div className="flex items-baseline justify-between text-sm"><span className="font-medium">{label}</span><span className="rounded-md bg-muted px-1.5 text-xs font-bold tabular-nums">{s[k]} pt</span></div>
      <div className="mb-1 text-xs text-muted-foreground">{sub}</div>
      <Segmented value={String(s[k])} onChange={(v) => setS({ ...s, [k]: Number(v) })} options={options} />
    </div>
  );
  return (
    <Frame id="four-at" title="4AT rapid delirium test" sub="Free to use (CC BY 4.0), no training needed, under 2 minutes. Score each item; the line shows the bands." src={['cg-4at', 'cg-bellelli2014', 'cg-nice103']}>
      <Chips label="Presets" items={Object.entries(FOURAT_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setS(FOURAT_PRESETS[v].s)} />
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {opt('alert', '1. Alertness', 'Observe; if asleep, try to wake. Mild sleepiness under 10 s after waking counts as normal.', [{ v: '0', l: 'Normal (0)' }, { v: '4', l: 'Clearly abnormal (4)' }])}
        {opt('amt4', '2. AMT4', 'Four orientation questions.', [{ v: '0', l: 'No mistakes (0)' }, { v: '1', l: '1 mistake (1)' }, { v: '2', l: '≥2 or untestable (2)' }])}
        {opt('months', '3. Attention: months backwards', 'Start at December.', [{ v: '0', l: '≥7 correct (0)' }, { v: '1', l: '<7 or refuses (1)' }, { v: '2', l: 'Untestable (2)' }])}
        {opt('acute', '4. Acute change or fluctuating course', 'From informants, notes or history over the last 2 weeks.', [{ v: '0', l: 'No (0)' }, { v: '4', l: 'Yes (4)' }])}
      </div>
      <div className="mt-3">
        <BandLine label="4AT total" min={0} max={12} value={r.total} bands={[{ from: 0, to: 0.5, color: GREEN, text: '0 unlikely' }, { from: 0.5, to: 3.5, color: AMBER, text: '1-3 cognitive impairment?' }, { from: 3.5, to: 12, color: RED, text: '≥4 possible delirium' }]} />
      </div>
      <Verdict tone={r.band === 'delirium' ? 'stop' : r.band === 'cognitive' ? 'warn' : 'ok'} title={`Total ${r.total}/12: ${r.band === 'delirium' ? 'possible delirium, with or without cognitive impairment' : r.band === 'cognitive' ? 'possible cognitive impairment' : 'delirium or severe impairment unlikely'}`}>
        {r.band === 'delirium' ? 'Arrange prompt clinical assessment and start the cause search; the diagnosis is clinical.' : r.band === 'cognitive' ? 'Ask about usual cognition. If delirium is suspected, assess promptly whatever the score.' : 'Delirium remains possible if the history of recent change is incomplete.'}
        {' '}Untestable because of drowsiness scores 2 on items 2 and 3; untestable only because of language or hearing scores nothing.
      </Verdict>
    </Frame>
  );
}

/* ───────────── Causes sorter + delirium vs dementia comparison */
const CAUSE_B = [
  { id: 'drug', label: 'Drugs', hue: 280, hint: 'new, stopped, interacting' },
  { id: 'inf', label: 'Infection', hue: 10, hint: 'sepsis, UTI, pneumonia' },
  { id: 'met', label: 'Metabolic', hue: 45, hint: 'Na, glucose, Ca, renal, liver' },
  { id: 'o2', label: 'Hypoxia or perfusion', hue: 200, hint: 'lungs, heart, anemia' },
  { id: 'wd', label: 'Withdrawal', hue: 330, hint: 'alcohol, benzodiazepine' },
  { id: 'cns', label: 'Brain', hue: 150, hint: 'stroke, seizure, bleed' },
];
const CAUSE_ITEMS = [
  { text: 'New oxybutynin started for urgency', bucket: 'drug', why: 'Anticholinergic load. Review the drug chart first: new, increased or stopped drugs.' },
  { text: 'Dysuria, fever 38.4 °C and pyuria', bucket: 'inf', why: 'Infection screen: urinalysis and culture, blood count, cultures, chest imaging.' },
  { text: 'Sodium 118 mmol/L after thiazide', bucket: 'met', why: 'Check electrolytes, glucose, calcium, renal and liver function.' },
  { text: 'SpO2 84% with crackles', bucket: 'o2', why: 'Hypoxia: pulse oximetry and blood gas; chest imaging.' },
  { text: 'Tremor, sweats and hallucinations on day 2 of admission; heavy drinker', bucket: 'wd', why: 'Alcohol withdrawal: the one delirium treated with benzodiazepines; give thiamine.' },
  { text: 'Sudden right arm weakness during the confusion', bucket: 'cns', why: 'A focal sign mandates brain imaging.' },
  { text: 'Zopiclone and diphenhydramine at night', bucket: 'drug', why: 'Sedative-hypnotics and antihistamines precipitate delirium.' },
  { text: 'Glucose 41 mg/dL', bucket: 'met', why: 'Check glucose at the bedside first: the fastest reversible cause.' },
  { text: 'Stopped home alprazolam on admission', bucket: 'wd', why: 'Benzodiazepine withdrawal; benzodiazepines are first-line here.' },
  { text: 'Staring spells and lip smacking with fluctuating awareness', bucket: 'cns', why: 'Nonconvulsive seizures: EEG.' },
  { text: 'Hemoglobin 6.1 g/dL with melena', bucket: 'o2', why: 'Anemia and low perfusion reduce brain oxygen delivery.' },
  { text: 'Cellulitis with rising lactate', bucket: 'inf', why: 'Sepsis-associated encephalopathy presents as delirium.' },
];
type Row = { f: string; del: string; dem: string; dep: string };
const COMPARE: Row[] = [
  { f: 'Onset', del: 'Acute: hours to days', dem: 'Insidious: months to years', dep: 'Weeks to months' },
  { f: 'Course', del: 'Fluctuates during the day', dem: 'Slowly progressive', dep: 'Persistent low mood' },
  { f: 'Attention', del: 'Impaired: the core feature', dem: 'Usually intact until late', dep: 'Reduced effort, poor concentration' },
  { f: 'Awareness / arousal', del: 'Altered (drowsy or hyperalert)', dem: 'Usually clear', dep: 'Clear' },
  { f: 'Hallucinations', del: 'Common, often visual', dem: 'Uncommon except DLB (well-formed visual)', dep: 'Uncommon; mood-congruent if psychotic' },
  { f: 'Cause', del: 'Medical illness, drug, withdrawal', dem: 'Neurodegeneration or vascular', dep: 'Mood disorder' },
  { f: 'Reversibility', del: 'Often reversible but leaves damage', dem: 'Usually irreversible', dep: 'Treatable' },
];
function CompareTable() {
  const [hl, setHl] = useState<'del' | 'dem' | 'dep'>('del');
  return (
    <Frame id="delirium-causes" title="Delirium vs dementia vs depression" sub="Tap a column to read across one condition. Delirium can sit on top of dementia: the acute change is the clue." src={['cg-msd-delirium', 'cg-mckeith2017', 'cg-wilson2020']}>
      <Segmented value={hl} onChange={setHl} label="Highlight" options={[{ v: 'del', l: 'Delirium' }, { v: 'dem', l: 'Dementia' }, { v: 'dep', l: 'Depression' }]} />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead><tr className="border-b text-left"><th className="p-2">Feature</th><th className={cn('p-2', hl === 'del' && 'bg-primary/10')}>Delirium</th><th className={cn('p-2', hl === 'dem' && 'bg-primary/10')}>Dementia</th><th className={cn('p-2', hl === 'dep' && 'bg-primary/10')}>Depression</th></tr></thead>
          <tbody>
            {COMPARE.map((r) => (
              <tr key={r.f} className="border-b last:border-0">
                <td className="p-2 font-medium">{r.f}</td>
                <td className={cn('p-2', hl === 'del' ? 'bg-primary/10 font-medium' : 'text-muted-foreground')}>{r.del}</td>
                <td className={cn('p-2', hl === 'dem' ? 'bg-primary/10 font-medium' : 'text-muted-foreground')}>{r.dem}</td>
                <td className={cn('p-2', hl === 'dep' ? 'bg-primary/10 font-medium' : 'text-muted-foreground')}>{r.dep}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}
function DeliriumCauses() {
  return (
    <div className="space-y-4">
      <Sorter id="delirium-causes" title="Find the precipitant" sub="Each clue points to a cause group and the test it prompts. Most patients have more than one." src={['cg-msd-delirium', 'cg-wilson2020', 'cg-efns-we']} buckets={CAUSE_B} items={CAUSE_ITEMS} />
      <CompareTable />
    </div>
  );
}

/* ═════════════════════════ Topic 2: dementia */

/* ───────────── Cognitive trajectories */
const TRAJ: { k: C.Traj; l: string; color: string; why: string }[] = [
  { k: 'aging', l: 'Normal aging', color: GREEN, why: 'Slight, steady slowing (processing speed, retrieval) without loss of independence.' },
  { k: 'mci', l: 'MCI', color: TEAL, why: 'Below age norms but independent; some convert to dementia (14.9% over 2 years after 65 in the AAN review), some stay stable.' },
  { k: 'ad', l: 'Alzheimer disease', color: VIOLET, why: 'Insidious, smooth, accelerating decline, amnestic first; biology starts years before symptoms.' },
  { k: 'dlb', l: 'Lewy body dementia', color: AMBER, why: 'Faster decline with day-to-day fluctuations in attention and alertness (a core feature).' },
  { k: 'vascular', l: 'Vascular (stepwise)', color: RED, why: 'Plateaus broken by drops with each new infarct; mixed with AD in many older brains.' },
  { k: 'nph', l: 'NPH, shunted at year 6', color: BLUE, why: 'Gait-first decline that partly reverses after a CSF shunt in responders.' },
  { k: 'delirium', l: 'Delirium episode at year 3', color: 'hsl(330 70% 55%)', why: 'Acute dip that mostly recovers but leaves a lower baseline: delirium predicts later dementia.' },
];
function CognitiveTrajectory() {
  const [on, setOn] = useState<Record<C.Traj, boolean>>({ aging: true, mci: false, ad: true, dlb: false, vascular: true, nph: false, delirium: false });
  const [focus, setFocus] = useState<C.Traj>('ad');
  const series = useMemo(() => TRAJ.map((t) => ({ ...t, pts: Array.from({ length: 201 }, (_, i) => { const x = i / 20; return [x, Math.max(0, Math.min(30, C.trajectory(t.k, x)))] as [number, number]; }) })), []);
  const f = TRAJ.find((t) => t.k === focus) ?? TRAJ[0];
  return (
    <Frame id="cognitive-trajectory" title="Shapes of cognitive decline" sub="Toggle the curves. The shape over time is a diagnostic clue: smooth, fluctuating, stepwise, reversible or acute." src={['cg-aan-mci', 'cg-mckeith2017', 'cg-inph', 'cg-wilson2020']}>
      <div className="flex flex-wrap gap-1.5">
        {TRAJ.map((t) => (
          <button key={t.k} type="button" aria-pressed={on[t.k]} onClick={() => { setOn({ ...on, [t.k]: !on[t.k] }); setFocus(t.k); }}
            className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', on[t.k] ? 'text-white' : 'hover:bg-muted')} style={on[t.k] ? { background: t.color, borderColor: t.color } : { borderColor: t.color }}>
            {t.l}
          </button>
        ))}
      </div>
      <div className="mt-2">
        <Plot w={360} h={230} x={[0, 10]} y={[0, 30]} xLabel="Years" yLabel="Cognitive score (illustrative 0-30)" xTicks={[0, 2, 4, 6, 8, 10]} yTicks={[0, 10, 20, 26, 30]}>
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(26)} width={sx(10) - sx(0)} height={sy(18) - sy(26)} fill={AMBER} fillOpacity={0.08} />
              <text x={sx(9.9)} y={sy(25)} fontSize={8} textAnchor="end" fill={AMBER}>MCI range (illustrative)</text>
              <text x={sx(9.9)} y={sy(16.5)} fontSize={8} textAnchor="end" fill={RED}>dementia: daily function lost</text>
              {series.filter((s) => on[s.k]).map((s) => (
                <path key={s.k} d={pathOf(s.pts, sx, sy)} fill="none" stroke={s.color} strokeWidth={s.k === focus ? 3 : 1.8} />
              ))}
            </g>
          )}
        </Plot>
      </div>
      <Verdict tone="info" title={f.l}>{f.why}</Verdict>
      <p className="mt-2 text-xs text-muted-foreground">Curves are teaching shapes, not normative data. The boundary between MCI and dementia is functional (independence in daily activities), not a test score.</p>
    </Frame>
  );
}

/* ───────────── Dementia sorter and criteria engines */
const DEM_B = [
  { id: 'ad', label: 'Alzheimer', hue: 280 },
  { id: 'dlb', label: 'Lewy body', hue: 40 },
  { id: 'ftd', label: 'bvFTD', hue: 200 },
  { id: 'vasc', label: 'Vascular', hue: 0 },
  { id: 'nph', label: 'NPH', hue: 150 },
];
const DEM_ITEMS = [
  { text: 'Repeats questions; hippocampal atrophy; plasma p-tau217 abnormal', bucket: 'ad', why: 'Amnestic onset with a Core 1 biomarker: AD.' },
  { text: 'Sees well-formed people and animals; good and bad days', bucket: 'dlb', why: 'Visual hallucinations and fluctuations are 2 DLB core features.' },
  { text: 'Shoplifting and eating sweets compulsively at 57, memory near normal', bucket: 'ftd', why: 'Disinhibition and hyperorality: bvFTD features.' },
  { text: 'Abrupt worsening after each "small stroke", with a pseudobulbar affect', bucket: 'vasc', why: 'Stepwise course with infarcts suggests vascular contribution.' },
  { text: 'Wide-based magnetic gait first, then urgency and slowness', bucket: 'nph', why: 'Gait-first triad: think NPH; Evans index >0.3, tap test.' },
  { text: 'Acts out dreams for 10 years before cognitive symptoms', bucket: 'dlb', why: 'RBD often precedes Lewy body disease by years.' },
  { text: 'Lost empathy for his wife\'s cancer; apathetic, no insight', bucket: 'ftd', why: 'Loss of empathy and apathy are bvFTD features.' },
  { text: 'Severe rigidity after a single dose of haloperidol', bucket: 'dlb', why: 'Severe antipsychotic sensitivity is a supportive DLB feature.' },
  { text: 'Logopenic speech with left temporoparietal atrophy', bucket: 'ad', why: 'Logopenic PPA usually reflects AD pathology.' },
  { text: 'Evans index 0.36, tight high-convexity sulci (DESH)', bucket: 'nph', why: 'Imaging hallmark of iNPH.' },
];
const DLB_CORE = ['Fluctuating cognition and alertness', 'Recurrent well-formed visual hallucinations', 'REM sleep behavior disorder', 'Parkinsonism'];
const DLB_BIO = ['Reduced DaT uptake (SPECT/PET)', 'Low cardiac MIBG uptake', 'REM sleep without atonia on PSG'];
const FTD_F = ['Early disinhibition', 'Early apathy or inertia', 'Early loss of sympathy or empathy', 'Perseverative, stereotyped or compulsive behavior', 'Hyperorality and dietary change', 'Dysexecutive profile, memory relatively spared'];
function DementiaSorter() {
  const [engine, setEngine] = useState<'dlb' | 'ftd'>('dlb');
  const [dem, setDem] = useState(true);
  const [core, setCore] = useState<boolean[]>([true, false, true, false]);
  const [bio, setBio] = useState<boolean[]>([false, false, false]);
  const [ftd, setFtd] = useState<boolean[]>([true, false, true, false, true, false]);
  const [fx, setFx] = useState(false);
  const [img, setImg] = useState(false);
  const [path, setPath] = useState(false);
  const nCore = core.filter(Boolean).length, nBio = bio.filter(Boolean).length, nF = ftd.filter(Boolean).length;
  const dlb = C.dlbStatus(dem, nCore, nBio);
  const bv = C.bvftdStatus(nF, fx, img, path);
  const tone: Tone = engine === 'dlb' ? (dlb === 'probable' ? 'stop' : dlb === 'possible' ? 'warn' : 'ok') : (bv === 'not-met' ? 'ok' : bv === 'possible' ? 'warn' : 'stop');
  return (
    <div className="space-y-4">
      <Sorter id="dementia-sorter" title="Which dementia?" sub="Sort each clue into the syndrome it points to." src={['cg-mckeith2017', 'cg-rascovsky2011', 'cg-inph', 'cg-gorno2011', 'cg-jack2024']} buckets={DEM_B} items={DEM_ITEMS} />
      <Frame id="dementia-sorter" title="Criteria engines: DLB and bvFTD" sub="Tick what the patient has; the counting rule is applied live." src={['cg-mckeith2017', 'cg-rascovsky2011']}>
        <Segmented value={engine} onChange={setEngine} options={[{ v: 'dlb', l: 'DLB (McKeith 2017)' }, { v: 'ftd', l: 'bvFTD (Rascovsky 2011)' }]} />
        {engine === 'dlb' ? (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Item label="Dementia present (essential)" tag={dem ? 'yes' : 'no'} on={dem} onChange={setDem} />
              <div className="pt-1 text-xs font-semibold text-muted-foreground">Core clinical features ({nCore}/4)</div>
              {DLB_CORE.map((x, i) => <Item key={x} label={x} tag="core" on={core[i]} onChange={(v) => setCore(core.map((c, j) => (j === i ? v : c)))} />)}
              <div className="pt-1 text-xs font-semibold text-muted-foreground">Indicative biomarkers ({nBio}/3)</div>
              {DLB_BIO.map((x, i) => <Item key={x} label={x} tag="bio" on={bio[i]} onChange={(v) => setBio(bio.map((c, j) => (j === i ? v : c)))} />)}
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2"><Stat label="Core" value={nCore} /><Stat label="Indicative" value={nBio} /></div>
              <Verdict tone={tone} title={dlb === 'probable' ? 'Probable DLB' : dlb === 'possible' ? 'Possible DLB' : 'DLB criteria not met'}>
                {!dem ? 'Dementia is the essential feature; without it, consider prodromal Lewy body disease or RBD alone.'
                  : dlb === 'probable' ? (nCore >= 2 ? `${nCore} core features: 2 or more is enough for probable DLB.` : '1 core feature plus an indicative biomarker: probable DLB.')
                  : dlb === 'possible' ? (nCore === 1 ? 'Only 1 core feature and no indicative biomarker: possible DLB. Look for RBD history or order a DaT scan.' : 'Biomarkers without any core feature: possible DLB only. Biomarkers alone never make probable DLB.')
                  : 'No core feature and no indicative biomarker.'}
              </Verdict>
              <p className="text-xs text-muted-foreground">Supportive: severe antipsychotic sensitivity, hypersomnia, hyposmia, transient unresponsiveness. Dementia that starts after established Parkinson disease is PD dementia.</p>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-muted-foreground">Clinical features ({nF}/6; possible needs 3)</div>
              {FTD_F.map((x, i) => <Item key={x} label={x} tag={`F${i + 1}`} on={ftd[i]} onChange={(v) => setFtd(ftd.map((c, j) => (j === i ? v : c)))} />)}
              <div className="pt-1 text-xs font-semibold text-muted-foreground">Upgrades</div>
              <Item label="Significant functional decline" tag="prob" on={fx} onChange={setFx} />
              <Item label="Frontal and/or anterior temporal atrophy or hypometabolism" tag="prob" on={img} onChange={setImg} />
              <Item label="Histopathology or pathogenic mutation" tag="def" on={path} onChange={setPath} />
            </div>
            <div className="space-y-2">
              <svg viewBox="0 0 300 40" className="h-auto w-full" role="img" aria-label={`${nF} of 6 features`}>
                {FTD_F.map((_, i) => <rect key={i} x={6 + i * 48} y={6} width={42} height={24} rx={6} fill={ftd[i] ? BLUE : 'transparent'} fillOpacity={ftd[i] ? 0.6 : 1} stroke={BLUE} />)}
                <line x1={6 + 3 * 48 - 3} x2={6 + 3 * 48 - 3} y1={2} y2={36} stroke={RED} strokeDasharray="3 2" />
              </svg>
              <Verdict tone={tone} title={bv === 'definite' ? 'bvFTD with definite FTLD' : bv === 'probable' ? 'Probable bvFTD' : bv === 'possible' ? 'Possible bvFTD' : 'Not met'}>
                {bv === 'not-met' ? `${nF} of 6: fewer than 3. Re-take the history from an informant; patients often lack insight.` : bv === 'possible' ? '3 or more features: possible bvFTD. Probable needs functional decline AND characteristic imaging.' : bv === 'probable' ? 'Features + functional decline + imaging: probable.' : 'Pathology or a pathogenic mutation confirms FTLD.'}
              </Verdict>
              <p className="text-xs text-muted-foreground">Sensitivity in autopsy-proven FTLD: possible 86%, probable 76%. Exclude a better psychiatric or medical explanation.</p>
            </div>
          </div>
        )}
      </Frame>
    </div>
  );
}

/* ───────────── AA 2024 biomarker classifier */
type Tri = 'n' | 'a' | 'u';
const TRI = [{ v: 'n' as Tri, l: 'Normal' }, { v: 'a' as Tri, l: 'Abnormal' }, { v: 'u' as Tri, l: 'Not done' }];
const CLIN = ['0 genetic, no change', '1 asymptomatic', '2 transitional decline', '3 cognitive impairment (MCI)', '4 mild dementia', '5 moderate dementia', '6 severe dementia'];
function BrainTau({ tau }: { tau: C.TauPet }) {
  const mtl = tau === 'mtl' || tau === 'moderate' || tau === 'high';
  const neo = tau === 'moderate' ? 0.35 : tau === 'high' ? 0.75 : 0;
  return (
    <svg viewBox="0 0 220 140" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label={`Lateral brain schematic with tau PET uptake: ${tau}`}>
      <path d="M30 80 C20 40 70 10 120 14 C175 16 205 45 200 80 C196 108 170 116 150 112 C140 128 110 132 95 120 C70 124 40 112 30 80 Z" fill={RED} fillOpacity={neo} stroke="currentColor" strokeOpacity={0.6} />
      <ellipse cx={112} cy={96} rx={26} ry={9} fill={mtl ? RED : 'transparent'} fillOpacity={mtl ? 0.7 : 1} stroke="currentColor" strokeOpacity={0.5} strokeDasharray="3 2" />
      <text x={112} y={99} fontSize={7} textAnchor="middle" fill="currentColor">medial temporal</text>
      <text x={110} y={48} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">neocortex</text>
      <path d="M150 112 C160 125 170 128 182 126" fill="none" stroke="currentColor" strokeOpacity={0.5} />
      <text x={110} y={136} fontSize={8} textAnchor="middle" fill="currentColor">tau PET: {tau === 'unknown' ? 'not done' : tau}</text>
    </svg>
  );
}
function AtnClassifier() {
  const [a, setA] = useState<Tri>('a');
  const [t1, setT1] = useState<Tri>('a');
  const [tau, setTau] = useState<C.TauPet>('mtl');
  const [n, setN] = useState<Tri>('a');
  const [i, setI] = useState<Tri>('u');
  const [v, setV] = useState<Tri>('n');
  const [s, setS] = useState<Tri>('u');
  const [clin, setClin] = useState(3);
  const core1 = a === 'a' || t1 === 'a';
  const bio = C.aaBioStage(core1 && a !== 'n', tau);
  const discordant = a === 'n' && t1 === 'a';
  const row = (label: string, sub: string, val: Tri, set: (x: Tri) => void, tag: string) => (
    <div className="rounded-xl border p-2">
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-medium">{label}</span><span className="rounded bg-muted px-1.5 text-[10px] font-bold">{tag}</span></div>
      <div className="mb-1 text-xs text-muted-foreground">{sub}</div>
      <Segmented value={val} onChange={set} options={TRI} />
    </div>
  );
  return (
    <Frame id="atn-classifier" title="Alzheimer biomarkers: 2024 diagnosis and staging" sub="Enter each biomarker result and the clinical stage. The panel applies the Alzheimer's Association 2024 rules and explains each marker." src={['cg-jack2024']}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          {row('A: amyloid', 'CSF Aβ42/40 or amyloid PET. Core 1: plaques.', a, setA, 'Core 1')}
          {row('T1: phosphorylated tau', 'Plasma or CSF p-tau217, p-tau181, p-tau231. Core 1: reflects plaques and tangles.', t1, setT1, 'Core 1')}
          <div className="rounded-xl border p-2">
            <div className="flex items-baseline justify-between text-sm"><span className="font-medium">T2: tau PET</span><span className="rounded bg-muted px-1.5 text-[10px] font-bold">Core 2</span></div>
            <div className="mb-1 text-xs text-muted-foreground">Later-changing; sets biological stage and prognosis.</div>
            <Segmented value={tau} onChange={setTau} options={[{ v: 'none', l: 'None' }, { v: 'mtl', l: 'MTL' }, { v: 'moderate', l: 'Mod.' }, { v: 'high', l: 'High' }, { v: 'unknown', l: 'Not done' }]} />
          </div>
          {row('N: neurodegeneration', 'NfL, MRI atrophy, FDG PET. Not specific to AD.', n, setN, 'N')}
          {row('I: inflammation', 'Plasma GFAP (astrocyte activation). Not specific.', i, setI, 'I')}
          {row('V: vascular', 'Infarcts, white matter hyperintensities.', v, setV, 'copath')}
          {row('S: α-synuclein', 'CSF seed amplification assay (Lewy body copathology).', s, setS, 'copath')}
        </div>
        <div className="min-w-0 space-y-2">
          <BrainTau tau={tau} />
          <Slider label="Clinical stage (0-6)" value={clin} min={0} max={6} onChange={setClin} hint={CLIN[clin]} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Biological stage" value={bio.ad ? bio.stage : '–'} tone={bio.ad ? VIOLET : GRAY} />
            <Stat label="Integrated" value={bio.ad && bio.stage !== '?' ? `${clin}${bio.stage}` : '–'} />
          </div>
          <Verdict tone={bio.ad ? 'warn' : 'info'} title={bio.ad ? 'Alzheimer disease (biologically defined)' : discordant ? 'Discordant: amyloid normal, p-tau abnormal' : 'AD not established'}>
            {discordant ? 'An abnormal p-tau with normal amyloid is unusual: check assay accuracy and repeat or confirm with PET or CSF before labeling AD.'
              : !bio.ad ? (a === 'u' && t1 === 'u' ? 'No Core 1 result: AD cannot be diagnosed or excluded.' : 'No abnormal Core 1 biomarker. Look for another cause (FTLD, Lewy body, vascular, LATE).')
              : bio.stage === '?' ? 'An abnormal Core 1 biomarker establishes AD. Tau PET is needed to assign biological stage A-D.'
              : `Core 1 abnormal = AD. Tau PET ${tau === 'none' ? 'negative: stage A (amyloid only)' : tau === 'mtl' ? 'limited to medial temporal lobe: stage B' : tau === 'moderate' ? 'moderate neocortical: stage C' : 'high neocortical: stage D'}.`}
            {bio.ad && clin <= 1 && ' Clinical use of biomarkers is intended for symptomatic people; asymptomatic testing is for research.'}
            {bio.ad && clin >= 3 && tau === 'none' && ' Symptoms with stage A biology: look for copathology or another cause.'}
          </Verdict>
          {(v === 'a' || s === 'a' || n === 'a' || i === 'a') && (
            <div className="rounded-xl bg-muted/60 p-3 text-sm">
              <div className="font-semibold">Other markers</div>
              <Bullets items={[
                ...(n === 'a' ? ['N abnormal: neuronal injury of any cause; tracks severity, not AD specifically.'] : []),
                ...(i === 'a' ? ['I abnormal: astrocytic activation (GFAP), common in AD but not specific.'] : []),
                ...(v === 'a' ? ['V abnormal: vascular copathology adds to symptoms; matters for anti-amyloid safety.'] : []),
                ...(s === 'a' ? ['S abnormal: α-synuclein copathology; look for Lewy body features.'] : []),
              ]} />
            </div>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Anti-amyloid eligibility and MRI calendar */
const AE_PRESETS: Record<string, { l: string; x: C.AmyloidInput }> = {
  ideal: { l: 'Ideal candidate', x: { drug: 'lecanemab', stage: 'mci', mmse: 26, amyloid: 'pos', apoe: 'non', microbleeds: 0, siderosis: false, macrohemorrhage: false, anticoag: false, region: 'us' } },
  apix: { l: 'On apixaban', x: { drug: 'lecanemab', stage: 'mild', mmse: 24, amyloid: 'pos', apoe: 'het', microbleeds: 1, siderosis: false, macrohemorrhage: false, anticoag: true, region: 'us' } },
  hom: { l: 'ε4/ε4 in the EU', x: { drug: 'donanemab', stage: 'mci', mmse: 27, amyloid: 'pos', apoe: 'hom', microbleeds: 0, siderosis: false, macrohemorrhage: false, anticoag: false, region: 'eu' } },
  caa: { l: '6 microbleeds + siderosis', x: { drug: 'donanemab', stage: 'mild', mmse: 22, amyloid: 'pos', apoe: 'het', microbleeds: 6, siderosis: true, macrohemorrhage: false, anticoag: false, region: 'us' } },
};
function MriTimeline({ drug, highRisk }: { drug: 'lecanemab' | 'donanemab'; highRisk: boolean }) {
  const end = drug === 'lecanemab' ? 30 : 48;
  const inf = C.infusionWeeks(drug, end);
  const mri = C.mriWeeks(drug, highRisk);
  const w = 360, pad = 16;
  const sx = (wk: number) => pad + (wk / end) * (w - 2 * pad);
  return (
    <svg viewBox={`0 0 ${w} 92`} className="h-auto w-full" role="img" aria-label={`${drug} MRI schedule: before infusions ${mri.map((m) => m.infusion).join(', ')}`}>
      <line x1={pad} x2={w - pad} y1={46} y2={46} stroke="currentColor" strokeOpacity={0.4} />
      <g>
        <rect x={sx(0) - 7} y={10} width={14} height={14} rx={3} fill={BLUE} />
        <text x={sx(0)} y={8} fontSize={7} textAnchor="middle" fill={BLUE}>baseline</text>
      </g>
      {inf.map((wk, i) => (
        <g key={wk}>
          <circle cx={sx(wk)} cy={46} r={3.5} fill={VIOLET} />
          {(i < 4 || (i + 1) % 2 === 0) && <text x={sx(wk)} y={60} fontSize={6.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{i + 1}</text>}
        </g>
      ))}
      {mri.map((m) => (
        <g key={m.infusion}>
          <line x1={sx(m.week)} x2={sx(m.week)} y1={24} y2={42} stroke={BLUE} />
          <rect x={sx(m.week) - 7} y={10} width={14} height={14} rx={3} fill={m.infusion === 3 && drug === 'lecanemab' ? AMBER : m.infusion === 12 ? TEAL : BLUE} />
          <text x={sx(m.week)} y={20} fontSize={7} fontWeight={700} textAnchor="middle" fill="white">MR</text>
        </g>
      ))}
      <text x={pad} y={78} fontSize={8} fill="currentColor">week 0</text>
      <text x={w - pad} y={78} fontSize={8} textAnchor="end" fill="currentColor">week {end}</text>
      <text x={w / 2} y={88} fontSize={7.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">dots = infusions ({drug === 'lecanemab' ? 'every 2 weeks' : 'every 4 weeks'}); numbers = infusion count</text>
    </svg>
  );
}
function AmyloidEligibility() {
  const [x, setX] = useState<C.AmyloidInput>(AE_PRESETS.apix.x);
  const r = C.amyloidEligibility(x);
  const set = <K extends keyof C.AmyloidInput>(k: K, v: C.AmyloidInput[K]) => setX({ ...x, [k]: v });
  const highRisk = x.apoe === 'hom' || x.microbleeds >= 2;
  return (
    <Frame id="amyloid-eligibility" title="Anti-amyloid antibody: eligible or not?" sub="Checks follow the FDA labels and the appropriate-use recommendations (lecanemab 2023, donanemab 2025). The MRI calendar is drawn for the chosen drug." src={['cg-aur-lec', 'cg-aur-don', 'cg-leqembi', 'cg-kisunla', 'cg-fda-lec-mri', 'cg-ema-lec', 'cg-lilly-eu']}>
      <Chips label="Presets" items={Object.entries(AE_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setX(AE_PRESETS[v].x)} />
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Segmented label="Drug" value={x.drug} onChange={(v) => set('drug', v)} options={[{ v: 'lecanemab', l: 'Lecanemab' }, { v: 'donanemab', l: 'Donanemab' }]} />
          <Segmented label="Region" value={x.region} onChange={(v) => set('region', v)} options={[{ v: 'us', l: 'US (FDA)' }, { v: 'eu', l: 'EU (EMA)' }]} />
          <Segmented label="Clinical stage" value={x.stage} onChange={(v) => set('stage', v)} options={[{ v: 'normal', l: 'Unimpaired' }, { v: 'mci', l: 'MCI' }, { v: 'mild', l: 'Mild' }, { v: 'moderate', l: 'Moderate' }]} />
          <Slider label="MMSE" value={x.mmse} min={10} max={30} onChange={(v) => set('mmse', v)} />
          <Segmented label="Amyloid (PET or CSF)" value={x.amyloid} onChange={(v) => set('amyloid', v)} options={[{ v: 'pos', l: 'Positive' }, { v: 'neg', l: 'Negative' }, { v: 'unknown', l: 'Not tested' }]} />
          <Segmented label="APOE ε4" value={x.apoe} onChange={(v) => set('apoe', v)} options={[{ v: 'non', l: 'Non-carrier' }, { v: 'het', l: 'ε4/–' }, { v: 'hom', l: 'ε4/ε4' }, { v: 'unknown', l: 'Not tested' }]} />
          <Slider label="Microhemorrhages on MRI" value={x.microbleeds} min={0} max={12} onChange={(v) => set('microbleeds', v)} />
          <div className="grid gap-1.5 sm:grid-cols-3">
            <Item label="Superficial siderosis" tag={x.siderosis ? 'yes' : 'no'} on={x.siderosis} onChange={(v) => set('siderosis', v)} danger />
            <Item label="Macrobleed >10 mm" tag={x.macrohemorrhage ? 'yes' : 'no'} on={x.macrohemorrhage} onChange={(v) => set('macrohemorrhage', v)} danger />
            <Item label="Anticoagulant" tag={x.anticoag ? 'yes' : 'no'} on={x.anticoag} onChange={(v) => set('anticoag', v)} danger />
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <Verdict tone={r.eligible ? (r.cautions.length ? 'warn' : 'ok') : 'stop'} title={r.eligible ? 'Meets appropriate-use criteria' : 'Not a candidate now'}>
            {r.stops.length > 0 && <Bullets items={r.stops} />}
            {r.cautions.length > 0 && <Bullets items={r.cautions} />}
            {r.eligible && !r.cautions.length && 'Proceed with shared decision-making: modest slowing (CDR-SB difference about -0.45 to -0.7 at 18 months) against ARIA risk and the infusion and MRI burden.'}
          </Verdict>
          <div className="rounded-xl border p-2">
            <div className="text-sm font-semibold">{x.drug === 'lecanemab' ? 'Lecanemab: MRI before infusions 3, 5, 7, 14' : `Donanemab: MRI before infusions 2, 3, 4, 7${highRisk ? ', 12 (higher risk)' : ''}`}</div>
            <MriTimeline drug={x.drug} highRisk={highRisk} />
            <p className="text-xs text-muted-foreground">
              {x.drug === 'lecanemab' ? 'IV 10 mg/kg every 2 weeks (every 4 weeks after 18 months) or SC 500 mg then 360 mg weekly. The amber scan before infusion 3 was added by the FDA in Aug 2025.' : 'IV every 4 weeks: 350, 700, 1050, then 1400 mg (2025 titration). Consider stopping after amyloid PET shows clearance (12-18 months).'}
              {' '}Any new headache, confusion or focal deficit: MRI now, and think of ARIA before giving thrombolysis.
            </p>
          </div>
        </div>
      </div>
    </Frame>
  );
}


/* @@PD_TOOLS@@ */

export const TOOLS_COG: Record<string, () => ReactElement> = {
  'cam': () => <CamTool />,
  'rass': () => <RassTool />,
  'four-at': () => <FourAtTool />,
  'delirium-causes': () => <DeliriumCauses />,
  'cognitive-trajectory': () => <CognitiveTrajectory />,
  'dementia-sorter': () => <DementiaSorter />,
  'atn-classifier': () => <AtnClassifier />,
  'amyloid-eligibility': () => <AmyloidEligibility />,
};
