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

/* ═════════════════════════ Topic 2: encephalitis */

/* ───────────── IEC 2013 case definition engine */
const IEC_MINOR: { k: string; l: string; hint: string }[] = [
  { k: 'fever', l: 'Fever ≥38 °C', hint: 'Within 72 h before or after presentation' },
  { k: 'seizure', l: 'Seizures', hint: 'Generalized or partial, not fully explained by a known seizure disorder' },
  { k: 'focal', l: 'New focal neurological findings', hint: 'Not present before' },
  { k: 'csf', l: 'CSF WBC ≥5/mm³', hint: 'Pleocytosis' },
  { k: 'mri', l: 'Neuroimaging: new parenchymal abnormality', hint: 'Suggestive of encephalitis; new or acute in onset' },
  { k: 'eeg', l: 'EEG abnormality consistent with encephalitis', hint: 'Not attributable to another cause' },
];
const IEC_PRESETS: Record<string, { l: string; major: boolean; on: string[] }> = {
  hsv: { l: 'HSV-like adult', major: true, on: ['fever', 'seizure', 'csf', 'mri', 'eeg'] },
  early: { l: 'Early, 2 minor', major: true, on: ['fever', 'csf'] },
  delirium: { l: 'Febrile delirium, UTI', major: false, on: ['fever'] },
  nmdar: { l: 'Afebrile psychiatric onset', major: true, on: ['seizure', 'eeg', 'csf'] },
};
function IecDial({ major, n }: { major: boolean; n: number }) {
  const W = 340, pad = 18, sx = (v: number) => pad + (v / 6) * (W - 2 * pad);
  const col = !major ? GRAY : n >= 3 ? RED : n === 2 ? AMBER : GRAY;
  return (
    <svg viewBox={`0 0 ${W} 74`} className="h-auto w-full" role="img" aria-label={`Major criterion ${major ? 'met' : 'not met'}, ${n} of 6 minor criteria`}>
      <rect x={sx(1.5)} y={22} width={sx(2.5) - sx(1.5)} height={20} rx={4} fill={AMBER} opacity={0.18} />
      <rect x={sx(2.5)} y={22} width={sx(6) - sx(2.5) + 8} height={20} rx={4} fill={RED} opacity={0.14} />
      <text x={sx(2)} y={16} fontSize={8.5} textAnchor="middle" fill={AMBER}>possible</text>
      <text x={sx(4.5)} y={16} fontSize={8.5} textAnchor="middle" fill={RED}>probable / confirmed</text>
      {[0, 1, 2, 3, 4, 5, 6].map((t) => (
        <g key={t}>
          <circle cx={sx(t)} cy={32} r={7} fill={t <= n && t > 0 ? col : 'transparent'} stroke="currentColor" strokeOpacity={0.35} />
          <text x={sx(t)} y={58} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>
        </g>
      ))}
      <text x={W / 2} y={71} fontSize={8.5} textAnchor="middle" fill="currentColor">{major ? 'Minor criteria counted only because the major criterion is met' : 'Major criterion not met: minor criteria do not count'}</text>
    </svg>
  );
}
function IecCriteria() {
  const [major, setMajor] = useState(true);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(IEC_MINOR.map((m) => [m.k, IEC_PRESETS.hsv.on.includes(m.k)])));
  const n = IEC_MINOR.filter((m) => on[m.k]).length;
  const lvl = I.iec(major, n);
  const pick = (k: string) => { const p = IEC_PRESETS[k]; setMajor(p.major); setOn(Object.fromEntries(IEC_MINOR.map((m) => [m.k, p.on.includes(m.k)]))); };
  const tone: Tone = lvl === 2 ? 'stop' : lvl === 1 ? 'warn' : 'info';
  const title = lvl === 2 ? `Probable encephalitis (major + ${n} minor)` : lvl === 1 ? 'Possible encephalitis (major + 2 minor)' : major ? `Not met: ${n} minor criterion${n === 1 ? '' : 'a'} (needs ≥2)` : 'Not met: no major criterion';
  return (
    <Frame id="iec-criteria" title="Encephalitis case definition (IEC 2013)" sub="Tick the major and minor criteria; see whether the case is possible or probable, and what makes it confirmed." src={['in-iec2013', 'in-idsa2008']}>
      <Chips label="Presets" items={Object.entries(IEC_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={pick} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-medium">Major criterion (required)</div>
          <Item label={<><span className="font-medium">Altered mental status ≥24 h</span><span className="block text-xs text-muted-foreground">Decreased or altered consciousness, lethargy or personality change with no alternative cause identified</span></>} tag={major ? 'Met' : 'No'} on={major} onChange={setMajor} danger />
          <div className="pt-2 text-sm font-medium">Minor criteria</div>
          {IEC_MINOR.map((m) => (
            <Item key={m.k} label={<><span className="font-medium">{m.l}</span><span className="block text-xs text-muted-foreground">{m.hint}</span></>} tag={on[m.k] ? '+1' : '0'} on={!!on[m.k]} onChange={(v) => setOn({ ...on, [m.k]: v })} />
          ))}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <IecDial major={major} n={n} />
          <Verdict tone={tone} title={title}>
            {lvl === 0 && !major && 'The case definition starts with altered mental status lasting at least 24 hours. Fever with confusion explained by sepsis, metabolic or toxic causes is encephalopathy, not encephalitis.'}
            {lvl === 0 && major && 'Two minor criteria are needed for possible encephalitis. Keep looking: LP, MRI and EEG each add a criterion.'}
            {lvl >= 1 && (
              <Bullets items={[
                'Start acyclovir now if not already running (IDSA: all patients with suspected encephalitis pending results).',
                'CSF: HSV-1/2 PCR, VZV PCR, enterovirus PCR, cryptococcal antigen, VDRL; serum and CSF West Nile IgM in season (CSF PCR only 57% sensitive).',
                'If HSV PCR is negative early and suspicion stays high, repeat the LP in 3-7 days.',
                'Send neuronal antibodies (serum and CSF) when the picture is subacute or no infection is found.',
              ]} />
            )}
          </Verdict>
          <Verdict tone="info" title="What makes it confirmed">One of: pathology showing brain inflammation consistent with encephalitis; a pathogen strongly associated with encephalitis found in an appropriate specimen; or laboratory evidence of an autoimmune condition strongly associated with encephalitis.</Verdict>
          <p className="text-xs text-muted-foreground">The IEC definition was built for research and surveillance; it makes the word "encephalitis" mean the same thing across studies. Treat on suspicion, not on the count.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Graus 2016 autoimmune encephalitis engine */
type GrausMode = 'possible' | 'nmdar' | 'limbic';
const NMDAR_GROUPS: { k: string; l: string; hint: string }[] = [
  { k: 'beh', l: 'Abnormal behavior or cognitive dysfunction', hint: 'Psychiatric symptoms, agitation, memory loss' },
  { k: 'speech', l: 'Speech dysfunction', hint: 'Pressured speech, verbal reduction, mutism' },
  { k: 'seiz', l: 'Seizures', hint: '' },
  { k: 'move', l: 'Movement disorder, dyskinesias, rigidity or abnormal postures', hint: 'Orofacial dyskinesia, choreoathetosis, catatonia' },
  { k: 'loc', l: 'Decreased level of consciousness', hint: '' },
  { k: 'auto', l: 'Autonomic dysfunction or central hypoventilation', hint: 'Heart rate and BP swings, hyperthermia' },
];
const POSS_SUPPORT: { k: string; l: string }[] = [
  { k: 'focal', l: 'New focal CNS findings' },
  { k: 'seiz', l: 'Seizures not explained by a known seizure disorder' },
  { k: 'csf', l: 'CSF pleocytosis (WBC >5/mm³)' },
  { k: 'mri', l: 'MRI features suggestive of encephalitis' },
];
function Hexagon({ on }: { on: boolean[] }) {
  const cx = 90, cy = 90, R = 70, r = 34;
  const n = on.filter(Boolean).length;
  const pt = (rad: number, a: number) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
  return (
    <svg viewBox="0 0 180 180" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label={`${n} of 6 anti-NMDAR symptom groups present`}>
      {NMDAR_GROUPS.map((g, i) => {
        const a0 = -Math.PI / 2 + (i * Math.PI) / 3 - Math.PI / 6, a1 = a0 + Math.PI / 3;
        const am = (a0 + a1) / 2;
        return (
          <g key={g.k}>
            <polygon points={`${pt(r, a0)} ${pt(R, a0)} ${pt(R, a1)} ${pt(r, a1)}`} fill={on[i] ? `hsl(${130 + i * 35} 65% 48% / .75)` : 'transparent'} stroke="currentColor" strokeOpacity={0.3} />
            <text x={cx + 52 * Math.cos(am)} y={cy + 52 * Math.sin(am) + 3} fontSize={8} textAnchor="middle" fill="currentColor">{['Behav', 'Speech', 'Seizure', 'Move', 'LOC', 'Auton'][i]}</text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={r - 4} fill={n >= 4 ? RED : n === 3 ? AMBER : 'transparent'} opacity={0.2} />
      <text x={cx} y={cy + 2} fontSize={22} fontWeight={700} textAnchor="middle" fill="currentColor">{n}</text>
      <text x={cx} y={cy + 15} fontSize={8} textAnchor="middle" fill="currentColor">of 6</text>
    </svg>
  );
}
function GrausAe() {
  const [mode, setMode] = useState<GrausMode>('nmdar');
  const [excluded, setExcluded] = useState(true);
  const [sub, setSub] = useState(true);
  const [supp, setSupp] = useState<Record<string, boolean>>({ csf: true });
  const [grp, setGrp] = useState<Record<string, boolean>>({ beh: true, speech: true, move: true, auto: true });
  const [lab, setLab] = useState(true);
  const [ter, setTer] = useState(false);
  const [glun1, setGlun1] = useState(false);
  const [lim, setLim] = useState({ sub: true, mri: true, csfEeg: true, ab: false });
  const [neosOn, setNeosOn] = useState<boolean[]>(I.NEOS_ITEMS.map(() => false));
  const groups = NMDAR_GROUPS.map((g) => !!grp[g.k]);
  const gCount = groups.filter(Boolean).length;
  const suppCount = POSS_SUPPORT.filter((x) => supp[x.k]).length;
  const nm = I.nmdar(gCount, lab, ter, glun1, excluded);
  const possible = I.possibleAE(sub, suppCount, excluded);
  const limDef = lim.sub && lim.mri && lim.csfEeg && excluded;
  const limAb = !limDef && lim.ab && excluded && (lim.mri || lim.csfEeg || lim.sub);
  const ne = I.neos(neosOn);
  const excl = <Toggle label="Reasonable exclusion of alternative causes" hint="Infection (HSV PCR), metabolic, toxic, vascular, neoplastic, psychiatric, CJD" on={excluded} onChange={setExcluded} />;
  return (
    <Frame id="graus-ae" title="Autoimmune encephalitis criteria (Graus 2016)" sub="Possible AE, probable and definite anti-NMDAR encephalitis, definite limbic encephalitis: tick findings and see which rule fires." src={['in-graus2016', 'in-schmitt2012', 'in-balu2019', 'in-canada2024']}>
      <Segmented label="Criteria set" value={mode} onChange={setMode} options={[{ v: 'possible', l: 'Possible AE' }, { v: 'nmdar', l: 'Anti-NMDAR' }, { v: 'limbic', l: 'Limbic' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          {mode === 'possible' && (<>
            <Item label={<><span className="font-medium">Subacute onset (&lt;3 months)</span><span className="block text-xs text-muted-foreground">Working memory deficits, altered mental status or psychiatric symptoms</span></>} tag={sub ? 'Met' : 'No'} on={sub} onChange={setSub} danger />
            <div className="pt-1 text-sm font-medium">At least one of</div>
            {POSS_SUPPORT.map((x) => <Item key={x.k} label={x.l} tag={supp[x.k] ? '+1' : '0'} on={!!supp[x.k]} onChange={(v) => setSupp({ ...supp, [x.k]: v })} />)}
            {excl}
          </>)}
          {mode === 'nmdar' && (<>
            <div className="text-sm font-medium">Symptom groups (rapid onset, &lt;3 months)</div>
            {NMDAR_GROUPS.map((g) => <Item key={g.k} label={<><span className="font-medium">{g.l}</span>{g.hint && <span className="block text-xs text-muted-foreground">{g.hint}</span>}</>} tag={grp[g.k] ? '+1' : '0'} on={!!grp[g.k]} onChange={(v) => setGrp({ ...grp, [g.k]: v })} />)}
            <Toggle label="Supporting laboratory result" hint="EEG: focal or diffuse slowing, disorganized or epileptic activity, or extreme delta brush; or CSF pleocytosis or oligoclonal bands" on={lab} onChange={setLab} />
            <Toggle label="Systemic teratoma" on={ter} onChange={setTer} />
            <Toggle label="IgG anti-GluN1 antibodies (CSF)" hint="Confirm in CSF; serum-only results can mislead" on={glun1} onChange={setGlun1} />
            {excl}
          </>)}
          {mode === 'limbic' && (<>
            <Item label="Subacute (<3 months) memory deficits, seizures or psychiatric symptoms (limbic system)" tag={lim.sub ? 'Met' : 'No'} on={lim.sub} onChange={(v) => setLim({ ...lim, sub: v })} />
            <Item label="Bilateral T2-FLAIR abnormality restricted to the medial temporal lobes" tag={lim.mri ? 'Met' : 'No'} on={lim.mri} onChange={(v) => setLim({ ...lim, mri: v })} />
            <Item label="CSF pleocytosis (WBC >5/mm³) or EEG epileptic or slow activity over the temporal lobes" tag={lim.csfEeg ? 'Met' : 'No'} on={lim.csfEeg} onChange={(v) => setLim({ ...lim, csfEeg: v })} />
            <Item label="Antibodies to cell-surface, synaptic or onconeural proteins" tag={lim.ab ? 'Yes' : 'No'} on={lim.ab} onChange={(v) => setLim({ ...lim, ab: v })} />
            {excl}
          </>)}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          {mode === 'possible' && (
            <Verdict tone={possible ? 'warn' : 'info'} title={possible ? 'Possible autoimmune encephalitis' : 'Possible AE not met'}>
              {possible ? `All three criteria met (subacute onset, ${suppCount} supporting feature${suppCount === 1 ? '' : 's'}, alternatives excluded). Send serum and CSF antibodies, screen for tumor, and consider first-line immunotherapy without waiting for antibody results.` : !sub ? 'Needs subacute onset (<3 months) of memory, mental status or psychiatric change.' : suppCount === 0 ? 'Needs at least one of: new focal findings, unexplained seizures, CSF pleocytosis, or suggestive MRI.' : 'Alternative causes must be reasonably excluded first (HSV above all).'}
            </Verdict>
          )}
          {mode === 'nmdar' && (<>
            <Hexagon on={groups} />
            <Verdict tone={nm === 2 ? 'stop' : nm === 1 ? 'warn' : 'info'} title={nm === 2 ? 'Definite anti-NMDAR encephalitis' : nm === 1 ? 'Probable anti-NMDAR encephalitis' : 'Probable anti-NMDAR criteria not met'}>
              {!excluded ? 'Exclude other disorders first.' : nm === 2 ? `≥1 symptom group (${gCount}) + IgG anti-GluN1 in CSF.` : nm === 1 ? (gCount >= 4 && lab ? `Rule fired: ≥4 of 6 groups (${gCount}) + supporting EEG or CSF.` : `Rule fired: 3 groups + systemic teratoma.`) : gCount >= 4 ? 'Four or more groups, but a supporting EEG or CSF result is needed.' : gCount === 3 ? 'Three groups count only with a systemic teratoma.' : `Only ${gCount} group${gCount === 1 ? '' : 's'}: needs ≥4 with a supporting test, or 3 with teratoma.`}
            </Verdict>
            {(nm >= 1) && <Verdict tone="info" title="Next steps"><Bullets items={['Pelvic ultrasound or MRI for ovarian teratoma (PET is insensitive); remove it if found.', 'First line: IV methylprednisolone 1 g/day × 5 days, IVIG 2 g/kg over 2-5 days, or plasma exchange (5 exchanges over 10 days).', 'No improvement in 5-10 days (severe): rituximab 1 g × 2, two weeks apart, or cyclophosphamide.']} /></Verdict>}
            <details className="rounded-lg border p-2 text-sm">
              <summary className="cursor-pointer font-medium">NEOS score: 1-year outcome ({ne.score}/5)</summary>
              <div className="mt-2 space-y-1.5">
                {I.NEOS_ITEMS.map((it, i) => <Item key={it} label={it} tag={neosOn[i] ? '+1' : '0'} on={neosOn[i]} onChange={(v) => setNeosOn(neosOn.map((o, j) => (j === i ? v : o)))} />)}
                <p className="text-xs text-muted-foreground">Poor status (mRS ≥3) at 1 year: 3% with 0-1 points, 69% with 4-5 points (382 patients).{ne.band === 'mid' ? ' Scores of 2-3 fall between these bands.' : ''}</p>
              </div>
            </details>
          </>)}
          {mode === 'limbic' && (
            <Verdict tone={limDef || limAb ? 'stop' : 'info'} title={limDef ? 'Definite autoimmune limbic encephalitis' : limAb ? 'Definite via antibodies' : 'Definite limbic encephalitis not met'}>
              {limDef ? 'All four criteria met; antibodies are not required. Test them anyway: they predict tumor and treatment response.' : limAb ? 'The clinical-imaging triad is incomplete, but a cell-surface, synaptic or onconeural antibody makes it definite.' : !excluded ? 'Exclude alternatives, especially HSV (temporal lobes), glioma and post-ictal change.' : 'Needs all of the subacute limbic syndrome, bilateral medial temporal T2-FLAIR change and CSF or EEG support, or an antibody.'}
            </Verdict>
          )}
          <p className="text-xs text-muted-foreground">Criteria allow treatment before antibody results return. Extreme delta brush appeared in 30% of adults with anti-NMDAR encephalitis on continuous EEG.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Antibody atlas and reverse quiz */
function Neuron({ site, name }: { site: I.Site; name: string }) {
  const surf = site === 'surface';
  return (
    <svg viewBox="0 0 300 130" className="h-auto w-full" role="img" aria-label={`${name}: ${surf ? 'cell-surface' : 'intracellular'} antigen`}>
      <ellipse cx={120} cy={65} rx={80} ry={48} fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
      <circle cx={120} cy={65} r={18} fill="currentColor" fillOpacity={0.1} stroke="currentColor" strokeOpacity={0.4} />
      <text x={120} y={68} fontSize={8} textAnchor="middle" fill="currentColor">nucleus</text>
      <line x1={200} y1={65} x2={290} y2={65} stroke="currentColor" strokeOpacity={0.4} strokeWidth={3} />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = -Math.PI / 2 + (i - 2) * 0.5;
        const x = 120 + 80 * Math.cos(a), y = 65 + 48 * Math.sin(a);
        return <rect key={i} x={x - 4} y={y - 6} width={8} height={12} rx={2} fill={surf ? RED : GRAY} opacity={surf ? 0.9 : 0.35} />;
      })}
      {[0, 1, 2].map((i) => <circle key={i} cx={80 + i * 30} cy={88 - (i % 2) * 40} r={5} fill={surf ? GRAY : RED} opacity={surf ? 0.3 : 0.9} />)}
      <text x={220} y={20} fontSize={9} fill={surf ? RED : 'currentColor'} fontWeight={surf ? 700 : 400}>Surface: antibody pathogenic</text>
      <text x={220} y={32} fontSize={8} fill="currentColor" className="text-muted-foreground">→ responds to immunotherapy</text>
      <text x={220} y={104} fontSize={9} fill={!surf ? RED : 'currentColor'} fontWeight={!surf ? 700 : 400}>Intracellular: T-cell injury</text>
      <text x={220} y={116} fontSize={8} fill="currentColor" className="text-muted-foreground">→ treat tumor; less response</text>
    </svg>
  );
}
function shuffleIdx(n: number, seed: number) {
  const a = Array.from({ length: n }, (_, i) => i);
  let s = (seed * 9301 + 49297) % 233280;
  for (let i = n - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function AntibodyMatch() {
  const [mode, setMode] = useState<'atlas' | 'quiz'>('atlas');
  const [id, setId] = useState('nmdar');
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const ab = I.ANTIBODIES.find((a) => a.id === id) ?? I.ANTIBODIES[0];
  const order = useMemo(() => shuffleIdx(I.ANTIBODIES.length, 11), []);
  const target = I.ANTIBODIES[order[round % order.length]];
  const options = useMemo(() => {
    const others = shuffleIdx(I.ANTIBODIES.length, round + 3).map((i) => I.ANTIBODIES[i]).filter((a) => a.id !== target.id).slice(0, 3);
    const all = [target, ...others];
    return shuffleIdx(all.length, round + 17).map((i) => all[i]);
  }, [round, target]);
  const answer = (aid: string) => { if (picked) return; setPicked(aid); setScore((s) => ({ right: s.right + (aid === target.id ? 1 : 0), total: s.total + 1 })); };
  return (
    <Frame id="antibody-match" title="Antibody atlas" sub="Antibody → syndrome, target site, tumor and treatment response; then the reverse quiz from clinical clues." src={['in-graus2016', 'in-canada2024', 'in-graus2021', 'in-titulaer2013', 'in-vansonderen2016']}>
      <Segmented value={mode} onChange={(v) => { setMode(v); setPicked(null); }} options={[{ v: 'atlas', l: 'Atlas' }, { v: 'quiz', l: 'Reverse quiz' }]} />
      {mode === 'atlas' ? (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label="Antibody">
            {I.ANTIBODIES.map((a) => (
              <button key={a.id} type="button" role="radio" aria-checked={id === a.id} onClick={() => setId(a.id)}
                className={cn('rounded-lg border px-2 py-1.5 text-left text-xs transition', id === a.id ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
                <span className="font-semibold">{a.name}</span>
                <span className="block text-[10px]" style={{ color: a.site === 'surface' ? BLUE : AMBER }}>{a.site === 'surface' ? 'cell surface' : 'intracellular'}</span>
              </button>
            ))}
          </div>
          <div className="min-w-0 space-y-2" aria-live="polite">
            <Neuron site={ab.site} name={ab.name} />
            <dl className="grid gap-1.5 text-sm">
              {([['Syndrome', ab.syndrome], ['Clues', ab.clue], ['Tumor', `${ab.tumor} (${ab.cancerPct})`], ['Response', ab.response]] as const).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-muted/50 px-2 py-1"><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between text-sm"><span className="font-medium">Clue {round + 1}</span><span className="tabular-nums text-muted-foreground">Score {score.right}/{score.total}</span></div>
          <div className="rounded-xl border bg-muted/40 p-3 text-sm">{target.clue}. <span className="text-muted-foreground">Tumor association: {target.cancerPct}.</span></div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {options.map((o) => {
              const right = picked && o.id === target.id, wrong = picked === o.id && o.id !== target.id;
              return (
                <button key={o.id} type="button" onClick={() => answer(o.id)} disabled={!!picked}
                  className={cn('rounded-lg border px-3 py-2 text-left text-sm transition', right && 'border-emerald-500 bg-emerald-500/10', wrong && 'border-rose-500 bg-rose-500/10', !picked && 'hover:bg-muted')}>{o.name}</button>
              );
            })}
          </div>
          <div aria-live="polite">
            {picked && (
              <Verdict tone={picked === target.id ? 'ok' : 'stop'} title={picked === target.id ? `Correct: ${target.name}` : `It is ${target.name}`}>
                {target.syndrome}; {target.site === 'surface' ? 'cell-surface target' : 'intracellular target'}; tumor: {target.tumor}. {target.response}.
              </Verdict>
            )}
          </div>
          <button type="button" onClick={() => { setRound((r) => r + 1); setPicked(null); }} className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted">Next clue</button>
        </div>
      )}
    </Frame>
  );
}

/* ───────────── Acyclovir dose */
const ACY_DEF: Record<I.AcyAge, number> = { neo: 3.5, child: 20, adult: 70 };
const ACY_RANGE: Record<I.AcyAge, [number, number, number]> = { neo: [1, 6, 0.1], child: [5, 60, 1], adult: [35, 200, 1] };
function RenalBar({ crcl }: { crcl: number }) {
  const W = 340, pad = 12, mx = 120, sx = (v: number) => pad + (Math.min(mx, v) / mx) * (W - 2 * pad);
  const bands = [
    { a: 0, b: 10, l: '50% q24h', c: RED }, { a: 10, b: 25, l: 'q24h', c: AMBER }, { a: 25, b: 50, l: 'q12h', c: 'hsl(55 80% 45%)' }, { a: 50, b: mx, l: 'q8h', c: GREEN },
  ];
  return (
    <svg viewBox={`0 0 ${W} 58`} className="h-auto w-full" role="img" aria-label={`Creatinine clearance ${crcl} mL/min on the label dosing bands`}>
      {bands.map((b) => (
        <g key={b.l}>
          <rect x={sx(b.a)} y={14} width={sx(b.b) - sx(b.a)} height={16} fill={b.c} opacity={0.3} />
          <text x={(sx(b.a) + sx(b.b)) / 2} y={25} fontSize={8} textAnchor="middle" fill="currentColor">{b.l}</text>
        </g>
      ))}
      {[0, 10, 25, 50, 120].map((t) => <text key={t} x={sx(t)} y={44} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>)}
      <path d={`M ${sx(crcl)} 12 l -5 -8 h 10 z`} fill="currentColor" />
      <text x={W / 2} y={55} fontSize={8} textAnchor="middle" fill="currentColor">CrCl (mL/min)</text>
    </svg>
  );
}
function AcyclovirDose() {
  const [age, setAge] = useState<I.AcyAge>('adult');
  const [kg, setKg] = useState(ACY_DEF.adult);
  const [crcl, setCrcl] = useState(90);
  const [obese, setObese] = useState(false);
  const [ibw, setIbw] = useState(70);
  const [childMgkg, setChildMgkg] = useState<'20' | '10'>('20');
  const [lo, hi, step] = ACY_RANGE[age];
  const w = Math.min(hi, Math.max(lo, kg));
  const r = I.acyclovir(age, w, crcl, obese && age === 'adult' ? Math.min(ibw, w) : undefined, childMgkg === '10' ? 10 : 20);
  return (
    <Frame id="acyclovir-dose" title="Acyclovir for HSV encephalitis" sub="Age, weight and renal function → dose per infusion, interval and duration." src={['in-acy-label', 'in-idsa2008']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="Age" value={age} onChange={(v) => { setAge(v); setKg(ACY_DEF[v]); }} options={[{ v: 'neo', l: 'Neonate (<3 mo)' }, { v: 'child', l: '3 mo-<12 y' }, { v: 'adult', l: '≥12 y / adult' }]} />
          <Slider label="Actual weight" value={w} min={lo} max={hi} step={step} unit=" kg" onChange={setKg} />
          {age === 'child' && <Segmented label="Child dose basis" value={childMgkg} onChange={setChildMgkg} options={[{ v: '20', l: 'FDA label 20 mg/kg' }, { v: '10', l: 'IDSA 10 mg/kg' }]} />}
          {age === 'adult' && (<>
            <Slider label="Creatinine clearance" value={crcl} min={0} max={120} unit=" mL/min" onChange={setCrcl} />
            <Toggle label="Obese: dose on ideal body weight" on={obese} onChange={setObese} />
            {obese && <Slider label="Ideal body weight" value={Math.min(ibw, w)} min={35} max={Math.max(35, w)} unit=" kg" onChange={setIbw} />}
          </>)}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Per dose" value={`${fmt(r.perDose, r.perDose < 100 ? 1 : 0)} mg`} tone={BLUE} />
            <Stat label="Interval" value={`q${r.interval}h`} />
            <Stat label="Per day" value={`${fmt(r.daily, 0)} mg`} />
          </div>
          <p className="text-sm">{r.mgkg} mg/kg × {r.dosingWt} kg{r.useIbw ? ' (ideal body weight)' : ''}{r.pct < 100 ? ' × 50%' : ''} = <b>{fmt(r.perDose, 1)} mg</b> IV over at least 1 h. Label ceiling: 20 mg/kg q8h ({fmt(r.maxPerDose, 0)} mg per dose here).</p>
          {age === 'adult' && <RenalBar crcl={crcl} />}
          <Verdict tone="warn" title={`Duration: ${r.duration}`}>
            {age === 'neo' ? 'Neonatal HSV encephalitis: 20 mg/kg q8h for 21 days (IDSA); the label lists 10 mg/kg for 10 days. HSV PCR sensitivity is lower in neonates (75-100%).' : 'Repeat the LP in 3-7 days if the first HSV PCR was negative but suspicion stays high.'}
          </Verdict>
          <Verdict tone="info" title="Kidney protection">Infuse over at least 1 hour with adequate hydration: acyclovir crystals can form in renal tubules. Monitor renal function and recalculate the interval when clearance falls.</Verdict>
          {age === 'child' && <p className="text-xs text-muted-foreground">Label bands for renal impairment are given for adults; adjust children with renal impairment with pediatric pharmacy input.</p>}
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
  'iec-criteria': () => <IecCriteria />,
  'graus-ae': () => <GrausAe />,
  'antibody-match': () => <AntibodyMatch />,
  'acyclovir-dose': () => <AcyclovirDose />,
};
