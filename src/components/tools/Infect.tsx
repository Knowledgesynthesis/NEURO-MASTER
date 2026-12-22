/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { cn } from '@/lib/utils';
import * as I from '@/lib/clinical/infect';

/* ───────────────────────── shared bits */
const RED = 'hsl(352 75% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const GRAY = 'hsl(220 10% 55%)';
const fmt = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');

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

/** A tappable yes/no finding that shows its points or effect. */
function Item({ label, tag, on, onChange, danger }: { label: ReactNode; tag: string; on: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? (danger ? 'border-rose-500 bg-rose-500/10' : 'border-primary bg-primary/10') : 'hover:bg-muted')}>
      <span className="min-w-0">{label}</span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? (danger ? 'bg-rose-600 text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground')}>{tag}</span>
    </button>
  );
}

/** Log-scaled slider for counts spanning several orders of magnitude. */
function LogSlider({ label, value, max, onChange, unit, hint }: { label: string; value: number; max: number; onChange: (v: number) => void; unit: string; hint?: string }) {
  const L = Math.log(max + 1);
  const pos = Math.round((Math.log(Math.max(0, value) + 1) / L) * 1000);
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-base font-semibold tabular-nums">{Math.round(value).toLocaleString()} {unit}</span>
      </span>
      <input type="range" min={0} max={1000} step={1} value={Math.min(1000, Math.max(0, pos))} aria-label={label} className="mt-1 w-full"
        onChange={(e) => { const t = Number(e.target.value) / 1000; const v = Math.round(Math.expm1(t * L)); onChange(Math.min(max, Math.max(0, v))); }} />
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/* ═════════════════════════ Topic 1: meningitis */

/* ───────────── CSF interpreter: profile grid */
type CsfState = I.CsfInput;
const CSF_PRESETS: Record<string, { l: string; s: CsfState }> = {
  pneumo: { l: 'Pneumococcal adult', s: { op: 38, wbc: 2600, pmnPct: 92, rbc: 0, protein: 260, csfGlu: 18, serumGlu: 115, gram: 'gpc', age: 'older' } },
  viral: { l: 'Enteroviral teen', s: { op: 18, wbc: 140, pmnPct: 20, rbc: 0, protein: 55, csfGlu: 62, serumGlu: 98, gram: 'none', age: 'older' } },
  early: { l: 'Early viral (neutrophils)', s: { op: 17, wbc: 260, pmnPct: 70, rbc: 0, protein: 48, csfGlu: 60, serumGlu: 95, gram: 'none', age: 'older' } },
  tb: { l: 'Tuberculous', s: { op: 30, wbc: 220, pmnPct: 25, rbc: 0, protein: 210, csfGlu: 28, serumGlu: 110, gram: 'none', age: 'older' } },
  crypto: { l: 'Cryptococcal, HIV', s: { op: 40, wbc: 15, pmnPct: 10, rbc: 0, protein: 75, csfGlu: 45, serumGlu: 100, gram: 'yeast', age: 'older' } },
  neotap: { l: 'Neonate, traumatic tap', s: { op: 12, wbc: 60, pmnPct: 40, rbc: 25000, protein: 100, csfGlu: 48, serumGlu: 75, gram: 'none', age: 'neo' } },
};
const ROWS: { k: I.Param; label: string; axis: [number, number]; log?: boolean; unit: string }[] = [
  { k: 'op', label: 'Opening P', axis: [0, 60], unit: 'cm H2O' },
  { k: 'wbc', label: 'WBC (log)', axis: [0, 50000], log: true, unit: '/µL' },
  { k: 'pmn', label: 'Neutrophil %', axis: [0, 100], unit: '%' },
  { k: 'protein', label: 'Protein', axis: [0, 600], unit: 'mg/dL' },
  { k: 'ratio', label: 'Glu ratio', axis: [0, 1], unit: '' },
];
const NEXT: Record<I.Pattern, string[]> = {
  bacterial: ['Continue ceftriaxone + vancomycin (+ ampicillin if Listeria risk); dexamethasone continues only for pneumococcus or Hib.', 'Culture and susceptibilities guide narrowing; duration by organism.', 'Meningococcus or Hib: arrange chemoprophylaxis for close contacts.'],
  viral: ['Send HSV-1/2 and enterovirus PCR; acyclovir if any encephalitic feature.', 'Stop antibiotics once cultures are negative and the picture fits; in children check the Bacterial Meningitis Score.'],
  tb: ['AFB smear, Xpert MTB/RIF, mycobacterial culture (up to 8 weeks); smear and PCR are insensitive.', 'Start antituberculous therapy with adjunctive corticosteroids when suspicion is strong.'],
  fungal: ['CSF and serum cryptococcal antigen, India ink, fungal culture; HIV test.', 'Opening pressure ≥25 cm H2O with symptoms: daily therapeutic LP.'],
};

function CsfGrid({ x, r }: { x: CsfState; r: I.CsfResult }) {
  const W = 360, left = 66, colW = (W - left - 4) / 4, rowH = 30, top = 22;
  const vals: Record<I.Param, number> = { op: I.clamp(x.op, 0, 60), wbc: r.wbcC, pmn: I.clamp(x.pmnPct, 0, 100), protein: I.clamp(x.protein, 0, 600), ratio: Math.min(1, r.ratio) };
  const pos = (row: (typeof ROWS)[number], v: number) => {
    const [a, b] = row.axis;
    const f = row.log ? Math.log10(Math.max(0, v) + 1) / Math.log10(b + 1) : (Math.min(b, Math.max(a, v)) - a) / (b - a);
    return Math.min(1, Math.max(0, f));
  };
  const H = top + ROWS.length * rowH + 6;
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="img" aria-label="CSF profile grid: each value placed on the typical range of bacterial, viral, tuberculous and fungal meningitis">
        {I.PATTERNS.map((p, c) => (
          <g key={p.id}>
            <rect x={left + c * colW + 2} y={2} width={colW - 4} height={16} rx={4} fill={`hsl(${p.hue} 70% 50% / ${r.best === p.id ? 0.35 : 0.12})`} />
            <text x={left + c * colW + colW / 2} y={13.5} fontSize={9} fontWeight={600} textAnchor="middle" fill="currentColor">{p.label}</text>
          </g>
        ))}
        {ROWS.map((row, ri) => {
          const y = top + ri * rowH;
          const v = vals[row.k];
          const f = pos(row, v);
          return (
            <g key={row.k}>
              <text x={2} y={y + 13} fontSize={8.5} fill="currentColor">{row.label}</text>
              <text x={2} y={y + 23} fontSize={7.5} className="text-muted-foreground" fill="currentColor">{row.k === 'ratio' ? (r.ratio ? r.ratio.toFixed(2) : 'n/a') : `${Math.round(v).toLocaleString()} ${row.unit}`}</text>
              {I.PATTERNS.map((p, c) => {
                const [lo, hi] = I.PROFILE[p.id][row.k];
                const x0 = left + c * colW + 6, w = colW - 12;
                const inR = (row.k !== 'ratio' || r.ratio > 0) && v >= lo && v <= hi;
                return (
                  <g key={p.id}>
                    <rect x={left + c * colW + 2} y={y + 2} width={colW - 4} height={rowH - 4} rx={4} fill={inR ? `hsl(${p.hue} 70% 50% / .16)` : 'transparent'} stroke="currentColor" strokeOpacity={0.08} />
                    <line x1={x0} x2={x0 + w} y1={y + 15} y2={y + 15} stroke="currentColor" strokeOpacity={0.25} strokeWidth={2} />
                    <rect x={x0 + pos(row, lo) * w} y={y + 11} width={Math.max(2, (pos(row, hi) - pos(row, lo)) * w)} height={8} rx={3} fill={`hsl(${p.hue} 70% 50% / .55)`} />
                    {(row.k !== 'ratio' || r.ratio > 0) && <circle cx={x0 + f * w} cy={y + 15} r={3.6} fill={inR ? GREEN : 'currentColor'} stroke="white" strokeWidth={0.8} />}
                    <title>{`${p.label}: ${I.PROFILE[p.id].text[row.k]}`}</title>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <p className="text-xs text-muted-foreground">Colored bar = typical range; dot = this patient (green when inside). Hover or long-press a cell for the range.</p>
    </div>
  );
}

function CsfInterpreter() {
  const [x, setX] = useState<CsfState>(CSF_PRESETS.pneumo.s);
  const set = <K extends keyof CsfState>(k: K, v: CsfState[K]) => setX((s) => ({ ...s, [k]: v }));
  const r = useMemo(() => I.interpretCsf(x), [x]);
  const n = I.CSF_NORMS[x.age];
  const ranked = [...I.PATTERNS].sort((a, b) => r.scores[b.id].pct - r.scores[a.id].pct);
  const tone: Tone = r.normal ? 'ok' : r.best === 'bacterial' ? 'stop' : r.best === 'viral' ? 'info' : 'warn';
  return (
    <Frame id="csf-interpreter" title="CSF interpreter" sub="Enter the LP results; see each value on the four classic profiles, the corrected count, the glucose ratio and the next step." src={['in-idsa2004', 'in-bja2023', 'in-spanos1989', 'in-tbm-def', 'in-kestenbaum2010', 'in-shah2011', 'in-nigrovic2007']}>
      <Chips label="Presets" items={Object.entries(CSF_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(k) => setX(CSF_PRESETS[k].s)} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="Age" value={x.age} options={I.CSF_AGES} onChange={(v) => set('age', v)} />
          <Slider label="Opening pressure" value={x.op} min={0} max={60} unit=" cm H2O" onChange={(v) => set('op', v)} hint="0 = not measured" />
          <LogSlider label="CSF WBC" value={x.wbc} max={50000} unit="/µL" onChange={(v) => set('wbc', v)} hint={`Upper normal at this age: ${n.wbc}/µL`} />
          <Slider label="Neutrophils" value={x.pmnPct} min={0} max={100} unit="%" onChange={(v) => set('pmnPct', v)} />
          <LogSlider label="CSF RBC" value={x.rbc} max={200000} unit="/µL" onChange={(v) => set('rbc', v)} hint="Traumatic tap: 1 WBC subtracted per 500 RBC" />
          <Slider label="Protein" value={x.protein} min={0} max={600} step={5} unit=" mg/dL" onChange={(v) => set('protein', v)} hint={`Upper normal at this age: ${n.protein} mg/dL`} />
          <div className="grid grid-cols-2 gap-3">
            <Slider label="CSF glucose" value={x.csfGlu} min={0} max={150} unit=" mg/dL" onChange={(v) => set('csfGlu', v)} />
            <Slider label="Serum glucose" value={x.serumGlu} min={0} max={400} step={5} unit=" mg/dL" onChange={(v) => set('serumGlu', v)} hint="0 = not drawn" />
          </div>
          <div>
            <div className="mb-1 text-sm font-medium">Gram stain / India ink</div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Gram stain">
              {I.GRAMS.map((g) => (
                <button key={g.v} type="button" role="radio" aria-checked={x.gram === g.v} onClick={() => set('gram', g.v)}
                  className={cn('rounded-lg border px-2 py-1 text-left text-xs transition', x.gram === g.v ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
                  <span className="font-medium">{g.l}</span>{g.hint && <span className="block text-[10px] text-muted-foreground">{g.hint}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Corrected WBC" value={r.wbcC.toLocaleString()} tone={r.wbcC > n.wbc ? RED : GREEN} />
            <Stat label="Glucose ratio" value={r.ratio ? r.ratio.toFixed(2) : 'n/a'} tone={r.ratio && r.ratio <= n.ratioAbn ? RED : undefined} />
            <Stat label="CSF ANC" value={r.pmnAbs.toLocaleString()} tone={r.pmnAbs >= 1000 ? RED : undefined} />
          </div>
          <CsfGrid x={x} r={r} />
          <div className="space-y-1.5" aria-live="polite">
            {ranked.map((p) => {
              const s = r.scores[p.id];
              return (
                <details key={p.id} className="rounded-lg border px-2 py-1.5 text-sm" open={p.id === r.best && !r.normal}>
                  <summary className="flex cursor-pointer items-center gap-2">
                    <span className="w-24 shrink-0 font-medium">{p.label}</span>
                    <span className="h-2 flex-1 rounded-full bg-muted"><span className="block h-2 rounded-full" style={{ width: `${s.pct}%`, background: `hsl(${p.hue} 70% 50%)` }} /></span>
                    <span className="w-10 text-right text-xs tabular-nums">{s.pct}%</span>
                  </summary>
                  {s.why.length ? <Bullets items={s.why} /> : <p className="mt-1 text-xs text-muted-foreground">No supporting features.</p>}
                </details>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        <Verdict tone={tone} title={r.normal ? `Within normal limits for age (${I.CSF_AGES.find((a) => a.v === x.age)?.l})` : `Best fit: ${I.PATTERNS.find((p) => p.id === r.best)?.label ?? '–'} pattern`}>
          {r.normal ? 'No pleocytosis, normal protein and glucose ratio, no organisms. Normal CSF does not exclude very early infection or severe immunosuppression.' : <Bullets items={r.best ? NEXT[r.best] : []} />}
        </Verdict>
        {r.flags.length > 0 && <Verdict tone="info" title="Notes"><Bullets items={r.flags} /></Verdict>}
        <p className="text-xs text-muted-foreground">Ranges are typical, not diagnostic cut-offs; partially treated bacterial meningitis and severe immunosuppression blur every column. Pattern percentages are a teaching heuristic built from the cited thresholds.</p>
      </div>
    </Frame>
  );
}

/* ───────────── CT before LP: decision walker */
const CT_NODES: Record<string, TreeNode> = {
  unstable: {
    q: 'Is the patient unstable or is LP unsafe right now?',
    help: 'Shock, respiratory compromise, uncontrolled seizures, extensive or spreading purpura, infection at the LP site, bleeding risk.',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Stabilize and treat now; defer LP', body: 'Blood cultures, dexamethasone and empiric antibiotics immediately. LP only once safe (NICE). Do not let the LP or a scan delay the first dose.', src: ['in-nice2024', 'in-idsa2004'] } },
      { label: 'No', next: 'idsa' },
    ],
  },
  idsa: {
    q: 'Any IDSA 2004 criterion for CT before LP?',
    help: 'Immunocompromise (HIV, transplant, immunosuppressants); history of CNS disease (mass, stroke, focal infection); new seizure within 1 week; papilledema; abnormal level of consciousness; focal neurological deficit.',
    options: [
      { label: 'None', result: { tone: 'ok', title: 'LP now, then dexamethasone and antibiotics', body: 'No imaging criterion: do the LP immediately after blood cultures, then dexamethasone with the first antibiotic dose. If the LP will take more than a few minutes, treat first: ESCMID asks for antibiotics within 1 hour.', src: ['in-idsa2004', 'in-ettekoven2017'] } },
      { label: 'One or more', next: 'escmid' },
    ],
  },
  escmid: {
    q: 'Does an ESCMID 2016 criterion also apply?',
    help: 'Focal deficit (not an isolated cranial nerve palsy), new-onset seizures, GCS <10, severe immunocompromise.',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Treat first, then CT, then LP if safe', body: <>Order: blood cultures → dexamethasone → antibiotics → CT → LP if no mass effect or shift. NICE also defers LP at GCS ≤9 or with abnormal pupils. Both guidelines agree here.</>, src: ['in-idsa2004', 'in-costerus2020', 'in-nice2024'] } },
      { label: 'No (IDSA only)', result: { tone: 'warn', title: 'Guidelines differ: treat first either way', body: <>Example: GCS 13-14, prior stroke without new signs, or mild immunosuppression. IDSA advises CT before LP; ESCMID would proceed to LP without imaging. Whichever you choose, give dexamethasone and antibiotics first if the scan delays the LP. In one cohort IDSA criteria flagged 64% of patients and ESCMID 39%.</>, src: ['in-costerus2020', 'in-escmid2016', 'in-idsa2004'] } },
    ],
  },
};
function CtBeforeLp() {
  return <Tree id="ct-before-lp" title="CT before LP?" sub="Walk the IDSA and ESCMID criteria; antibiotics never wait for the scan." src={['in-idsa2004', 'in-costerus2020', 'in-nice2024']} start="unstable" nodes={CT_NODES} />;
}

/* ───────────── Empiric antibiotics */
const DEFAULT_KG: Record<I.AbxAge, number> = { neo07: 3.4, neo828: 3.8, inf: 5, child: 20, adult: 70, older: 75 };
const KG_RANGE: Record<I.AbxAge, [number, number, number]> = { neo07: [0.5, 6, 0.1], neo828: [0.5, 7, 0.1], inf: [2, 9, 0.1], child: [5, 100, 1], adult: [35, 200, 1], older: [35, 200, 1] };
function Timeline() {
  const steps = [
    { t: 'Blood cultures', c: BLUE }, { t: 'Dexamethasone', c: AMBER }, { t: 'Antibiotics', c: RED }, { t: 'CT if criteria', c: GRAY }, { t: 'LP', c: GREEN },
  ];
  return (
    <svg viewBox="0 0 360 54" className="h-auto w-full" role="img" aria-label="First hour order: blood cultures, dexamethasone, antibiotics, CT if criteria, LP">
      <line x1={20} x2={340} y1={20} y2={20} stroke="currentColor" strokeOpacity={0.3} strokeWidth={2} />
      <rect x={20} y={14} width={190} height={12} rx={6} fill={`${RED}`} opacity={0.12} />
      <text x={115} y={10} fontSize={8} textAnchor="middle" fill={RED}>within 1 h of arrival</text>
      {steps.map((s, i) => {
        const x = 20 + i * 80;
        return (
          <g key={s.t}>
            <circle cx={x} cy={20} r={6} fill={s.c} />
            <text x={x} y={40} fontSize={8.5} textAnchor="middle" fill="currentColor">{s.t}</text>
          </g>
        );
      })}
    </svg>
  );
}
function EmpiricAbx() {
  const [age, setAge] = useState<I.AbxAge>('adult');
  const [kg, setKg] = useState(DEFAULT_KG.adult);
  const [risk, setRisk] = useState<I.AbxRisk>({ immuno: false, neurosurg: false, allergy: false, encephalitis: false });
  const [lo, hi, step] = KG_RANGE[age];
  const w = Math.min(hi, Math.max(lo, kg));
  const plan = useMemo(() => I.empiricPlan(age, w, risk), [age, w, risk]);
  const neo = age === 'neo07' || age === 'neo828';
  return (
    <Frame id="empiric-abx" title="Empiric antibiotics" sub="Age band, weight and risk → regimen with mg/kg doses and caps, dexamethasone timing and the acyclovir prompt." src={['in-msd-abm', 'in-cps2014', 'in-cro-label', 'in-coggins2024', 'in-vanc2020', 'in-idsa2004', 'in-nice2024']}>
      <Timeline />
      <div className="mt-2 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="Age" value={age} options={I.ABX_AGES} onChange={(v) => { setAge(v); setKg(DEFAULT_KG[v]); }} />
          <Slider label="Weight" value={w} min={lo} max={hi} step={step} unit=" kg" onChange={setKg} />
          <div className="grid gap-2">
            <Toggle label="Impaired cell-mediated immunity" hint="Transplant, chemotherapy, high-dose steroids, advanced HIV" on={risk.immuno} onChange={(v) => setRisk({ ...risk, immuno: v })} />
            <Toggle label="Neurosurgery, shunt or penetrating head trauma" on={risk.neurosurg} onChange={(v) => setRisk({ ...risk, neurosurg: v })} />
            <Toggle label="Severe beta-lactam allergy" on={risk.allergy} onChange={(v) => setRisk({ ...risk, allergy: v })} />
            <Toggle label="Encephalitic features" hint="Confusion beyond fever, seizures, focal signs, behavior change" on={risk.encephalitis} onChange={(v) => setRisk({ ...risk, encephalitis: v })} />
          </div>
          {neo && (risk.immuno || risk.neurosurg) && <p className="text-xs text-muted-foreground">Neonatal regimens already cover GBS, Listeria and gram-negatives; shunt infections in neonates need specialist dosing.</p>}
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground"><tr><th className="p-2">Drug</th><th className="p-2">Dose</th></tr></thead>
              <tbody>
                {plan.lines.map((l) => (
                  <tr key={l.drug} className="border-t align-top">
                    <td className="p-2 font-semibold">{l.drug}<div className="text-xs font-normal text-muted-foreground">{l.why}</div></td>
                    <td className="p-2 tabular-nums">{l.dose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Verdict tone={plan.dexaOk ? 'warn' : 'info'} title={plan.dexaOk ? 'Dexamethasone: before or with the first dose' : 'Dexamethasone: not at this age'}>{plan.dexa}</Verdict>
          {plan.notes.map((t) => <Verdict key={t} tone={t.startsWith('Severe') ? 'stop' : 'info'} title="Note">{t}</Verdict>)}
          {!risk.encephalitis && <p className="text-xs text-muted-foreground">Any confusion out of proportion, seizure or focal sign: switch on encephalitic features to add acyclovir.</p>}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Bacterial Meningitis Score */
const BMS_EXCL = [
  'Critically ill (altered mental status, herniation, needs respiratory or BP support)',
  'Purpura',
  'Ventricular shunt or recent neurosurgery',
  'Immunosuppression',
  'Other bacterial infection needing inpatient antibiotics',
  'Active Lyme disease',
  'Antibiotics within 72 h before the LP',
];
function ScoreLine({ value }: { value: number }) {
  const w = 340, pad = 16, sx = (v: number) => pad + (v / 6) * (w - 2 * pad);
  return (
    <svg viewBox={`0 0 ${w} 56`} className="h-auto w-full" role="img" aria-label={`BMS ${value} of 6`}>
      <rect x={sx(0) - 8} y={18} width={16} height={18} rx={4} fill={GREEN} opacity={0.25} />
      <rect x={sx(2) - 4} y={18} width={sx(6) - sx(2) + 8} height={18} rx={4} fill={RED} opacity={0.15} />
      <line x1={pad} x2={w - pad} y1={27} y2={27} stroke="currentColor" strokeOpacity={0.4} strokeWidth={2} />
      {[0, 1, 2, 3, 4, 5, 6].map((t) => <text key={t} x={sx(t)} y={50} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>)}
      <text x={sx(0)} y={12} fontSize={8} textAnchor="middle" fill={GREEN}>very low risk</text>
      <text x={sx(4)} y={12} fontSize={8} textAnchor="middle" fill={RED}>≥2: high risk (sens 87%)</text>
      <circle cx={sx(Math.min(6, value))} cy={27} r={8} fill={value === 0 ? GREEN : value >= 2 ? RED : AMBER} />
      <text x={sx(Math.min(6, value))} y={30} fontSize={9} fontWeight={700} textAnchor="middle" fill="white">{value}</text>
    </svg>
  );
}
function BmsTool() {
  const [x, setX] = useState<I.BmsInput>({ gram: false, csfAnc: false, protein: false, bloodAnc: false, seizure: false });
  const [excl, setExcl] = useState<boolean[]>(BMS_EXCL.map(() => false));
  const [young, setYoung] = useState(false);
  const r = I.bms(x);
  const excluded = excl.some(Boolean);
  return (
    <Frame id="bms" title="Bacterial Meningitis Score" sub="Children 29 days to 19 years with CSF pleocytosis (≥10 WBC/µL, RBC-corrected)." src={['in-nigrovic2002', 'in-nigrovic2007', 'in-nigrovic2012']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-medium">Predictors</div>
          {I.BMS_ITEMS.map((it) => <Item key={it.key} label={it.label} tag={`+${it.pts}`} on={x[it.key]} onChange={(v) => setX({ ...x, [it.key]: v })} />)}
          <div className="pt-2 text-sm font-medium">Exclusions (any one means do not use the score)</div>
          {BMS_EXCL.map((e, i) => <Item key={e} label={e} tag={excl[i] ? 'Yes' : 'No'} danger on={excl[i]} onChange={(v) => setExcl(excl.map((o, j) => (j === i ? v : o)))} />)}
          <Toggle label="Infant younger than 2 months" hint="Both misses in the 2007 validation were <2 months old" on={young} onChange={setYoung} />
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <ScoreLine value={r.score} />
          {excluded ? (
            <Verdict tone="stop" title="Score not applicable">An exclusion is present. Admit and treat as possible bacterial meningitis; the score was not validated in these children.</Verdict>
          ) : r.veryLow ? (
            <Verdict tone={young ? 'warn' : 'ok'} title={`BMS 0: very low risk${young ? ', with caution' : ''}`}>Sensitivity 98.3%, NPV 99.9% (3,295 children); meta-analysis sensitivity 99.3%, specificity 62.1%. {young ? 'Under 2 months the rule missed cases: most clinicians still treat pending cultures.' : 'Consider outpatient management with follow-up once cultures are pending.'}</Verdict>
          ) : (
            <Verdict tone={r.high ? 'stop' : 'warn'} title={`BMS ${r.score}: not very low risk`}>{r.high ? 'BMS ≥2 predicted bacterial meningitis with 87% sensitivity in the derivation study.' : 'One point already removes the very-low-risk label.'} Admit, give parenteral antibiotics and await cultures.</Verdict>
          )}
          <p className="text-xs text-muted-foreground">CSF ANC = corrected WBC × neutrophil fraction. A positive Gram stain alone scores 2.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Meningococcal chemoprophylaxis */
type Contact = 'household' | 'childcare' | 'secretions' | 'airway' | 'classroom' | 'hcw' | 'flight';
const CONTACTS: { v: Contact; l: string; close: boolean; why: string }[] = [
  { v: 'household', l: 'Household member or roommate', close: true, why: 'Household contacts are close contacts.' },
  { v: 'childcare', l: 'Childcare center contact', close: true, why: 'Childcare contacts are close contacts.' },
  { v: 'secretions', l: 'Kissing or shared oral secretions', close: true, why: 'Direct oral-secretion exposure in the 7 days before onset.' },
  { v: 'airway', l: 'Mouth-to-mouth or unprotected intubation', close: true, why: 'Endotracheal intubation or tube management without protection exposes oral secretions.' },
  { v: 'classroom', l: 'Classmate or coworker', close: false, why: 'Not in the CDC close-contact definition unless there was oral-secretion exposure.' },
  { v: 'hcw', l: 'Health worker, routine care', close: false, why: 'Routine care without airway or secretion exposure is not close contact.' },
  { v: 'flight', l: 'Brief casual contact', close: false, why: 'Casual contact is not close contact.' },
];
function Prophylaxis() {
  const [contact, setContact] = useState<Contact>('household');
  const [years, setYears] = useState(8);
  const [months, setMonths] = useState(6);
  const [kg, setKg] = useState(25);
  const [cipRes, setCipRes] = useState(false);
  const c = CONTACTS.find((x) => x.v === contact) ?? CONTACTS[0];
  const drugs: { d: I.ProphDrug; l: string }[] = [
    { d: 'rifampin', l: 'Rifampin' }, { d: 'ceftriaxone', l: 'Ceftriaxone' }, { d: 'cipro', l: 'Ciprofloxacin' }, { d: 'azithro', l: 'Azithromycin' },
  ];
  return (
    <Frame id="prophylaxis" title="Meningococcal chemoprophylaxis" sub="Contact type → who needs it → dose by age and weight (CDC)." src={['in-cdc-proph', 'in-mmwr2024']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="text-sm font-medium">Contact type</div>
          <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Contact type">
            {CONTACTS.map((x) => (
              <button key={x.v} type="button" role="radio" aria-checked={contact === x.v} onClick={() => setContact(x.v)} className={cn('rounded-lg border px-2 py-1.5 text-left text-xs transition', contact === x.v ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{x.l}</button>
            ))}
          </div>
          <Slider label="Age" value={years} min={0} max={90} unit=" y" onChange={setYears} />
          {years < 1 && <Slider label="Age in months" value={months} min={0} max={11} unit=" mo" onChange={setMonths} hint="0 = under 1 month" />}
          <Slider label="Weight" value={kg} min={2} max={150} unit=" kg" onChange={setKg} />
          <Toggle label="Ciprofloxacin-resistant strains above the CDC threshold" hint="≥2 resistant cases and ≥20% of cases in 12 months" on={cipRes} onChange={setCipRes} />
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <Verdict tone={c.close ? 'warn' : 'ok'} title={c.close ? 'Close contact: give prophylaxis now' : 'Not a close contact: no prophylaxis'}>{c.why} {c.close && 'Give as soon as possible; little benefit after 14 days from the index case onset.'}</Verdict>
          {c.close && (
            <div className="space-y-1.5">
              {drugs.map(({ d, l }) => {
                const p = I.prophylaxis(d, years, kg, months);
                const off = (d === 'cipro' && cipRes) || p.dose === 0;
                return (
                  <div key={d} className={cn('rounded-lg border p-2 text-sm', off && 'opacity-50')}>
                    <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{l}</span>{p.capped && <span className="text-xs" style={{ color: AMBER }}>capped</span>}</div>
                    <div className="tabular-nums">{d === 'cipro' && cipRes ? 'Do not use: local ciprofloxacin resistance' : p.text}</div>
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">Carriage eradication 90-95% for rifampin, ceftriaxone and ciprofloxacin; 90% for azithromycin.</p>
            </div>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ registry */
export const TOOLS_INFECT: Record<string, () => ReactElement> = {
  'csf-interpreter': () => <CsfInterpreter />,
  'ct-before-lp': () => <CtBeforeLp />,
  'empiric-abx': () => <EmpiricAbx />,
  'bms': () => <BmsTool />,
  'prophylaxis': () => <Prophylaxis />,
};
void fmt;
