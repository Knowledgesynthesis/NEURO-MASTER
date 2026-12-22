/* eslint-disable react-refresh/only-export-components */
import { useState, type ReactElement, type ReactNode } from 'react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as B from '@/lib/clinical/bleed';

/* ───────────────────────── shared bits */
const RED = 'hsl(352 75% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';
const GRAY = 'hsl(220 10% 55%)';
const BLOOD = 'hsl(0 72% 45%)';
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
function Item({ label, tag, on, onChange, danger }: { label: string; tag: string; on: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? (danger ? 'border-rose-500 bg-rose-500/10' : 'border-primary bg-primary/10') : 'hover:bg-muted')}>
      <span className="min-w-0">{label}</span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? (danger ? 'bg-rose-600 text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground')}>{tag}</span>
    </button>
  );
}

/** Points row: label, the points it adds now. */
function PointRow({ label, pts, detail }: { label: string; pts: number; detail?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b py-1 text-sm last:border-0">
      <span className="min-w-0">{label}{detail && <span className="ml-1 text-xs text-muted-foreground">{detail}</span>}</span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', pts > 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>+{pts}</span>
    </div>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/* ═════════════════════════ Topic 1: intracerebral hemorrhage */

/* ───────────── ABC/2 hematoma volume with slice stack */
const ABC_PRESETS: Record<string, { l: string; a: number; b: number; n: number; th: 5 | 10; shape: 'regular' | 'irregular' }> = {
  putamen: { l: 'Putaminal, 22 mL', a: 4.5, b: 3, n: 7, th: 5, shape: 'regular' },
  lobar: { l: 'Lobar CAA, ~45 mL', a: 6, b: 4.5, n: 7, th: 5, shape: 'regular' },
  cereb: { l: 'Cerebellar, ~16 mL', a: 3.5, b: 3, n: 6, th: 5, shape: 'regular' },
  warf: { l: 'Warfarin, irregular', a: 6.5, b: 4.5, n: 9, th: 5, shape: 'irregular' },
};
function Abc2Tool() {
  const [a, setA] = useState(5);
  const [b, setB] = useState(4);
  const [n, setN] = useState(8);
  const [th, setTh] = useState<5 | 10>(5);
  const [shape, setShape] = useState<'regular' | 'irregular'>('regular');
  const [weighted, setWeighted] = useState(true);
  const [view, setView] = useState(3);
  const prof = B.sliceProfile(n, shape);
  const cWeighted = B.sliceC(prof, th);
  const cAll = Math.round(n * th) / 10;
  const c = weighted ? cWeighted : cAll;
  const vol = B.abc2(a, b, c);
  const ell = B.ellipsoid(a, b, c);
  const plan = B.planimetric(a, b, prof, th);
  const over = plan > 0 ? Math.round(((vol - plan) / plan) * 100) : 0;
  const v = Math.min(view, n - 1);
  const f = prof[v] ?? 0;
  const rx = (a / 2) * 14 * Math.sqrt(f), ry = (b / 2) * 14 * Math.sqrt(f);
  const pick = (k: string) => { const p = ABC_PRESETS[k]; setA(p.a); setB(p.b); setN(p.n); setTh(p.th); setShape(p.shape); setView(Math.floor(p.n / 2)); };
  const barX = (mL: number) => 10 + (Math.min(mL, 100) / 100) * 320;
  return (
    <Frame id="abc2" title="ABC/2: hematoma volume at the bedside" sub="Measure A on the slice with the largest bleed, B at 90° to it, count the slices for C. The stack on the right shows Kothari's slice weighting; the volume bar shows the ICH-score 30 mL line." src={['bl-kothari', 'bl-sims', 'bl-hemphill', 'bl-aha2026-ttk']}>
      <Chips label="Patients" onPick={pick} items={Object.entries(ABC_PRESETS).map(([v2, p]) => ({ v: v2, l: p.l }))} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="A: largest diameter" value={a} min={1} max={9} step={0.5} unit=" cm" onChange={setA} />
          <Slider label="B: diameter at 90° to A" value={b} min={1} max={7} step={0.5} unit=" cm" onChange={(x) => setB(Math.min(x, a))} hint="B is never larger than A" />
          <Slider label="Slices with blood" value={n} min={1} max={14} onChange={(x) => { setN(x); setView(Math.min(view, x - 1)); }} />
          <Segmented label="Slice thickness" value={String(th) as '5' | '10'} options={[{ v: '5', l: '5 mm' }, { v: '10', l: '10 mm' }]} onChange={(x) => setTh(x === '10' ? 10 : 5)} />
          <Segmented label="Hematoma shape" value={shape} options={[{ v: 'regular', l: 'Regular (ellipsoid)' }, { v: 'irregular', l: 'Irregular (lobulated)' }]} onChange={setShape} />
          <Toggle label="Kothari slice weighting for C" on={weighted} onChange={setWeighted} hint="Slice >75% of the largest = 1; 25-75% = 0.5; <25% = 0" />
        </div>
        <div className="min-w-0">
          <svg viewBox="0 0 340 200" className="h-auto w-full" role="img" aria-label={`Axial slice ${v + 1} of ${n} with hematoma, and the slice stack`}>
            <g className="text-muted-foreground">
              <ellipse cx={95} cy={100} rx={80} ry={92} fill="none" stroke="currentColor" strokeWidth={3} strokeOpacity={0.6} />
              <ellipse cx={95} cy={100} rx={72} ry={84} fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeOpacity={0.3} />
              <line x1={95} y1={18} x2={95} y2={182} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 3" />
              <text x={95} y={12} fontSize={8} textAnchor="middle" fill="currentColor">axial slice {v + 1}/{n}</text>
            </g>
            {f > 0 && (
              <g>
                <ellipse cx={120} cy={95} rx={Math.max(2, rx)} ry={Math.max(2, ry)} fill={BLOOD} fillOpacity={0.85} transform="rotate(-20 120 95)" />
                <line x1={120 - rx * Math.cos(0.35)} y1={95 + rx * Math.sin(0.35)} x2={120 + rx * Math.cos(0.35)} y2={95 - rx * Math.sin(0.35)} stroke="white" strokeWidth={1.4} />
                <line x1={120 - ry * Math.sin(0.35)} y1={95 - ry * Math.cos(0.35)} x2={120 + ry * Math.sin(0.35)} y2={95 + ry * Math.cos(0.35)} stroke="white" strokeWidth={1.4} strokeDasharray="3 2" />
                <text x={120 + rx * Math.cos(0.35) + 4} y={95 - rx * Math.sin(0.35)} fontSize={9} fontWeight={700} fill="currentColor">A</text>
                <text x={120 + ry * Math.sin(0.35) + 3} y={95 + ry * Math.cos(0.35) + 8} fontSize={9} fontWeight={700} fill="currentColor">B</text>
              </g>
            )}
            <g>
              <text x={262} y={12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">slice stack (sagittal)</text>
              {prof.map((p, i) => {
                const w = B.sliceWeight(p);
                const y = 20 + i * (170 / n);
                const h = Math.max(3, 170 / n - 2);
                const len = 20 + 120 * p;
                return (
                  <g key={`s${i}`} onClick={() => setView(i)} style={{ cursor: 'pointer' }}>
                    <rect x={262 - len / 2} y={y} width={len} height={h} rx={2} fill={BLOOD} fillOpacity={weighted ? (w === 1 ? 0.85 : w === 0.5 ? 0.45 : 0.12) : 0.7} stroke={i === v ? 'currentColor' : 'none'} strokeWidth={1.5} />
                    {weighted && h >= 8 && <text x={334} y={y + h / 2 + 3} fontSize={7} textAnchor="end" fill="currentColor">{w}</text>}
                  </g>
                );
              })}
            </g>
          </svg>
          <Slider label="View slice" value={v + 1} min={1} max={n} onChange={(x) => setView(x - 1)} hint={`This slice: ${Math.round(f * 100)}% of the largest area → counts ${B.sliceWeight(f)}`} />
        </div>
      </div>
      <div className="mt-3 rounded-xl bg-muted/50 p-3 text-center font-mono text-sm" aria-live="polite">
        V = A × B × C / 2 = {fmt(a, 1)} × {fmt(b, 1)} × {fmt(c, 1)} / 2 = <b>{fmt(vol, 1)} mL</b>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="ABC/2" value={`${fmt(vol, 1)} mL`} tone={vol >= 30 ? RED : GREEN} />
        <Stat label="Ellipsoid πABC/6" value={`${fmt(ell, 1)} mL`} />
        <Stat label="Slice-by-slice (true)" value={`${fmt(plan, 1)} mL`} tone={BLUE} />
        <Stat label="ABC/2 error" value={`${over > 0 ? '+' : ''}${over}%`} tone={Math.abs(over) > 20 ? AMBER : undefined} />
      </div>
      <svg viewBox="0 0 340 44" className="mt-2 h-auto w-full" role="img" aria-label={`Volume ${fmt(vol, 1)} mL against the 30 mL line`}>
        <rect x={10} y={16} width={320} height={10} rx={5} fill="currentColor" className="text-muted-foreground" fillOpacity={0.15} />
        <rect x={10} y={16} width={Math.max(2, barX(vol) - 10)} height={10} rx={5} fill={vol >= 30 ? RED : GREEN} />
        {[30, 60].map((m) => (
          <g key={m}>
            <line x1={barX(m)} x2={barX(m)} y1={8} y2={32} stroke={AMBER} strokeDasharray="3 2" />
            <text x={barX(m)} y={42} fontSize={8} textAnchor="middle" fill={AMBER}>{m === 30 ? '30 mL: ICH score +1' : '60 mL'}</text>
          </g>
        ))}
        <text x={10} y={10} fontSize={8} fill="currentColor" className="text-muted-foreground">0</text>
        <text x={330} y={10} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">100 mL</text>
      </svg>
      <Verdict tone={vol >= 30 ? 'warn' : 'info'} title={vol >= 30 ? `${fmt(vol, 1)} mL: at or above 30 mL` : `${fmt(vol, 1)} mL: below 30 mL`}>
        ABC/2 replaces π/6 (0.52) with 1/2, so it reads about 5% below the true ellipsoid. With irregular or anticoagulant-related clots the shape departs from an ellipsoid and the formula errs more; Kothari&apos;s half-weighting of small slices corrects part of this. {vol >= 30 && vol <= 80 ? 'Lobar 30-80 mL is the ENRICH/2026 guideline range for minimally invasive evacuation (age <80, GCS 5-14, mRS 0-1, within 24-48 h).' : ''}
      </Verdict>
    </Frame>
  );
}

/* ───────────── ICH score */
const ICH_PRESETS: Record<string, { l: string; x: B.IchInput }> = {
  small: { l: 'Small putaminal', x: { gcs: 14, volume: 12, ivh: false, infratentorial: false, age: 58 } },
  thal: { l: 'Thalamic with IVH', x: { gcs: 11, volume: 18, ivh: true, infratentorial: false, age: 71 } },
  lobar: { l: 'Large lobar, 84 y', x: { gcs: 9, volume: 48, ivh: true, infratentorial: false, age: 84 } },
  pons: { l: 'Pontine, comatose', x: { gcs: 4, volume: 9, ivh: true, infratentorial: true, age: 66 } },
};
function IchScoreTool() {
  const [x, setX] = useState<B.IchInput>(ICH_PRESETS.thal.x);
  const s = B.ichScore(x);
  const mort = B.ICH_MORTALITY[s.total];
  const set = (p: Partial<B.IchInput>) => setX({ ...x, ...p });
  return (
    <Frame id="ich-score" title="ICH score (Hemphill 2001)" sub="Five items, 0-6 points. The bars are the 30-day mortality of the 1997-98 derivation cohort, where many deaths followed early withdrawal of care." src={['bl-hemphill', 'bl-morgenstern', 'bl-aha2026-ttk']}>
      <Chips label="Patients" onPick={(k) => setX(ICH_PRESETS[k].x)} items={Object.entries(ICH_PRESETS).map(([v, p]) => ({ v, l: p.l }))} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="Glasgow Coma Scale" value={x.gcs} min={3} max={15} onChange={(v) => set({ gcs: v })} hint="3-4 = 2 points, 5-12 = 1, 13-15 = 0" />
          <Slider label="Hematoma volume (ABC/2)" value={x.volume} min={0} max={120} unit=" mL" onChange={(v) => set({ volume: v })} />
          <Slider label="Age" value={x.age} min={18} max={100} unit=" y" onChange={(v) => set({ age: v })} />
          <Item label="Intraventricular extension" tag={x.ivh ? '+1' : '0'} on={x.ivh} onChange={(v) => set({ ivh: v })} />
          <Item label="Infratentorial origin (cerebellum, brainstem)" tag={x.infratentorial ? '+1' : '0'} on={x.infratentorial} onChange={(v) => set({ infratentorial: v })} />
        </div>
        <div className="min-w-0">
          <PointRow label="GCS" detail={`${x.gcs}`} pts={s.items.gcs} />
          <PointRow label="Volume ≥30 mL" detail={`${x.volume} mL`} pts={s.items.volume} />
          <PointRow label="IVH" pts={s.items.ivh} />
          <PointRow label="Infratentorial" pts={s.items.infratentorial} />
          <PointRow label="Age ≥80 y" detail={`${x.age} y`} pts={s.items.age} />
          <Plot w={340} h={170} x={[-0.6, 6.6]} y={[0, 100]} xTicks={[0, 1, 2, 3, 4, 5, 6]} yTicks={[0, 50, 100]} xLabel="ICH score" yLabel="30-day mortality %">
            {(sx, sy) => B.ICH_MORTALITY.map((m, i) => (
              <g key={`m${i}`}>
                <rect x={sx(i) - 13} y={sy(m ?? 0)} width={26} height={Math.max(0, sy(0) - sy(m ?? 0))} rx={3} fill={i === s.total ? RED : GRAY} fillOpacity={i === s.total ? 0.9 : 0.4} />
                <text x={sx(i)} y={sy(m ?? 0) - 3} fontSize={9} textAnchor="middle" fill="currentColor">{m === null ? 'n/a' : `${m}%`}</text>
              </g>
            ))}
          </Plot>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2"><Stat label="ICH score" value={`${s.total} / 6`} tone={s.total >= 3 ? RED : s.total >= 1 ? AMBER : GREEN} /><Stat label="Derivation 30-day mortality" value={mort === null ? 'no patients' : `${mort}%`} /></div>
      <div className="mt-3">
        <Verdict tone="warn" title="Use it to describe severity, not to set limits">
          Mortality rose steadily with the score (0 → 0%, 5 → 100%), but the cohort included early do-not-resuscitate orders. When full support is given for the first days, observed mortality falls below the score&apos;s prediction (Morgenstern 2015). The 2026 AHA/ASA guideline: baseline severity scores must not be the sole basis for limiting life-sustaining treatment; check for sedation, seizures, hydrocephalus and delirium first.
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── Anticoagulant and antiplatelet reversal */
type Drug = 'warfarin' | 'apixaban' | 'rivaroxaban' | 'edoxaban' | 'dabigatran' | 'ufh' | 'enox' | 'antiplatelet';
const DRUGS: { v: Drug; l: string }[] = [
  { v: 'warfarin', l: 'Warfarin' }, { v: 'apixaban', l: 'Apixaban' }, { v: 'rivaroxaban', l: 'Rivaroxaban' }, { v: 'edoxaban', l: 'Edoxaban' },
  { v: 'dabigatran', l: 'Dabigatran' }, { v: 'ufh', l: 'Heparin (UFH)' }, { v: 'enox', l: 'Enoxaparin' }, { v: 'antiplatelet', l: 'Antiplatelet' },
];
function ReversalTool() {
  const [drug, setDrug] = useState<Drug>('warfarin');
  const [kg, setKg] = useState(80);
  const [inr, setInr] = useState(3.2);
  const [hours, setHours] = useState(4);
  const [rate, setRate] = useState(1000);
  const [bolus, setBolus] = useState(0);
  const [enox, setEnox] = useState(80);
  const [surgery, setSurgery] = useState(false);
  let tone: Tone = 'stop';
  let title = '';
  let body: ReactNode = null;
  let labs: string[] = [];
  if (drug === 'warfarin') {
    const p = B.pccVka(inr, kg);
    title = p.dose > 0 ? `4F-PCC ${p.dose.toLocaleString()} units IV + vitamin K 10 mg IV` : 'INR too low for PCC';
    tone = p.dose > 0 ? 'stop' : 'info';
    body = <Bullets items={[
      <>{p.band}: {p.perKg} units/kg × {kg} kg{p.capped ? <> = capped at the label maximum {p.max.toLocaleString()} units (weights &gt;100 kg do not raise the dose)</> : ''}.</>,
      <>4F-PCC is preferred over fresh frozen plasma for INR ≥2.0 (COR 1). Infuse at about 3 units/kg/min (max 8.4 mL/min).</>,
      <>Vitamin K 10 mg IV with or right after PCC: PCC lasts hours, vitamin K prevents the INR from rebounding.</>,
      <>Boxed warning: arterial and venous thrombosis.</>,
    ]} />;
    labs = ['INR 15-30 min after PCC, then every 6 h for 24 h', 'CBC, fibrinogen', 'Repeat CT for expansion'];
  } else if (drug === 'apixaban' || drug === 'rivaroxaban' || drug === 'edoxaban') {
    const d = B.pccFxa(kg);
    const recent = hours <= 2;
    title = `4F-PCC (or aPCC) 50 units/kg = ${d.toLocaleString()} units IV`;
    body = <Bullets items={[
      <>2026 AHA/ASA: 4F-PCC or activated PCC may be reasonable for factor Xa inhibitor ICH (COR 2b). NCS/SCCM dose 50 units/kg; no maximum is stated there.</>,
      <>Andexanet alfa is gone from US practice: FDA found its risks outweigh benefits (Dec 2025) and US sales ended 22 Dec 2025. In ANNEXA-I it improved hemostasis (67.0% vs 53.1%) but caused more thrombosis (10.3% vs 5.6%) and ischemic stroke (6.5% vs 1.5%), with no gain in function or survival.</>,
      recent ? <>Last dose {hours} h ago: activated charcoal 50 g if intubated with enteral access and within 2 h of ingestion.</> : <>Last dose {hours} h ago: beyond the 2-h charcoal window.</>,
      <>Give it if the dose was taken within about 3-5 half-lives, or with liver failure.</>,
    ]} />;
    labs = ['Drug-specific anti-Xa level if available (do not wait for it)', 'CBC, creatinine', 'Repeat CT'];
  } else if (drug === 'dabigatran') {
    title = 'Idarucizumab 5 g IV (two 2.5-g vials)';
    body = <Bullets items={[
      <>Given as two consecutive infusions or back-to-back boluses (COR 2a). A second 5 g dose may be considered if bleeding recurs with prolonged clotting times.</>,
      <>No idarucizumab available: hemodialysis removes dabigatran (NCS/SCCM).</>,
      <>Dabigatran may be restarted 24 h after idarucizumab if hemostasis allows.</>,
    ]} />;
    labs = ['aPTT and thrombin time', 'Creatinine (renal clearance)', 'Repeat CT'];
  } else if (drug === 'ufh') {
    const units = rate * 3 + bolus;
    const p = B.protamineUfh(units);
    title = `Protamine ${fmt(p.mg, 0)} mg IV over 10 min`;
    body = <Bullets items={[
      <>Heparin in the last 3 h: {rate} units/h × 3 h{bolus ? ` + ${bolus} unit bolus` : ''} = {units.toLocaleString()} units → 1 mg per 100 units = {fmt(units / 100, 0)} mg{p.capped ? ', capped at the 50 mg single maximum' : ''}.</>,
      <>Repeat 0.5 mg per 100 units if aPTT stays prolonged. Stop the infusion first.</>,
      <>Boxed warning: hypotension, pulmonary vasoconstriction and anaphylaxis (fish allergy, NPH insulin, prior protamine). Give slowly; have vasopressors ready.</>,
    ]} />;
    labs = ['aPTT 15 min after the dose', 'Platelets'];
  } else if (drug === 'enox') {
    const p = B.protamineEnox(enox, hours);
    title = `Protamine ${fmt(p.mg, 0)} mg IV`;
    tone = 'warn';
    body = <Bullets items={[
      <>Enoxaparin {enox} mg, {hours} h ago: {p.per === 1 ? '1 mg protamine per 1 mg (within 8 h)' : '0.5 mg protamine per 1 mg (more than 8 h)'}{p.capped ? ', capped at 50 mg' : ''}.</>,
      <>Protamine only partly neutralizes the anti-Xa effect of LMWH (2022 guideline COR 2b).</>,
    ]} />;
    labs = ['Anti-Xa level', 'aPTT', 'Creatinine'];
  } else {
    tone = surgery ? 'warn' : 'info';
    title = surgery ? 'Emergency neurosurgery: platelet transfusion may be considered' : 'No platelet transfusion';
    body = <Bullets items={[
      surgery ? <>Platelets might be considered to reduce postoperative bleeding (2022 guideline COR 2b).</> : <>Platelet transfusion without planned surgery is potentially harmful (COR 3: Harm, 2022 and 2026). PATCH: death or dependence higher with transfusion (adjusted OR 2.05).</>,
      <>Desmopressin: benefit on hematoma expansion uncertain (COR 2b).</>,
      <>Hold the antiplatelet; restarting later appears safe (2026).</>,
    ]} />;
    labs = ['Platelet count', 'Repeat CT'];
  }
  return (
    <Frame id="reversal" title="Reversal at the door" sub="Pick the drug, set the numbers. Start reversal within 60 min of arrival without waiting for coagulation results (Code ICH, 2026)." src={['bl-aha2026-hcp', 'bl-aha2022', 'bl-ncs2016', 'bl-kcentra', 'bl-praxbind', 'bl-protamine', 'bl-fda-andexxa', 'bl-annexa', 'bl-patch']}>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Antithrombotic">
        {DRUGS.map((d) => (
          <button key={d.v} type="button" role="radio" aria-checked={drug === d.v} onClick={() => setDrug(d.v)} className={cn('rounded-lg border px-2.5 py-1 text-xs font-medium transition sm:text-sm', drug === d.v ? 'border-primary bg-primary/15' : 'hover:bg-muted')}>{d.l}</button>
        ))}
      </div>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        {drug !== 'antiplatelet' && drug !== 'ufh' && drug !== 'enox' && drug !== 'dabigatran' && <Slider label="Weight" value={kg} min={30} max={180} unit=" kg" onChange={setKg} />}
        {drug === 'warfarin' && <Slider label="INR" value={inr} min={1} max={10} step={0.1} onChange={setInr} />}
        {(drug === 'apixaban' || drug === 'rivaroxaban' || drug === 'edoxaban' || drug === 'enox') && <Slider label="Hours since last dose" value={hours} min={0} max={24} step={0.5} unit=" h" onChange={setHours} />}
        {drug === 'ufh' && <><Slider label="Heparin infusion" value={rate} min={0} max={2500} step={50} unit=" units/h" onChange={setRate} /><Slider label="Bolus in the last 3 h" value={bolus} min={0} max={10000} step={500} unit=" units" onChange={setBolus} /></>}
        {drug === 'enox' && <Slider label="Last enoxaparin dose" value={enox} min={20} max={150} step={10} unit=" mg" onChange={setEnox} />}
        {drug === 'antiplatelet' && <Toggle label="Emergency neurosurgery planned" on={surgery} onChange={setSurgery} />}
      </div>
      <div className="mt-3"><Verdict tone={tone} title={title}>{body}</Verdict></div>
      <div className="mt-2 rounded-xl bg-muted/50 p-3 text-sm"><span className="font-semibold">Follow: </span>{labs.join(' · ')}</div>
    </Frame>
  );
}

/* ───────────── ICH blood pressure trajectory */
function IchBp() {
  const [sbp0, setSbp0] = useState(196);
  const [tau, setTau] = useState(15);
  const [goal, setGoal] = useState(135);
  const [wobble, setWobble] = useState(false);
  const mins = Array.from({ length: 73 }, (_, i) => i * 5);
  const plan = B.sbpPlan(sbp0, goal, tau, mins).map(([m, v]) => [m, wobble ? v + 14 * Math.sin(m / 9) * Math.exp(-m / 400) : v] as [number, number]);
  const tGoal = B.minutesToGoal(sbp0, goal, tau);
  const drop = B.firstHourDrop(sbp0, goal, tau);
  const minSbp = Math.min(...plan.map((p) => p[1]));
  const over220 = sbp0 > 220;
  const below140 = sbp0 < 140;
  let tone: Tone = 'ok';
  let title = `Goal reached in about ${tGoal} min`;
  const notes: ReactNode[] = [];
  if (below140) { tone = 'info'; title = 'SBP already below 140 mmHg'; notes.push('No acute lowering needed; avoid hypotension.'); }
  else if (over220) {
    if (drop >= 30) { tone = 'stop'; title = `SBP >220: ${drop}% fall in the first hour is too fast`; }
    else { tone = 'ok'; title = `SBP >220: ${drop}% fall in the first hour (under 30%)`; }
    notes.push('2026 guideline: for initial SBP >220, lower more slowly (over more than an hour, or an initial relative reduction under 30%); rapid lowering harmed the kidneys (ATACH-2 renal events 9.0% vs 4.0%).');
  } else if (tGoal > 60) { tone = 'warn'; title = `Goal reached at ${tGoal} min: slower than 30-60 min`; notes.push('2026 guideline (COR 1): reach SBP 130-140 within 30-60 min of starting treatment, ideally within 6 h of onset.'); }
  else notes.push('2026 guideline (COR 1): initial SBP 140-220 → SBP 130-140 within 30-60 min. INTERACT3 bundled this with glucose, fever and warfarin-reversal targets.');
  if (minSbp < 130) { tone = 'stop'; notes.push('The curve dips below 130 mmHg: stop acute lowering at 130 (2022: <130 potentially harmful).'); }
  if (wobble) notes.push('Variability: peaks and swings in SBP are linked to worse outcomes; titrate a continuous infusion smoothly (2022 COR 2a).');
  return (
    <Frame id="ich-bp" title="Blood pressure in the first hours of ICH" sub="Set the arrival SBP and how fast you titrate. Green band: the 2026 target 130-140 mmHg; the red line at 130 is the floor." src={['bl-aha2026-ttk', 'bl-aha2026-hcp', 'bl-aha2022', 'bl-interact2', 'bl-atach2', 'bl-interact3', 'bl-nicardipine', 'bl-clevidipine', 'bl-labetalol']}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <Slider label="Arrival SBP" value={sbp0} min={120} max={260} step={2} unit=" mmHg" onChange={setSbp0} />
        <Slider label="Titration speed (time constant)" value={tau} min={5} max={90} step={5} unit=" min" onChange={setTau} hint="Smaller = faster fall" />
        <Slider label="Goal SBP" value={goal} min={120} max={150} step={5} unit=" mmHg" onChange={setGoal} />
      </div>
      <div className="mt-2"><Toggle label="Show a poorly controlled, swinging infusion" on={wobble} onChange={setWobble} /></div>
      <div className="mt-2 min-w-0">
        <Plot w={360} h={220} x={[0, 360]} y={[100, 270]} xTicks={[0, 30, 60, 120, 180, 240, 300, 360]} yTicks={[110, 130, 140, 160, 180, 220, 260]} xLabel="minutes from first antihypertensive dose" yLabel="SBP mmHg">
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(140)} width={sx(360) - sx(0)} height={sy(130) - sy(140)} fill={GREEN} fillOpacity={0.18} />
              <line x1={sx(0)} x2={sx(360)} y1={sy(130)} y2={sy(130)} stroke={RED} strokeDasharray="4 3" />
              <line x1={sx(0)} x2={sx(360)} y1={sy(220)} y2={sy(220)} stroke={AMBER} strokeDasharray="4 3" />
              <rect x={sx(30)} y={sy(270)} width={sx(60) - sx(30)} height={sy(100) - sy(270)} fill={BLUE} fillOpacity={0.07} />
              <text x={sx(45)} y={sy(262)} fontSize={8} textAnchor="middle" fill={BLUE}>30-60 min</text>
              <text x={sx(356)} y={sy(222) - 2} fontSize={8} textAnchor="end" fill={AMBER}>220: slow down above</text>
              <text x={sx(356)} y={sy(128) + 9} fontSize={8} textAnchor="end" fill={RED}>130 floor</text>
              <path d={pathOf(plan, sx, sy)} fill="none" stroke={VIOLET} strokeWidth={2.4} />
              {tGoal > 0 && tGoal <= 360 && <circle cx={sx(tGoal)} cy={sy(goal + 5)} r={4} fill={VIOLET} />}
            </g>
          )}
        </Plot>
      </div>
      <div className="grid grid-cols-3 gap-2"><Stat label="Time to goal" value={below140 ? '–' : `${tGoal} min`} /><Stat label="First-hour fall" value={`${drop}%`} tone={over220 && drop >= 30 ? RED : undefined} /><Stat label="Lowest SBP" value={`${fmt(minSbp)} mmHg`} tone={minSbp < 130 ? RED : undefined} /></div>
      <div className="mt-3"><Verdict tone={tone} title={title}><Bullets items={notes} /></Verdict></div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead><tr className="border-b text-xs text-muted-foreground"><th className="py-1 pr-2">Drug (FDA label)</th><th className="py-1 pr-2">Start</th><th className="py-1 pr-2">Titrate</th><th className="py-1">Limit</th></tr></thead>
          <tbody>
            <tr className="border-b"><td className="py-1 pr-2 font-medium">Nicardipine infusion</td><td className="pr-2">5 mg/h</td><td className="pr-2">+2.5 mg/h every 15 min (every 5 min for rapid)</td><td>15 mg/h</td></tr>
            <tr className="border-b"><td className="py-1 pr-2 font-medium">Clevidipine infusion</td><td className="pr-2">1-2 mg/h</td><td className="pr-2">double every 90 s, then smaller steps every 5-10 min; most need 4-6 mg/h</td><td>≤1000 mL (avg 21 mg/h) per 24 h; not with soy or egg allergy</td></tr>
            <tr><td className="py-1 pr-2 font-medium">Labetalol IV</td><td className="pr-2">20 mg over 2 min</td><td className="pr-2">40 or 80 mg every 10 min, or 2 mg/min infusion</td><td>300 mg total</td></tr>
          </tbody>
        </table>
      </div>
    </Frame>
  );
}


/* ═════════════════════════ Topic 2: subarachnoid hemorrhage */

/* ───────────── Grades from one patient: Hunt-Hess, WFNS, modified Fisher */
const HH: { g: number; l: string }[] = [
  { g: 1, l: 'Asymptomatic or mild headache' },
  { g: 2, l: 'Moderate-severe headache, nuchal rigidity, ± cranial nerve palsy' },
  { g: 3, l: 'Confusion, lethargy or mild focal deficit' },
  { g: 4, l: 'Stupor and/or hemiparesis' },
  { g: 5, l: 'Coma and/or extensor posturing' },
];
const SAH_PRESETS: Record<string, { l: string; gcs: number; def: boolean; hh: number; sah: 'none' | 'thin' | 'thick'; ivh: boolean }> = {
  good: { l: 'Thunderclap, alert', gcs: 15, def: false, hh: 2, sah: 'thin', ivh: false },
  drowsy: { l: 'Drowsy, thick blood', gcs: 13, def: false, hh: 3, sah: 'thick', ivh: false },
  poor: { l: 'Stupor, hemiparesis, IVH', gcs: 9, def: true, hh: 4, sah: 'thick', ivh: true },
  coma: { l: 'Coma', gcs: 5, def: true, hh: 5, sah: 'thick', ivh: true },
};
const MF_OR: Record<number, string> = { 0: 'reference', 1: 'reference (grades 0-1)', 2: 'OR 1.6 vs 0-1', 3: 'OR 1.6 vs 0-1', 4: 'OR 2.2 vs 0-1' };
function SahCt({ sah, ivh }: { sah: 'none' | 'thin' | 'thick'; ivh: boolean }) {
  const op = sah === 'none' ? 0 : sah === 'thin' ? 0.35 : 0.9;
  const sw = sah === 'thick' ? 7 : 3;
  return (
    <svg viewBox="0 0 220 230" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label={`Axial CT schematic at the basal cisterns: ${sah} subarachnoid blood${ivh ? ' with intraventricular blood' : ''}`}>
      <g className="text-muted-foreground">
        <ellipse cx={110} cy={118} rx={96} ry={108} fill="currentColor" fillOpacity={0.06} stroke="currentColor" strokeWidth={4} strokeOpacity={0.6} />
        <path d="M110 14 L110 80" stroke="currentColor" strokeOpacity={0.35} />
        <ellipse cx={110} cy={176} rx={22} ry={14} fill="currentColor" fillOpacity={0.12} />
        <text x={110} y={180} fontSize={7} textAnchor="middle" fill="currentColor">pons</text>
        <path d="M74 186 Q66 196 70 206 M146 186 Q154 196 150 206" fill="none" stroke="currentColor" strokeOpacity={0.4} strokeWidth={6} strokeLinecap="round" />
        <text x={110} y={10} fontSize={7} textAnchor="middle" fill="currentColor">anterior</text>
      </g>
      {sah !== 'none' && (
        <g fill="none" stroke={BLOOD} strokeOpacity={op} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M110 80 L96 108 L110 124 L124 108 Z" fill={BLOOD} fillOpacity={op} />
          <path d="M98 106 Q70 98 40 112" />
          <path d="M122 106 Q150 98 180 112" />
          <path d="M110 80 L110 46" />
          <path d="M96 128 Q86 150 92 162 M124 128 Q134 150 128 162" />
        </g>
      )}
      <g className="text-muted-foreground">
        <path d="M70 140 Q60 150 64 166" fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={7} strokeLinecap="round" />
        <path d="M150 140 Q160 150 156 166" fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={7} strokeLinecap="round" />
      </g>
      {ivh && <g fill={BLOOD} fillOpacity={0.9}><circle cx={65} cy={164} r={4} /><circle cx={155} cy={164} r={4} /><circle cx={70} cy={204} r={3.5} /><circle cx={150} cy={204} r={3.5} /></g>}
      <text x={110} y={222} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{sah === 'none' ? 'no cisternal blood' : sah === 'thin' ? 'thin cisternal blood' : 'thick cisternal clot'}{ivh ? ' + IVH' : ''}</text>
    </svg>
  );
}
function SahGrades() {
  const [gcs, setGcs] = useState(15);
  const [def, setDef] = useState(false);
  const [hh, setHh] = useState(2);
  const [sah, setSah] = useState<'none' | 'thin' | 'thick'>('thin');
  const [ivh, setIvh] = useState(false);
  const w = B.wfns(gcs, def);
  const mf = B.modifiedFisher(sah, ivh);
  const high = hh >= 4 || w >= 4;
  const pick = (k: string) => { const p = SAH_PRESETS[k]; setGcs(p.gcs); setDef(p.def); setHh(p.hh); setSah(p.sah); setIvh(p.ivh); };
  const roman = ['0', 'I', 'II', 'III', 'IV', 'V'];
  return (
    <Frame id="sah-grades" title="SAH grades from one patient" sub="Clinical grade (Hunt-Hess, WFNS) predicts outcome; CT grade (modified Fisher) predicts vasospasm. Set the exam and draw the blood." src={['bl-grades-table', 'bl-mfisher', 'bl-aha2023', 'bl-aafp', 'bl-eso2026sah']}>
      <Chips label="Patients" onPick={pick} items={Object.entries(SAH_PRESETS).map(([v, p]) => ({ v, l: p.l }))} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="GCS" value={gcs} min={3} max={15} onChange={setGcs} />
          <Toggle label="Motor deficit (hemiparesis) or aphasia" on={def} onChange={setDef} hint="WFNS splits GCS 13-14 by this" />
          <div>
            <div className="mb-1 text-sm font-medium">Hunt-Hess: clinical picture</div>
            <div className="space-y-1" role="radiogroup" aria-label="Hunt-Hess grade">
              {HH.map((h) => (
                <button key={h.g} type="button" role="radio" aria-checked={hh === h.g} onClick={() => setHh(h.g)} className={cn('flex w-full gap-2 rounded-lg border px-2 py-1 text-left text-xs transition sm:text-sm', hh === h.g ? 'border-primary bg-primary/15' : 'hover:bg-muted')}>
                  <span className="font-bold">{roman[h.g]}</span><span>{h.l}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <SahCt sah={sah} ivh={ivh} />
          <Segmented label="Cisternal blood on CT" value={sah} options={[{ v: 'none', l: 'None' }, { v: 'thin', l: 'Thin' }, { v: 'thick', l: 'Thick clot' }]} onChange={setSah} />
          <Toggle label="Intraventricular blood" on={ivh} onChange={setIvh} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2" aria-live="polite">
        <Stat label="Hunt-Hess" value={roman[hh]} tone={hh >= 4 ? RED : undefined} />
        <Stat label="WFNS" value={roman[w]} tone={w >= 4 ? RED : undefined} />
        <Stat label="Modified Fisher" value={mf} tone={mf >= 3 ? AMBER : undefined} />
      </div>
      <div className="mt-3 space-y-2">
        <Verdict tone={high ? 'stop' : 'ok'} title={high ? 'High-grade SAH (HH or WFNS 4-5)' : 'Good-grade SAH'}>
          WFNS {roman[w]}: GCS {gcs}{gcs >= 13 && gcs <= 14 ? (def ? ' with a motor deficit → III' : ' without a motor deficit → II') : ''}. {high ? 'Worse outcome, but about 40% of high-grade patients still do well with treatment; reassess after EVD and resuscitation before prognosticating.' : 'Coiling is preferred over clipping when both suit a good-grade anterior aneurysm (AHA 2023 COR 1; ESO 2026).'}
        </Verdict>
        <Verdict tone={mf >= 3 ? 'warn' : 'info'} title={`Modified Fisher ${mf}: ${MF_OR[mf]}`}>
          In the 1355-patient derivation (tirilazad placebo arms) 33% developed symptomatic vasospasm; thick cisternal clot and IVH each add risk, grade 4 highest (OR 2.2). The original Fisher scale lost significance after adjustment; the modified scale kept it (OR 1.28 per grade).
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── Ottawa SAH Rule walker */
const OTTAWA_ITEMS = [
  { k: 'age', l: 'Age ≥40 years' },
  { k: 'neck', l: 'Neck pain or stiffness' },
  { k: 'loc', l: 'Witnessed loss of consciousness' },
  { k: 'exert', l: 'Onset during exertion' },
  { k: 'tc', l: 'Thunderclap: instantly peaking pain' },
  { k: 'flex', l: 'Limited neck flexion on examination' },
];
function OttawaSah() {
  const [inc, setInc] = useState({ alert: true, age: true, severe: true, peak: true });
  const [exc, setExc] = useState({ deficit: false, prior: false, recurrent: false });
  const [it, setIt] = useState<Record<string, boolean>>({});
  const included = inc.alert && inc.age && inc.severe && inc.peak;
  const excluded = exc.deficit || exc.prior || exc.recurrent;
  const applies = included && !excluded;
  const hits = OTTAWA_ITEMS.filter((o) => it[o.k]);
  return (
    <Frame id="ottawa-sah" title="Ottawa SAH Rule" sub="First check the rule applies; then any one of six findings means investigate. None of the six rules out SAH." src={['bl-perry2013', 'bl-perry2017', 'bl-perry2011', 'bl-aha2023']}>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">1. Who the rule is for (all must be yes)</div>
          <Item label="Alert" tag={inc.alert ? 'yes' : 'no'} on={inc.alert} onChange={(v) => setInc({ ...inc, alert: v })} />
          <Item label="Age over 15 years" tag={inc.age ? 'yes' : 'no'} on={inc.age} onChange={(v) => setInc({ ...inc, age: v })} />
          <Item label="New, severe, nontraumatic headache" tag={inc.severe ? 'yes' : 'no'} on={inc.severe} onChange={(v) => setInc({ ...inc, severe: v })} />
          <Item label="Maximal intensity within 1 h of onset" tag={inc.peak ? 'yes' : 'no'} on={inc.peak} onChange={(v) => setInc({ ...inc, peak: v })} />
          <div className="pt-1 text-sm font-semibold">2. Not for (any yes = do not use)</div>
          <Item label="New neurological deficit" tag={exc.deficit ? 'yes' : 'no'} on={exc.deficit} onChange={(v) => setExc({ ...exc, deficit: v })} danger />
          <Item label="Prior aneurysm, SAH or brain tumor" tag={exc.prior ? 'yes' : 'no'} on={exc.prior} onChange={(v) => setExc({ ...exc, prior: v })} danger />
          <Item label="Similar headaches before (≥3 over ≥6 months)" tag={exc.recurrent ? 'yes' : 'no'} on={exc.recurrent} onChange={(v) => setExc({ ...exc, recurrent: v })} danger />
        </div>
        <div className={cn('min-w-0 space-y-2', !applies && 'pointer-events-none opacity-40')} aria-disabled={!applies}>
          <div className="text-sm font-semibold">3. The six findings</div>
          {OTTAWA_ITEMS.map((o) => <Item key={o.k} label={o.l} tag={it[o.k] ? 'present' : 'absent'} on={!!it[o.k]} onChange={(v) => setIt({ ...it, [o.k]: v })} danger />)}
        </div>
      </div>
      <div className="mt-3">
        {!applies ? (
          <Verdict tone="warn" title="The rule does not apply to this patient">
            {excluded ? 'New deficits, prior aneurysm, SAH or tumor, or a pattern of similar headaches put the patient outside the validation cohort: investigate on clinical grounds.' : 'Only alert patients over 15 with a new severe headache peaking within 1 h were studied.'} Imaging: non-contrast CT; if CT is negative and the patient presents &gt;6 h after onset or has a new deficit, LP (AHA 2023 COR 1).
          </Verdict>
        ) : hits.length ? (
          <Verdict tone="stop" title={`Rule positive (${hits.length} finding${hits.length > 1 ? 's' : ''}): investigate`}>
            Non-contrast CT now. Within 6 h of onset, a modern CT read by a qualified radiologist found all 121 SAHs (sensitivity 100%) and can exclude SAH (AHA 2023 COR 2a). After 6 h with a negative CT: LP (xanthochromia; wait ≥6 h, preferably 12 h from onset) or CTA.
          </Verdict>
        ) : (
          <Verdict tone="ok" title="Rule negative: SAH ruled out without imaging">
            Validation (2017, 1153 patients, 67 SAH): sensitivity 100% (95% CI 94.6-100), specificity 13.6%. Derivation-refinement (2013): 100% and 15.3%. Low specificity means most rule-positive patients do not have SAH.
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ───────────── Vasospasm and DCI time course with TCD */
const smooth = (x: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;
function spasm(d: number) {
  if (d < 3) return 0;
  if (d < 6) return 100 * smooth((d - 3) / 3);
  if (d <= 8) return 100;
  if (d < 14) return 100 * (1 - smooth((d - 8) / 6));
  return 0;
}
function phaseFor(day: number): { title: string; tone: Tone; items: string[] } {
  if (day < 1) return { title: 'Day 0: rebleeding is the threat', tone: 'stop', items: ['Secure the aneurysm as early as feasible, preferably within 24 h (AHA 2023 COR 1; ESO 2026).', 'Short-acting agents to avoid hypertension, hypotension and BP swings; no numeric target in the AHA guideline.', 'Start nimodipine 60 mg orally or by NG every 4 h (within 96 h).', 'Acute hydrocephalus with reduced consciousness: drain (EVD).', 'No routine antifibrinolytic: ULTRA showed no better outcome.'] };
  if (day < 3) return { title: `Day ${Math.floor(day)}: after securing`, tone: 'warn', items: ['Euvolemia with goal-directed fluids; no prophylactic hypervolemia (harmful).', 'Sodium at least daily: natriuresis and hyponatremia are common; mineralocorticoids reasonable.', 'No prophylactic seizure drug routinely; avoid phenytoin; cEEG if exam is unreliable.', 'VTE prophylaxis per ICU bundle.'] };
  if (day <= 14) return { title: `Day ${Math.floor(day)}: DCI window (days 3-14)`, tone: 'stop', items: ['Neuro checks (GCS or NIHSS) frequently: DCI = new focal deficit or GCS drop ≥2 for ≥1 h, not explained otherwise.', 'TCD to detect vasospasm: MCA mean velocity >200 cm/s or Lindegaard >6 = severe.', 'Symptomatic DCI: raise BP and keep euvolemia; consider angiographic therapy.', 'Continue nimodipine; watch for hypotension.', 'Statins and IV magnesium: not recommended.'] };
  return { title: `Day ${Math.floor(day)}: recovery`, tone: 'ok', items: ['Finish nimodipine at day 21.', 'Watch for delayed hydrocephalus (shunt-dependent in some).', 'Screen cognition, mood and fatigue; plan aneurysm follow-up imaging.'] };
}
function VasospasmCourse() {
  const [day, setDay] = useState(7);
  const [mca, setMca] = useState(165);
  const [ica, setIca] = useState(40);
  const ratio = B.lindegaard(mca, ica);
  const grade = B.tcdGrade(mca, ratio);
  const ph = phaseFor(day);
  const days = Array.from({ length: 85 }, (_, i) => i * 0.25);
  const curve = days.map((d) => [d, spasm(d)] as [number, number]);
  const gTone: Record<B.TcdGrade, Tone> = { normal: 'ok', hyperemia: 'info', mild: 'warn', moderate: 'warn', severe: 'stop' };
  return (
    <Frame id="vasospasm-course" title="The SAH calendar: rebleeding, vasospasm, DCI" sub="Schematic curve of angiographic vasospasm (onset about day 3, maximal days 6-8, fading by day 12-14). Slide the day to see what to watch." src={['bl-weir', 'bl-flynn', 'bl-vangijn', 'bl-nymalize', 'bl-aha2023', 'bl-tcd-table', 'bl-bauer']}>
      <Plot w={360} h={210} x={[0, 21]} y={[0, 120]} xTicks={[0, 1, 3, 6, 8, 12, 14, 21]} yTicks={[0, 50, 100]} xLabel="days after the bleed" yLabel="relative risk / narrowing">
        {(sx, sy) => (
          <g>
            <rect x={sx(3)} y={sy(120)} width={sx(14) - sx(3)} height={sy(0) - sy(120)} fill={AMBER} fillOpacity={0.1} />
            <text x={sx(8.5)} y={sy(112)} fontSize={8} textAnchor="middle" fill={AMBER}>DCI window days 3-14</text>
            <rect x={sx(0)} y={sy(118)} width={sx(1) - sx(0)} height={sy(0) - sy(118)} fill={RED} fillOpacity={0.25} />
            <text x={sx(0.5)} y={sy(60)} fontSize={7} textAnchor="middle" fill={RED} transform={`rotate(-90 ${sx(0.5)} ${sy(60)})`}>rebleed ≥15%</text>
            <path d={pathOf(curve, sx, sy)} fill="none" stroke={VIOLET} strokeWidth={2.4} />
            <text x={sx(7)} y={sy(103)} fontSize={8} textAnchor="middle" fill={VIOLET}>angiographic vasospasm</text>
            <rect x={sx(0)} y={sy(8)} width={sx(21) - sx(0)} height={5} rx={2} fill={TEAL} fillOpacity={0.7} />
            <text x={sx(20.8)} y={sy(12)} fontSize={7} textAnchor="end" fill={TEAL}>nimodipine 60 mg q4h × 21 d</text>
            <line x1={sx(day)} x2={sx(day)} y1={sy(0)} y2={sy(120)} stroke="currentColor" strokeWidth={1.5} className="text-foreground" />
            <circle cx={sx(day)} cy={sy(spasm(day))} r={4} fill={VIOLET} />
          </g>
        )}
      </Plot>
      <Slider label="Day after the bleed" value={day} min={0} max={21} step={0.5} onChange={setDay} />
      <div className="mt-2"><Verdict tone={ph.tone} title={ph.title}><Bullets items={ph.items} /></Verdict></div>
      <div className="mt-4 rounded-xl border p-3">
        <div className="mb-2 text-sm font-semibold">Transcranial Doppler: Lindegaard ratio</div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Slider label="MCA mean flow velocity" value={mca} min={40} max={300} step={5} unit=" cm/s" onChange={setMca} />
          <Slider label="Extracranial ICA mean velocity" value={ica} min={20} max={120} step={5} unit=" cm/s" onChange={setIca} />
        </div>
        <svg viewBox="0 0 340 50" className="mt-1 h-auto w-full" role="img" aria-label={`MCA velocity ${mca} cm/s on the TCD scale`}>
          {[[40, 120, GREEN], [120, 130, AMBER], [130, 200, 'hsl(25 90% 52%)'], [200, 300, RED]].map(([lo, hi, c]) => (
            <rect key={`${lo}`} x={10 + ((Number(lo) - 40) / 260) * 320} y={18} width={((Number(hi) - Number(lo)) / 260) * 320} height={10} fill={String(c)} fillOpacity={0.6} />
          ))}
          {[120, 130, 200].map((t) => <text key={t} x={10 + ((t - 40) / 260) * 320} y={42} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>)}
          <circle cx={10 + ((Math.min(300, Math.max(40, mca)) - 40) / 260) * 320} cy={23} r={6} fill="currentColor" className="text-foreground" />
          <text x={10} y={12} fontSize={8} fill="currentColor" className="text-muted-foreground">MCA cm/s: mild 120-130 · moderate 130-200 · severe &gt;200</text>
        </svg>
        <div className="mt-2 grid grid-cols-2 gap-2"><Stat label="Lindegaard ratio (MCA/ICA)" value={fmt(ratio, 1)} tone={ratio > 6 ? RED : ratio >= 3 ? AMBER : GREEN} /><Stat label="Reading" value={grade} /></div>
        <div className="mt-2">
          <Verdict tone={gTone[grade]} title={grade === 'hyperemia' ? 'High velocity with ratio <3: hyperemia, not spasm' : grade === 'normal' ? 'No TCD vasospasm' : `TCD vasospasm: ${grade}`}>
            The ratio separates narrowing (velocity rises in the MCA only, ratio ≥3) from global hyperdynamic flow (both rise, ratio &lt;3), for example with fever, anemia or induced hypertension. A day-to-day rise &gt;50 cm/s also matters. TCD finds vasospasm; DCI is a clinical diagnosis.
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── PHASES */
function PhasesTool() {
  const [x, setX] = useState<B.PhasesInput>({ population: 'na-eu', htn: true, age70: false, sizeMm: 8, earlierSah: false, site: 'other' });
  const p = B.phases(x);
  const risk = B.phasesRisk(p.total);
  const set = (q: Partial<B.PhasesInput>) => setX({ ...x, ...q });
  const scores = Array.from({ length: 11 }, (_, i) => i + 2);
  return (
    <Frame id="phases" title="PHASES: 5-year rupture risk of an unruptured aneurysm" sub="Six items from a pooled analysis of 8382 people in six cohorts (Greving 2014)." src={['bl-phases', 'bl-phases-table']}>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="Population" value={x.population} options={[{ v: 'na-eu', l: 'N America / Europe' }, { v: 'japan', l: 'Japan' }, { v: 'finland', l: 'Finland' }]} onChange={(v) => set({ population: v })} />
          <Slider label="Aneurysm size" value={x.sizeMm} min={2} max={30} step={0.5} unit=" mm" onChange={(v) => set({ sizeMm: v })} hint="<7 = 0, 7.0-9.9 = 3, 10.0-19.9 = 6, ≥20 = 10" />
          <Segmented label="Site" value={x.site} options={[{ v: 'ica', l: 'ICA' }, { v: 'mca', l: 'MCA' }, { v: 'other', l: 'ACA, Pcom, posterior' }]} onChange={(v) => set({ site: v })} />
          <Item label="Hypertension" tag={`+${p.items.htn}`} on={x.htn} onChange={(v) => set({ htn: v })} />
          <Item label="Age ≥70 years" tag={`+${p.items.age}`} on={x.age70} onChange={(v) => set({ age70: v })} />
          <Item label="Earlier SAH from another aneurysm" tag={`+${p.items.earlierSah}`} on={x.earlierSah} onChange={(v) => set({ earlierSah: v })} />
        </div>
        <div className="min-w-0">
          <PointRow label="Population" pts={p.items.population} />
          <PointRow label="Hypertension" pts={p.items.htn} />
          <PointRow label="Age ≥70" pts={p.items.age} />
          <PointRow label="Size" detail={`${x.sizeMm} mm`} pts={p.items.size} />
          <PointRow label="Earlier SAH" pts={p.items.earlierSah} />
          <PointRow label="Site" pts={p.items.site} />
          <Plot w={340} h={170} x={[1.4, 12.6]} y={[0, 20]} xTicks={[2, 4, 6, 8, 10, 12]} yTicks={[0, 5, 10, 15, 20]} xLabel="PHASES score (2 = ≤2, 12 = ≥12)" yLabel="5-year risk %">
            {(sx, sy) => scores.map((s) => {
              const r = B.phasesRisk(s);
              const on = Math.min(12, Math.max(2, p.total)) === s;
              return <rect key={s} x={sx(s) - 9} y={sy(r)} width={18} height={Math.max(0, sy(0) - sy(r))} rx={2} fill={on ? RED : GRAY} fillOpacity={on ? 0.9 : 0.4} />;
            })}
          </Plot>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2" aria-live="polite"><Stat label="PHASES score" value={p.total} /><Stat label="5-year rupture risk" value={`${risk}%`} tone={risk >= 5 ? RED : risk >= 2 ? AMBER : GREEN} /></div>
      <div className="mt-3">
        <Verdict tone="info" title={`Score ${p.total}: ${risk}% over 5 years`}>
          Range: 0.4% (≤2 points) to 17.8% (≥12). Pooled mean 5-year risk was 3.4%. Finnish and Japanese populations carry 3.6 and 2.8 times the risk. PHASES estimates rupture risk only; the decision to treat also weighs the treatment&apos;s own risk, age and patient preference (UIATS adds these factors).
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ Topic 3: cerebral venous thrombosis */
interface Vein { id: string; name: string; d: string; w: number; color: string; picture: string; lesion: string }
const VEINS: Vein[] = [
  { id: 'sss', name: 'Superior sagittal sinus', d: 'M58 98 Q110 24 196 20 Q286 26 316 132', w: 6, color: BLUE, picture: 'The most often involved sinus (62% in ISCVT). Headache with raised intracranial pressure (papilledema), seizures, and leg-predominant or bilateral weakness when parasagittal cortex is affected.', lesion: 'Parasagittal frontal and parietal venous infarcts, often hemorrhagic and sometimes bilateral; empty delta sign on contrast CT.' },
  { id: 'cortical', name: 'Cortical veins', d: 'M120 70 L132 46 M170 72 L176 34 M222 76 L232 34 M262 84 L276 46', w: 2.5, color: TEAL, picture: 'Isolated cortical vein thrombosis (about 17%): focal seizures and focal deficits, headache may be mild.', lesion: 'Small juxtacortical hemorrhage or edema; cord sign (dense cortical vein) on non-contrast CT.' },
  { id: 'iss', name: 'Inferior sagittal sinus', d: 'M118 104 Q170 76 222 106', w: 3, color: VIOLET, picture: 'Rarely alone; drains into the straight sinus with the vein of Galen.', lesion: 'Medial hemispheric and callosal lesions with deep system thrombosis.' },
  { id: 'deep', name: 'Internal cerebral veins and vein of Galen', d: 'M168 118 L222 114 Q232 113 238 118', w: 4, color: RED, picture: 'Deep venous thrombosis: decreased consciousness or coma, diffuse encephalopathy, bilateral or fluctuating deficits. Often few focal signs.', lesion: 'Bilateral thalamic (and basal ganglia) edema or hemorrhage: the key pattern to recognize.' },
  { id: 'straight', name: 'Straight sinus', d: 'M238 118 L314 140', w: 4.5, color: 'hsl(330 65% 52%)', picture: 'Involved in about 18%; usually with deep venous thrombosis.', lesion: 'Deep and bilateral thalamic lesions as above.' },
  { id: 'transverse', name: 'Transverse sinus', d: 'M316 142 Q300 168 256 172', w: 5.5, color: 'hsl(25 90% 52%)', picture: 'Second most common (41-45%). Isolated: headache alone or seizures; with vein of Labbé involvement: temporal lobe hemorrhage, aphasia if dominant side.', lesion: 'Posterior temporal (and cerebellar) venous infarct. Pitfalls: hypoplastic sinus and arachnoid granulations mimic thrombosis.' },
  { id: 'labbe', name: 'Vein of Labbé', d: 'M176 150 Q214 168 256 172', w: 2.5, color: 'hsl(45 90% 45%)', picture: 'Drains the lateral temporal lobe into the transverse sinus.', lesion: 'Temporal lobe hemorrhagic infarct.' },
  { id: 'sigmoid', name: 'Sigmoid sinus and jugular vein', d: 'M256 172 Q236 182 248 198 Q258 212 244 236', w: 5, color: GREEN, picture: 'Often with transverse thrombosis; mastoiditis and otitis media are the classic infectious causes, above all in children. Jugular involvement about 12%.', lesion: 'Temporal or cerebellar venous infarct; look for mastoid opacification.' },
  { id: 'cavernous', name: 'Cavernous sinus', d: 'M108 148 m-14 0 a14 8 0 1 0 28 0 a14 8 0 1 0 -28 0', w: 3, color: GRAY, picture: 'Septic (facial or sinus infection): headache, fever, proptosis, chemosis, ophthalmoplegia (CN III, IV, VI) and V1-V2 numbness.', lesion: 'Orbital and cavernous findings rather than a parenchymal infarct.' },
];
function SinusMap() {
  const [sel, setSel] = useState('sss');
  const v = VEINS.find((x) => x.id === sel) ?? VEINS[0];
  return (
    <Frame id="sinus-map" title="Dural sinuses and cerebral veins" sub="Tap a sinus or vein (lateral view, face to the left; axial overview on the right) to see the clinical picture and where the venous infarct lands." src={['bl-ranjan', 'bl-radiographics', 'bl-aha2024']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-[2fr_1fr]">
        <svg viewBox="0 0 360 250" className="h-auto w-full" role="img" aria-label="Lateral schematic of the dural venous sinuses">
          <g className="text-muted-foreground">
            <path d="M40 120 Q40 20 190 14 Q340 18 338 140 Q336 200 290 214 L262 236 M40 120 Q34 160 56 176 Q62 196 84 200 L96 236" fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
            <text x={40} y={240} fontSize={8} fill="currentColor">face</text>
          </g>
          {VEINS.map((x) => (
            <path key={x.id} d={x.d} fill="none" stroke={x.color} strokeWidth={sel === x.id ? x.w + 3 : x.w} strokeOpacity={sel === x.id ? 1 : 0.55} strokeLinecap="round" style={{ cursor: 'pointer' }} onClick={() => setSel(x.id)}>
              <title>{x.name}</title>
            </path>
          ))}
          <circle cx={316} cy={140} r={7} fill={BLUE} fillOpacity={0.8} onClick={() => setSel('sss')} style={{ cursor: 'pointer' }} />
          <text x={322} y={160} fontSize={7} fill="currentColor" className="text-muted-foreground">torcula</text>
          {sel === 'deep' || sel === 'straight' ? <g><ellipse cx={186} cy={128} rx={12} ry={7} fill={RED} fillOpacity={0.35} /><text x={186} y={145} fontSize={7} textAnchor="middle" fill={RED}>thalamus</text></g> : null}
          {sel === 'labbe' || sel === 'transverse' ? <ellipse cx={196} cy={160} rx={22} ry={10} fill={BLOOD} fillOpacity={0.3} /> : null}
          {sel === 'sss' || sel === 'cortical' ? <ellipse cx={190} cy={42} rx={30} ry={10} fill={BLOOD} fillOpacity={0.3} /> : null}
        </svg>
        <svg viewBox="0 0 160 200" className="mx-auto h-auto w-full max-w-[200px]" role="img" aria-label="Axial overview: superior sagittal sinus, torcula, both transverse and sigmoid sinuses">
          <ellipse cx={80} cy={100} rx={70} ry={92} fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
          <text x={80} y={6} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">front</text>
          <path d="M80 12 L80 178" stroke={BLUE} strokeWidth={sel === 'sss' ? 7 : 4} strokeOpacity={sel === 'sss' ? 1 : 0.55} onClick={() => setSel('sss')} style={{ cursor: 'pointer' }} />
          <path d="M80 178 Q40 182 22 150 Q14 136 26 124 M80 178 Q120 182 138 150 Q146 136 134 124" fill="none" stroke="hsl(25 90% 52%)" strokeWidth={sel === 'transverse' || sel === 'sigmoid' ? 7 : 4} strokeOpacity={sel === 'transverse' || sel === 'sigmoid' ? 1 : 0.55} onClick={() => setSel('transverse')} style={{ cursor: 'pointer' }} />
          <path d="M80 120 L80 172" stroke="hsl(330 65% 52%)" strokeWidth={sel === 'straight' || sel === 'deep' ? 6 : 3} strokeOpacity={0.8} onClick={() => setSel('straight')} style={{ cursor: 'pointer' }} />
          <circle cx={80} cy={178} r={6} fill={BLUE} />
          <text x={80} y={196} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">torcula</text>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Sinus or vein">
        {VEINS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={sel === x.id} onClick={() => setSel(x.id)} className={cn('rounded-lg border px-2 py-1 text-xs transition', sel === x.id ? 'border-primary bg-primary/15 font-semibold' : 'hover:bg-muted')} style={{ borderLeft: `4px solid ${x.color}` }}>{x.name}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        <div className="rounded-xl bg-muted/50 p-3 text-sm"><div className="font-semibold">{v.name}: clinical picture</div><p className="mt-1">{v.picture}</p></div>
        <div className="rounded-xl bg-muted/50 p-3 text-sm"><div className="font-semibold">Where the lesion lands</div><p className="mt-1">{v.lesion}</p></div>
      </div>
    </Frame>
  );
}

/* ───────────── CVT pathway */
const CVT_SRC = ['bl-eso2017', 'bl-s2k2024', 'bl-doaccvt', 'bl-aha2024', 'bl-respect', 'bl-actioncvt', 'bl-toact', 'bl-vellema', 'bl-ash2025', 'bl-accp2012', 'bl-vitt'];
const CVT_NODES: Record<string, TreeNode> = {
  start: { q: 'What brings CVT to mind?', help: 'Headache (70-90%), papilledema, seizures, focal deficit, encephalopathy; women of reproductive age, oral contraceptives, pregnancy or puerperium, thrombophilia, infection, cancer.', options: [
    { label: 'Suspected CVT: image now', next: 'image' },
    { label: 'Thrombocytopenia 4-42 days after an adenoviral-vector COVID vaccine', result: { tone: 'stop', title: 'Think VITT: no heparin', body: <>Check platelets, D-dimer (&gt;4000 FEU) and PF4 ELISA. Give IVIG 1 g/kg daily for 2 days and a non-heparin anticoagulant (argatroban, bivalirudin, fondaparinux, a DOAC); avoid platelet transfusion.</>, src: ['bl-vitt'] } },
  ] },
  image: { q: 'MRI with MR venography, or CT with CT venography?', help: 'MRI + MRV is the reference standard; CT alone misses CVT, so add CTV. Signs: empty delta (contrast CT), cord sign (dense vein on plain CT). ESO 2017 allows D-dimer before imaging except in isolated headache or symptoms >1 week; the 2024 German-speaking S2k guideline advises against using D-dimer to rule out CVT.', options: [
    { label: 'Thrombosis confirmed', next: 'ich' },
    { label: 'No thrombosis on MRV or CTV', result: { tone: 'ok', title: 'CVT excluded on venography', body: <>Beware pitfalls: a hypoplastic transverse sinus, arachnoid granulations and flow artifacts mimic thrombus; a high SSS bifurcation can give a false empty delta sign.</>, src: ['bl-radiographics'] } },
  ] },
  ich: { q: 'Is there a hemorrhagic venous infarct or ICH?', help: 'Both answers lead to the same next step: venous hemorrhage comes from congestion, so anticoagulation treats its cause.', options: [
    { label: 'Yes, hemorrhage present', next: 'anticoag', },
    { label: 'No hemorrhage', next: 'anticoag' },
  ] },
  anticoag: { q: 'Start therapeutic heparin, whether or not there is hemorrhage. Adult or child?', help: 'ESO 2017 (strong): therapeutic heparin even with ICH, because the hemorrhage comes from venous congestion; relieving the obstruction is the treatment. LMWH preferred over UFH (weak).', options: [
    { label: 'Adult', next: 'course' },
    { label: 'Neonate', result: { tone: 'warn', title: 'Neonatal CSVT', body: <>Without significant ICH: UFH or LMWH, then LMWH, for 6 weeks to 3 months total (ACCP 2C). With significant hemorrhage: anticoagulate, or repeat imaging at 5-7 days and anticoagulate if the thrombus extends. ASH/ISTH 2025 suggests anticoagulation over none for pediatric CSVT with or without congestion-related hemorrhage, and not thrombolysis.</>, src: ['bl-accp2012', 'bl-ash2025'] } },
    { label: 'Child', result: { tone: 'warn', title: 'Childhood CSVT', body: <>Anticoagulate with or without venous-congestion hemorrhage (ASH/ISTH 2025 rec 5); anticoagulation alone rather than thrombolysis (rec 6). Rivaroxaban or dabigatran are suggested over standard agents for pediatric VTE (recs 17-20). ACCP 2012: at least 3 months; 3 more if occlusion or symptoms persist. Look for mastoiditis, dehydration, nephrotic syndrome, iron deficiency anemia, L-asparaginase.</>, src: ['bl-ash2025', 'bl-accp2012'] } },
  ] },
  course: { q: 'Over the next hours to days, does the patient deteriorate?', options: [
    { label: 'Stable or improving', next: 'oral' },
    { label: 'Worse despite anticoagulation, no herniation', result: { tone: 'warn', title: 'Re-image; endovascular therapy only in selected cases', body: <>Look for new hemorrhage, thrombus propagation, seizures and hydrocephalus. TO-ACT (severe CVT: coma, mental status change, ICH or deep venous thrombosis) found no benefit of thrombectomy or local thrombolysis (mRS 0-1 at 12 months 67% vs 68%); ESO 2017 makes no recommendation, so EVT is reserved for deterioration in experienced centers (AHA 2024 algorithm).</>, src: ['bl-toact', 'bl-eso2017', 'bl-aha2024'] } },
    { label: 'Large lesion with impending herniation', result: { tone: 'stop', title: 'Decompressive craniectomy', body: <>ESO 2017 (strong): decompressive surgery to prevent death in acute CVT with parenchymal lesions and impending herniation. In case series: death 18.5%, complete recovery 30.7%. No acetazolamide, no steroids (except Behçet or other inflammatory disease).</>, src: ['bl-eso2017'] } },
  ] },
  oral: { q: 'After the acute phase, switch to an oral anticoagulant. Why did it happen?', help: 'Warfarin (INR 2-3) or a DOAC: RE-SPECT CVT (dabigatran 150 mg twice daily after 5-15 days of heparin) and ACTION-CVT (845 patients) showed similar recurrence with less major bleeding on DOACs. ESO 2017 advised against DOACs, before these data; the prospective DOAC-CVT cohort (2025) found 3% vs 3% recurrence or major bleeding, and the 2024 S2k guideline prefers DOACs after the patient stabilizes on heparin.', options: [
    { label: 'Provoked, transient factor (pregnancy, OCP, infection)', result: { tone: 'ok', title: '3-12 months of anticoagulation', body: <>Stop combined hormonal contraception for good; give prophylactic LMWH in future pregnancies and the puerperium (ESO 2017). Routine thrombophilia screening is not suggested.</>, src: ['bl-eso2017', 'bl-vellema'] } },
    { label: 'Unprovoked', result: { tone: 'warn', title: '3-12 months, reassess', body: <>Guidelines give 3-12 months; extend based on recanalization, bleeding risk and patient preference.</>, src: ['bl-eso2017', 'bl-vellema'] } },
    { label: 'Recurrent VTE or severe thrombophilia (e.g. antiphospholipid syndrome)', result: { tone: 'stop', title: 'Consider longer or indefinite anticoagulation', body: <>Persisting risk factors more than double the recurrence risk (overall 1-3% per year); extend beyond 12 months case by case. In triple-positive antiphospholipid syndrome use a vitamin K antagonist, not a DOAC (German-speaking S2k guideline 2024).</>, src: ['bl-vellema', 'bl-s2k2024'] } },
  ] },
};
function CvtPathway() {
  return <Tree id="cvt-pathway" title="CVT: from suspicion to anticoagulant duration" sub="Walk one patient through diagnosis, anticoagulation (even with hemorrhage), deterioration and duration." src={CVT_SRC} start="start" nodes={CVT_NODES} />;
}

/* ═════════════════════════ registry */
export const TOOLS_BLEED: Record<string, () => ReactElement> = {
  'abc2': () => <Abc2Tool />,
  'ich-score': () => <IchScoreTool />,
  'reversal': () => <ReversalTool />,
  'ich-bp': () => <IchBp />,
  'sah-grades': () => <SahGrades />,
  'ottawa-sah': () => <OttawaSah />,
  'vasospasm-course': () => <VasospasmCourse />,
  'phases': () => <PhasesTool />,
  'sinus-map': () => <SinusMap />,
  'cvt-pathway': () => <CvtPathway />,
};
