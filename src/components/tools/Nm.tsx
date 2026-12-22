/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play, Plus, Minus } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as N from '@/lib/clinical/nm';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(170 65% 40%)';
const GRAY = 'hsl(220 10% 55%)';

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

/** A row that shows one score item and the points it earns. */
function PtsRow({ label, detail, pts }: { label: string; detail: string; pts: number }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
      <span className="min-w-0"><span className="font-medium">{label}</span> <span className="text-muted-foreground">{detail}</span></span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', pts > 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>+{pts}</span>
    </div>
  );
}

/** Horizontal score line with bands and the current score. */
function ScoreLine({ max, value, bands, color, label }: { max: number; value: number; bands: { from: number; to: number; text: string; hue: number }[]; color: string; label: string }) {
  const w = 340, pad = 14;
  const sx = (v: number) => pad + (Math.min(max, Math.max(0, v)) / max) * (w - 2 * pad);
  const ticks = Array.from({ length: max + 1 }, (_, i) => i);
  return (
    <svg viewBox={`0 0 ${w} 60`} className="h-auto w-full" role="img" aria-label={`${label}: ${value} of ${max}`}>
      {bands.map((b) => (
        <g key={b.text}>
          <rect x={sx(b.from - 0.5 < 0 ? 0 : b.from - 0.5)} y={20} width={Math.max(2, sx(Math.min(max, b.to + 0.5)) - sx(Math.max(0, b.from - 0.5)))} height={16} rx={4} fill={`hsl(${b.hue} 70% 50% / .18)`} />
          <text x={(sx(Math.max(0, b.from - 0.5)) + sx(Math.min(max, b.to + 0.5))) / 2} y={14} fontSize={9} textAnchor="middle" fill={`hsl(${b.hue} 60% 45%)`}>{b.text}</text>
        </g>
      ))}
      {ticks.map((t) => (
        <text key={t} x={sx(t)} y={50} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>
      ))}
      <circle cx={sx(value)} cy={28} r={8} fill={color} />
      <text x={sx(value)} y={31} fontSize={9} fontWeight={700} textAnchor="middle" fill="white">{value}</text>
    </svg>
  );
}

const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animation clock (s): stops on unmount, pauses while the tab is hidden, starts paused under reduced motion. */
function useClock(period: number) {
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const [t, setT] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (now: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) {
        const d = Math.min(0.1, (now - last.current) / 1000);
        setT((x) => (x + d) % period);
      }
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing, period]);
  return { t: Number.isFinite(t) ? t : 0, playing, setPlaying };
}

/* ═════════════════════════ GBS tools */

/* ───────────── 1. EGRIS */
const EGRIS_PRESETS: Record<string, { days: number; fb: boolean; mrc: number }> = {
  fast: { days: 2, fb: true, mrc: 28 },
  mid: { days: 5, fb: false, mrc: 44 },
  slow: { days: 10, fb: false, mrc: 54 },
};
function EgrisTool() {
  const [days, setDays] = useState(2);
  const [fb, setFb] = useState(true);
  const [mrc, setMrc] = useState(28);
  const r = N.egris(days, fb, mrc);
  const color = r.band.label === 'high' ? RED : r.band.label === 'intermediate' ? AMBER : GREEN;
  const curve = Array.from({ length: 71 }, (_, i) => [i / 10, N.egrisProb(i / 10)] as [number, number]);
  return (
    <Frame id="egris" title="EGRIS: risk of ventilation within 1 week" sub="Erasmus GBS Respiratory Insufficiency Score at hospital admission. Three items, 0-7 points." src={['nm-walgaard2010', 'nm-doets2022', 'nm-leonhard2019']}>
      <Chips label="Patients" onPick={(k) => { const p = EGRIS_PRESETS[k]; setDays(p.days); setFb(p.fb); setMrc(p.mrc); }} items={[{ v: 'fast', l: 'Day 2, bifacial, MRC 28' }, { v: 'mid', l: 'Day 5, MRC 44' }, { v: 'slow', l: 'Day 10, MRC 54' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Days from onset of weakness to admission" value={days} min={0} max={14} unit=" d" onChange={setDays} />
          <Toggle label="Facial and/or bulbar weakness" on={fb} onChange={setFb} hint="At admission" />
          <Slider label="MRC sum score" value={mrc} min={0} max={60} onChange={setMrc} hint="6 muscle groups each side, 0-5 each; 60 = normal" />
        </div>
        <div className="space-y-1.5">
          <PtsRow label="Onset to admission" detail={days > 7 ? '>7 days' : days >= 4 ? '4-7 days' : '≤3 days'} pts={r.daysPts} />
          <PtsRow label="Facial/bulbar weakness" detail={fb ? 'present' : 'absent'} pts={r.fbPts} />
          <PtsRow label="MRC sum score" detail={mrc >= 51 ? '51-60' : mrc >= 41 ? '41-50' : mrc >= 31 ? '31-40' : mrc >= 21 ? '21-30' : '≤20'} pts={r.mrcPts} />
        </div>
      </div>
      <div className="mt-3">
        <ScoreLine label="EGRIS" max={7} value={r.total} color={color} bands={[{ from: 0, to: 2, text: 'low 4%', hue: 150 }, { from: 3, to: 4, text: 'intermediate 24%', hue: 38 }, { from: 5, to: 7, text: 'high 65%', hue: 0 }]} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1.2fr]">
        <div className="grid grid-cols-2 gap-2 self-start">
          <Stat label="EGRIS" value={`${r.total} / 7`} tone={color} />
          <Stat label="Band risk" value={`${r.band.risk}%`} tone={color} />
          <Stat label="Curve at this score" value={`≈${r.prob.toFixed(0)}%`} />
          <Stat label="Category" value={r.band.label} tone={color} />
        </div>
        <Plot w={340} h={200} x={[0, 7]} y={[0, 100]} xTicks={[0, 1, 2, 3, 4, 5, 6, 7]} yTicks={[0, 25, 50, 75, 100]} xLabel="EGRIS" yLabel="Ventilated by day 7 (%)" title="EGRIS probability curve">
          {(sx, sy) => (
            <g>
              <path d={pathOf(curve, sx, sy)} fill="none" stroke={RED} strokeWidth={2} />
              <line x1={sx(r.total)} x2={sx(r.total)} y1={sy(0)} y2={sy(r.prob)} stroke={color} strokeDasharray="3 3" />
              <circle cx={sx(r.total)} cy={sy(r.prob)} r={5} fill={color} />
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-2" aria-live="polite">
        <Verdict tone={r.band.label === 'high' ? 'stop' : r.band.label === 'intermediate' ? 'warn' : 'ok'} title={r.band.label === 'high' ? 'High risk: admit to ICU or a monitored bed' : r.band.label === 'intermediate' ? 'Intermediate risk: monitored bed, FVC/MIP/MEP every few hours' : 'Low risk: ward with regular breathing checks'}>
          {r.band.label === 'high' ? 'Two-thirds of patients in this band needed ventilation in week 1 of the Dutch cohort. ' : ''}
          Recheck at every change: EGRIS is an admission score. Bedside red flags override it: FVC ≤20 mL/kg, a fall in FVC of more than 30%, single breath count below 20, weak neck flexion, bulbar failure or autonomic instability.
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The band risks (4%, 24%, 65%) and the end points (1% at 0, 91% at 7) are published; the curve between them is a logistic fit through those end points. In the international IGOS cohort EGRIS over-predicted (observed 10% vs predicted 21%), so a recalibrated EGRIS-Eu/NA exists. The 2023 EAN/PNS guideline advises the modified EGRIS (mEGRIS: days to admission, bulbar palsy, neck-flexion and hip-flexion strength). Developed in patients older than 6 years.</p>
    </Frame>
  );
}

/* ───────────── 2. mEGOS */
function MegosTool() {
  const [when, setWhen] = useState<N.MegosWhen>('day7');
  const [age, setAge] = useState(64);
  const [dia, setDia] = useState(true);
  const [mrc, setMrc] = useState(34);
  const r = N.megos(age, dia, mrc, when);
  const H: { h: N.Horizon; l: string; c: string }[] = [{ h: 'w4', l: '4 weeks', c: RED }, { h: 'm3', l: '3 months', c: AMBER }, { h: 'm6', l: '6 months', c: BLUE }];
  const bands = when === 'admission' ? '51-60: 0 · 41-50: 2 · 31-40: 4 · ≤30: 6' : '51-60: 0 · 41-50: 3 · 31-40: 6 · ≤30: 9';
  return (
    <Frame id="megos" title="mEGOS: will this patient walk again?" sub="Modified Erasmus GBS Outcome Score predicts inability to walk unaided at 4 weeks, 3 months and 6 months." src={['nm-walgaard2011', 'nm-xue2023', 'nm-doets2022megos', 'nm-ean2023']}>
      <Segmented label="Scored at" value={when} onChange={setWhen} options={[{ v: 'admission', l: 'Admission (0-9)' }, { v: 'day7', l: 'Day 7 (0-12)' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Age at onset" value={age} min={6} max={90} unit=" y" onChange={setAge} />
          <Toggle label="Diarrhoea before onset" on={dia} onChange={setDia} hint="Within 4 weeks; usually Campylobacter jejuni" />
          <Slider label={`MRC sum score at ${when === 'admission' ? 'admission' : 'day 7'}`} value={mrc} min={0} max={60} onChange={setMrc} hint={bands} />
        </div>
        <div className="space-y-1.5">
          <PtsRow label="Age" detail={age <= 40 ? '≤40' : age <= 60 ? '41-60' : '>60'} pts={r.agePts} />
          <PtsRow label="Preceding diarrhoea" detail={dia ? 'yes' : 'no'} pts={r.diaPts} />
          <PtsRow label="MRC sum score" detail={`${mrc}`} pts={r.mrcPts} />
          <Stat label="mEGOS" value={`${r.total} / ${r.max}`} tone={r.total >= (when === 'admission' ? 5 : 6) ? RED : GREEN} />
        </div>
      </div>
      <div className="mt-3">
        <Plot w={360} h={220} x={[0, r.max]} y={[0, 100]} xTicks={Array.from({ length: r.max + 1 }, (_, i) => i)} yTicks={[0, 25, 50, 75, 100]} xLabel="mEGOS" yLabel="Unable to walk unaided (%)" title="Illustrative mEGOS outcome curves">
          {(sx, sy) => (
            <g>
              {H.map((x) => (
                <path key={x.h} d={pathOf(Array.from({ length: r.max * 4 + 1 }, (_, i) => [i / 4, N.megosProb(i / 4, when, x.h)] as [number, number]), sx, sy)} fill="none" stroke={x.c} strokeWidth={2} />
              ))}
              <line x1={sx(r.total)} x2={sx(r.total)} y1={sy(0)} y2={sy(100)} stroke="currentColor" strokeDasharray="3 3" className="text-muted-foreground" />
              {H.map((x) => <circle key={x.h} cx={sx(r.total)} cy={sy(N.megosProb(r.total, when, x.h))} r={4} fill={x.c} />)}
              {H.map((x, i) => <text key={`l${x.h}`} x={sx(0) + 6} y={20 + i * 12} fontSize={10} fill={x.c}>{x.l}</text>)}
            </g>
          )}
        </Plot>
      </div>
      <div className="grid grid-cols-3 gap-2" aria-live="polite">
        {H.map((x) => <Stat key={x.h} label={`${x.l} (≈)`} value={`${N.megosProb(r.total, when, x.h).toFixed(0)}%`} tone={x.c} />)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Point values are those published. The curves are an illustrative logistic shape anchored on the IGOS validation (admission score 4 predicted 54% unable to walk at 4 weeks) and the derivation cohort averages (55% at 4 weeks, 30% at 3 months, 19% at 6 months); read exact values from Walgaard 2011, Figure 1. The day-7 score discriminates better (AUC 0.84-0.87 vs 0.73-0.77). A day-7 mEGOS ≥6 defined poor prognosis in SID-GBS, where a second IVIg course added no benefit and more serious adverse events.</p>
    </Frame>
  );
}

/* ───────────── 3. Respiratory trend (20/30/40) */
const RESP_PRESETS: Record<string, N.RespDay[]> = {
  decline: [{ day: 0, fvc: 45, mip: 60, mep: 80 }, { day: 1, fvc: 36, mip: 45, mep: 62 }, { day: 2, fvc: 28, mip: 34, mep: 48 }, { day: 3, fvc: 19, mip: 26, mep: 36 }],
  crash: [{ day: 0, fvc: 50, mip: 70, mep: 90 }, { day: 1, fvc: 44, mip: 62, mep: 80 }, { day: 2, fvc: 21, mip: 32, mep: 42 }],
  stable: [{ day: 0, fvc: 48, mip: 70, mep: 95 }, { day: 1, fvc: 46, mip: 66, mep: 92 }, { day: 2, fvc: 47, mip: 68, mep: 90 }, { day: 3, fvc: 49, mip: 72, mep: 96 }],
};
function NumCell({ value, onChange, label, min, max }: { value: number; onChange: (v: number) => void; label: string; min: number; max: number }) {
  return (
    <input type="number" inputMode="numeric" aria-label={label} value={Number.isFinite(value) ? value : ''} min={min} max={max}
      onChange={(e) => { const v = Number(e.target.value); onChange(Number.isFinite(v) ? N.clamp(v, min, max) : min); }}
      className="w-16 rounded-md border bg-background px-1.5 py-1 text-right text-sm tabular-nums" />
  );
}
function RespTrendTool() {
  const [rows, setRows] = useState<N.RespDay[]>(RESP_PRESETS.decline);
  const r = N.respTrend(rows);
  const maxDay = Math.max(3, ...rows.map((x) => x.day));
  const set = (i: number, k: keyof N.RespDay, v: number) => setRows(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const add = () => { if (rows.length >= 8) return; const l = rows[rows.length - 1]; setRows([...rows, { day: (l?.day ?? -1) + 1, fvc: l?.fvc ?? 40, mip: l?.mip ?? 50, mep: l?.mep ?? 70 }]); };
  const remove = () => { if (rows.length > 1) setRows(rows.slice(0, -1)); };
  const tone: Tone = r.intubate ? 'stop' : r.flags.length ? 'warn' : 'ok';
  return (
    <Frame id="resp-trend" title="Breathing in GBS: the 20/30/40 trend" sub="Enter daily (or more frequent) bedside values. Lines show the 20/30/40 thresholds; the slope matters as much as the value." src={['nm-lawn2001', 'nm-ean2023', 'nm-leonhard2019']}>
      <Chips label="Courses" onPick={(k) => setRows(RESP_PRESETS[k])} items={[{ v: 'decline', l: 'Steady decline' }, { v: 'crash', l: 'Fall >50% in 24 h' }, { v: 'stable', l: 'Stable' }]} />
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm">
          <thead><tr className="text-xs text-muted-foreground"><th className="text-left">Day</th><th>FVC (mL/kg)</th><th>MIP (cm H2O)</th><th>MEP (cm H2O)</th></tr></thead>
          <tbody>
            {rows.map((x, i) => (
              <tr key={`row${i}`}>
                <td className="py-0.5"><NumCell label={`Day of row ${i + 1}`} value={x.day} min={0} max={30} onChange={(v) => set(i, 'day', v)} /></td>
                <td className="text-center"><NumCell label={`FVC day ${x.day}`} value={x.fvc} min={0} max={90} onChange={(v) => set(i, 'fvc', v)} /></td>
                <td className="text-center"><NumCell label={`MIP day ${x.day}`} value={x.mip} min={0} max={150} onChange={(v) => set(i, 'mip', v)} /></td>
                <td className="text-center"><NumCell label={`MEP day ${x.day}`} value={x.mep} min={0} max={200} onChange={(v) => set(i, 'mep', v)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex gap-2">
          <Button variant="outline" onClick={add} aria-label="Add a measurement"><Plus className="h-4 w-4" /> Add</Button>
          <Button variant="outline" onClick={remove} aria-label="Remove the last measurement"><Minus className="h-4 w-4" /> Remove</Button>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Plot w={340} h={200} x={[0, maxDay]} y={[0, 70]} xTicks={Array.from({ length: maxDay + 1 }, (_, i) => i)} yTicks={[0, 10, 20, 30, 40, 50, 60, 70]} xLabel="Day" yLabel="FVC (mL/kg)" title="FVC trend with the 20 mL/kg line">
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(20)} width={sx(maxDay) - sx(0)} height={sy(0) - sy(20)} fill={RED} opacity={0.08} />
              <line x1={sx(0)} x2={sx(maxDay)} y1={sy(20)} y2={sy(20)} stroke={RED} strokeDasharray="4 3" />
              <text x={sx(maxDay) - 2} y={sy(20) - 3} fontSize={9} textAnchor="end" fill={RED}>20 mL/kg</text>
              <line x1={sx(0)} x2={sx(maxDay)} y1={sy(10)} y2={sy(10)} stroke={RED} strokeDasharray="1 3" />
              <path d={pathOf([...rows].sort((a, b) => a.day - b.day).map((x) => [x.day, Math.min(70, x.fvc)]), sx, sy)} fill="none" stroke={BLUE} strokeWidth={2} />
              {rows.map((x, i) => <circle key={`f${i}`} cx={sx(x.day)} cy={sy(Math.min(70, x.fvc))} r={3.5} fill={x.fvc <= 20 ? RED : BLUE} />)}
            </g>
          )}
        </Plot>
        <Plot w={340} h={200} x={[0, maxDay]} y={[0, 120]} xTicks={Array.from({ length: maxDay + 1 }, (_, i) => i)} yTicks={[0, 30, 40, 60, 90, 120]} xLabel="Day" yLabel="Pressure (cm H2O)" title="MIP and MEP with the 30 and 40 lines">
          {(sx, sy) => (
            <g>
              <line x1={sx(0)} x2={sx(maxDay)} y1={sy(30)} y2={sy(30)} stroke={VIOLET} strokeDasharray="4 3" />
              <line x1={sx(0)} x2={sx(maxDay)} y1={sy(40)} y2={sy(40)} stroke={TEAL} strokeDasharray="4 3" />
              <text x={sx(maxDay) - 2} y={sy(30) + 10} fontSize={9} textAnchor="end" fill={VIOLET}>MIP 30</text>
              <text x={sx(maxDay) - 2} y={sy(40) - 3} fontSize={9} textAnchor="end" fill={TEAL}>MEP 40</text>
              <path d={pathOf([...rows].sort((a, b) => a.day - b.day).map((x) => [x.day, Math.min(120, x.mip)]), sx, sy)} fill="none" stroke={VIOLET} strokeWidth={2} />
              <path d={pathOf([...rows].sort((a, b) => a.day - b.day).map((x) => [x.day, Math.min(120, x.mep)]), sx, sy)} fill="none" stroke={TEAL} strokeWidth={2} />
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="FVC fall from first value" value={`${Math.max(0, r.fvcDropPct).toFixed(0)}%`} tone={r.fvcDropPct > 30 ? RED : undefined} />
        <Stat label="Worst fall per 24 h" value={`${r.worstDayDropPct.toFixed(0)}%`} tone={r.worstDayDropPct > 30 ? RED : undefined} />
        <Stat label="Thresholds crossed now" value={`${r.crossings} / 3`} tone={r.crossings ? RED : GREEN} />
      </div>
      <div className="mt-2" aria-live="polite">
        <Verdict tone={tone} title={r.intubate ? 'Intubate electively now, in a controlled setting' : r.flags.length ? 'Warning signs: move to ICU and measure every 2-4 hours' : 'No threshold crossed: keep measuring'}>
          {r.flags.length ? (
            <ul className="list-disc pl-4">{r.flags.slice(-6).map((f, i) => <li key={`fl${i}`}>Day {f.day}: {f.text}</li>)}</ul>
          ) : 'FVC, MIP and MEP are above 20/30/40 with no fall over 30%.'}
          <span className="mt-1 block">Why: neuromuscular failure creeps in without hypoxaemia; CO2 rises late. EAN/PNS 2023: consider elective ventilation at FVC ≤20 mL/kg (almost inevitable at ≤10), a fall over 30% in 24 h means ICU transfer, a 50% fall in under 24 h means ventilation is likely. Bulbar weakness with aspiration risk is an indication by itself.</span>
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">MIP is negative pressure; &quot;MIP 30&quot; means a magnitude weaker than −30 cm H2O. Lawn 2001 (Mayo): VC &lt;20 mL/kg, MIP &lt;30 cm H2O, MEP &lt;40 cm H2O. The 2023 EAN/PNS text gives MEP &lt;30 or MIP &lt;40 cm H2O; both sets flag the same patients in practice.</p>
    </Frame>
  );
}

/* ───────────── 4. Brighton criteria */
function BrightonTool() {
  const [x, setX] = useState<N.BrightonIn>({ bilateralFlaccid: true, reflexesLow: true, nadir12hTo28d: true, altFound: false, ncs: 'typical', csf: 'wbcLowProteinNormal' });
  const r = N.brighton(x);
  const set = <K extends keyof N.BrightonIn>(k: K, v: N.BrightonIn[K]) => setX({ ...x, [k]: v });
  const levels = [1, 2, 3, 4, 5] as const;
  const desc: Record<number, string> = { 1: 'Highest certainty', 2: 'Probable', 3: 'Clinical only', 4: 'Insufficient data', 5: 'Not a case' };
  return (
    <Frame id="brighton" title="Brighton criteria for GBS" sub="Levels of diagnostic certainty (Brighton Collaboration 2011). Built for vaccine safety research, now used in trials and teaching." src={['nm-sejvar2011', 'nm-brighton2023', 'nm-fokke2014']}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Toggle label="Bilateral flaccid limb weakness" on={x.bilateralFlaccid} onChange={(v) => set('bilateralFlaccid', v)} />
        <Toggle label="Reflexes reduced or absent in weak limbs" on={x.reflexesLow} onChange={(v) => set('reflexesLow', v)} hint="2% keep normal arm reflexes (Fokke 2014)" />
        <Toggle label="Monophasic; onset to nadir 12 h to 28 days, then plateau" on={x.nadir12hTo28d} onChange={(v) => set('nadir12hTo28d', v)} />
        <Toggle label="Alternative diagnosis found" on={x.altFound} onChange={(v) => set('altFound', v)} hint="Testing is not required, but a found cause excludes the case" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Nerve conduction" value={x.ncs} onChange={(v) => set('ncs', v)} options={[{ v: 'typical', l: 'Typical (AIDP/AMAN/AMSAN)' }, { v: 'atypical', l: 'Done, not typical' }, { v: 'notDone', l: 'Not done' }]} />
        <Segmented label="CSF" value={x.csf} onChange={(v) => set('csf', v)} options={[{ v: 'wbcLowProteinHigh', l: 'WBC <50 + high protein' }, { v: 'wbcLowProteinNormal', l: 'WBC <50, normal protein' }, { v: 'wbc50plus', l: 'WBC ≥50' }, { v: 'notDone', l: 'Not done' }]} />
      </div>
      <div className="mt-3 flex gap-1.5" role="img" aria-label={`Brighton level ${r.level}`}>
        {levels.map((l) => (
          <div key={l} className={cn('flex-1 rounded-xl border p-2 text-center text-xs transition', l === r.level ? 'border-primary bg-primary/15 font-semibold' : 'opacity-60')}>
            <div className="text-lg font-bold">{l}</div>{desc[l]}
          </div>
        ))}
      </div>
      <div className="mt-2" aria-live="polite">
        <Verdict tone={r.level <= 2 ? 'ok' : r.level === 3 ? 'info' : 'warn'} title={`Brighton level ${r.level}`}>
          {r.why} {x.csf === 'wbcLowProteinNormal' && ' A normal protein does not exclude GBS: it is normal in 30-50% in week 1 and 10-30% in week 2.'}
          {x.csf === 'wbc50plus' && ' More than 50 cells/µL argues for another cause (infection, lymphoma, HIV, Lyme, sarcoid).'}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Fokke 2014 (494 adults): level 1 in 61%, level 2 in 33%, level 4 in 6%; nadir within 2 weeks in 80% and within 4 weeks in 97%. Brighton levels describe certainty for research; treatment decisions rest on the clinical picture and do not wait for CSF or NCS.</p>
    </Frame>
  );
}

/* ═════════════════════════ NMJ tools */

/* ───────────── 5. Repetitive nerve stimulation */
type RnsMode = N.RnsPhase | 'high';
const RNS_INFO: Record<N.RnsPattern, string> = {
  normal: 'Normal: the first four responses stay within 10% of each other because the safety factor covers the normal run-down of acetylcholine release.',
  mg: 'MG (postsynaptic): normal first CMAP, decrement maximal at the 4th-5th response with a slight recovery after it (U shape). Brief exercise repairs it (post-activation facilitation); 2-4 minutes later it worsens (post-activation exhaustion).',
  lems: 'LEMS (presynaptic, VGCC antibodies): low first CMAP at rest, decrement at 3 Hz, and a large increment after 10 s of maximal exercise or with 20-50 Hz stimulation.',
  botulism: 'Botulism (presynaptic, toxin cleaves SNARE proteins): low CMAP, small decrement, modest increment at high rate; in infants a sustained increment at 20-50 Hz is typical.',
};
function RnsTool() {
  const [pattern, setPattern] = useState<N.RnsPattern>('mg');
  const [sev, setSev] = useState(55);
  const [mode, setMode] = useState<RnsMode>('rest');
  const s = sev / 100;
  const rest = N.rnsTrain(pattern, s, 'rest');
  const amps = mode === 'high' ? N.rnsHighRate(pattern, s) : N.rnsTrain(pattern, s, mode);
  const dec = mode === 'high' ? 0 : N.decrementPct(amps);
  const inc = mode === 'post' || mode === 'high' ? N.incrementPct(rest[0], mode === 'high' ? amps[amps.length - 1] : amps[0]) : 0;
  const maxA = Math.max(10, ...amps.map((a) => a * 1.1));
  const winMs = 14;
  const W = 10 * (winMs + 2);
  const decTone = dec >= 10 ? RED : GREEN;
  let verdict: { tone: Tone; title: string; body: string };
  if (mode === 'high' || mode === 'post') {
    verdict = inc >= 100
      ? { tone: 'stop', title: `Increment ${inc.toFixed(0)}%: presynaptic pattern`, body: 'An increment of 100% or more after 10 s of exercise (or with 20-50 Hz trains) is the classic LEMS sign; 60% is a more sensitive cut-off (Hatanaka & Oh 2008). Check P/Q-type VGCC antibodies and screen for small cell lung cancer.' }
      : inc >= 60
        ? { tone: 'warn', title: `Increment ${inc.toFixed(0)}%: suggestive`, body: 'Between 60% and 100%: suggestive of a presynaptic disorder (LEMS, botulism); use the 10-s exercise protocol, which gives the highest increment.' }
        : { tone: 'info', title: `Increment ${Math.max(0, inc).toFixed(0)}%`, body: mode === 'post' && pattern === 'mg' ? 'In MG brief exercise does not raise the first CMAP much; it repairs the decrement for about a minute.' : 'No meaningful facilitation.' };
  } else {
    verdict = dec >= 10
      ? { tone: 'stop', title: `Decrement ${dec.toFixed(0)}% (≥10%): NMJ transmission defect`, body: mode === 'exhaust' ? 'Post-activation exhaustion: 2-4 min after exercise the decrement deepens; this can unmask a borderline study.' : 'A reproducible decrement of 10% or more between the 1st and 4th-5th response at 2-5 Hz confirms a defect of NMJ transmission; it does not say pre- or postsynaptic. Look at the first CMAP size and test after exercise.' }
      : { tone: 'ok', title: `Decrement ${dec.toFixed(0)}% (<10%)`, body: 'Within normal variation. RNS is less sensitive than single-fibre EMG, especially in ocular MG: a normal RNS does not exclude MG.' };
  }
  return (
    <Frame id="rns" title="Repetitive nerve stimulation: decrement and increment" sub="Ten supramaximal stimuli at 3 Hz (or a brief 20-50 Hz train), recording CMAPs from a hand or facial muscle. Each response is drawn on its own window." src={['nm-statpearls-mg', 'nm-hatanaka2008', 'nm-lems2026']}>
      <Segmented label="Disease" value={pattern} onChange={setPattern} options={[{ v: 'normal', l: 'Normal' }, { v: 'mg', l: 'MG' }, { v: 'lems', l: 'LEMS' }, { v: 'botulism', l: 'Botulism' }]} />
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Segmented label="Protocol" value={mode} onChange={setMode} options={[{ v: 'rest', l: '3 Hz at rest' }, { v: 'post', l: 'Right after 10 s exercise' }, { v: 'exhaust', l: '3 min after exercise' }, { v: 'high', l: '20-50 Hz train' }]} />
        <Slider label="Severity" value={sev} min={0} max={100} unit="%" onChange={setSev} />
      </div>
      <div className="mt-3 overflow-x-auto">
        <svg viewBox={`0 0 ${W + 40} 150`} className="h-auto w-full min-w-[480px]" role="img" aria-label={`CMAP train: first ${amps[0].toFixed(1)} mV, fourth ${amps[3].toFixed(1)} mV`}>
          {amps.map((a, i) => {
            const x0 = 30 + i * (winMs + 2);
            const pts: string[] = [];
            for (let k = 0; k <= 56; k++) {
              const t = (k / 56) * winMs;
              const v = N.cmapWave(a, 2, 6, t);
              pts.push(`${k ? 'L' : 'M'}${(x0 + t).toFixed(2)},${(100 - (v / maxA) * 80).toFixed(2)}`);
            }
            return (
              <g key={`c${i}`}>
                <line x1={x0} x2={x0 + winMs} y1={100} y2={100} stroke="currentColor" strokeOpacity={0.15} className="text-muted-foreground" />
                <path d={pts.join(' ')} fill="none" stroke={i === 0 || i === 3 ? (i === 3 && dec >= 10 ? RED : BLUE) : GRAY} strokeWidth={0.9} />
                <text x={x0 + winMs / 2} y={116} fontSize={6} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{i + 1}</text>
              </g>
            );
          })}
          <path d={amps.map((a, i) => `${i ? 'L' : 'M'}${(30 + i * (winMs + 2) + 2 + 0.3 * 6).toFixed(1)},${(100 - (a / maxA) * 80).toFixed(1)}`).join(' ')} fill="none" stroke={AMBER} strokeDasharray="2 2" strokeWidth={0.8} />
          <g className="text-muted-foreground" fill="currentColor" stroke="currentColor">
            <line x1={12} x2={12} y1={100} y2={100 - (2 / maxA) * 80} strokeWidth={1} />
            <text x={4} y={98 - (1 / maxA) * 80} fontSize={6} stroke="none">2 mV</text>
            <line x1={30} x2={35} y1={130} y2={130} strokeWidth={1} />
            <text x={37} y={132} fontSize={6} stroke="none">5 ms</text>
            <text x={W + 36} y={132} fontSize={6} textAnchor="end" stroke="none">{mode === 'high' ? 'responses sampled across a 2-s, 50 Hz train' : 'stimuli 333 ms apart (3 Hz); gaps compressed'}</text>
          </g>
        </svg>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="1st CMAP" value={`${amps[0].toFixed(1)} mV`} tone={amps[0] < 4 ? RED : undefined} />
        <Stat label="4th CMAP" value={`${amps[3].toFixed(1)} mV`} />
        <Stat label="Decrement (1st→4th)" value={mode === 'high' ? '-' : `${dec.toFixed(0)}%`} tone={mode === 'high' ? undefined : decTone} />
        <Stat label="Increment vs rest" value={mode === 'post' || mode === 'high' ? `${inc.toFixed(0)}%` : '-'} tone={inc >= 100 ? RED : undefined} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Decrement % = (1st − 4th) / 1st × 100. Increment % = (post − pre) / pre × 100.</p>
      <div className="mt-2" aria-live="polite"><Verdict tone={verdict.tone} title={verdict.title}>{verdict.body}</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">{RNS_INFO[pattern]} Single-fibre EMG (jitter, blocking) is the most sensitive test of NMJ transmission but is not specific. Traces are generated from a model; amplitudes are illustrative.</p>
    </Frame>
  );
}

/* ───────────── 6. MG therapy builder */
type Ab = 'achr' | 'musk' | 'seroneg';
type MgfaClass = 'I' | 'II' | 'III' | 'IV' | 'V';
interface Drug { name: string; cls: 'complement' | 'fcrn' | 'b-cell'; ab: Ab[]; ages: string; route: string; note: string; src: string }
const TARGETED: Drug[] = [
  { name: 'Eculizumab', cls: 'complement', ab: ['achr'], ages: 'Adults; ≥6 y since Mar 2025', route: 'IV every 2 weeks', note: 'Meningococcal ACWY + B vaccines ≥2 weeks before; boxed warning, REMS', src: 'nm-mgcons2020' },
  { name: 'Ravulizumab', cls: 'complement', ab: ['achr'], ages: 'Adults', route: 'IV every 8 weeks after load', note: 'Meningococcal vaccination; boxed warning', src: 'nm-yoshikawa2026' },
  { name: 'Zilucoplan', cls: 'complement', ab: ['achr'], ages: 'Adults', route: 'SC daily (self)', note: 'Meningococcal vaccination', src: 'nm-yoshikawa2026' },
  { name: 'Gefurulimab', cls: 'complement', ab: ['achr'], ages: 'Adults (FDA Nov 2026)', route: 'SC weekly autoinjector', note: 'C5 nanobody; complement-class precautions', src: 'nm-klygefa' },
  { name: 'Cemdisiran', cls: 'complement', ab: ['achr'], ages: 'Adults (FDA Nov 2026)', route: 'SC every 3 months', note: 'siRNA lowering C5; boxed meningococcal warning, REMS', src: 'nm-livsayis' },
  { name: 'Efgartigimod (IV, SC)', cls: 'fcrn', ab: ['achr', 'musk', 'seroneg'], ages: 'Adults; all serotypes since May 2026', route: 'IV or SC, cycles', note: 'Lowers IgG; check infections', src: 'nm-vyvgart2026' },
  { name: 'Rozanolixizumab', cls: 'fcrn', ab: ['achr', 'musk'], ages: 'Adults', route: 'SC weekly cycles', note: 'Lowers IgG', src: 'nm-samara2026' },
  { name: 'Nipocalimab', cls: 'fcrn', ab: ['achr', 'musk'], ages: 'Adults and ≥12 y (Apr 2025)', route: 'IV 30 mg/kg then 15 mg/kg every 2 weeks', note: 'Lowers IgG', src: 'nm-imaavy' },
  { name: 'Inebilizumab', cls: 'b-cell', ab: ['achr', 'musk'], ages: 'Adults (Dec 2025)', route: 'IV, 2 loading doses then every 6 months', note: 'Anti-CD19 B-cell depletion', src: 'nm-uplizna' },
  { name: 'Rituximab (off-label)', cls: 'b-cell', ab: ['musk', 'achr'], ages: 'Off-label', route: 'IV', note: 'Early option in MuSK-MG; uncertain in refractory AChR-MG', src: 'nm-mgcons2020' },
];
function MgTherapyTool() {
  const [ab, setAb] = useState<Ab>('achr');
  const [cls, setCls] = useState<MgfaClass>('III');
  const [thymoma, setThymoma] = useState(false);
  const [age, setAge] = useState(34);
  const [preg, setPreg] = useState(false);
  const [refractory, setRefractory] = useState(false);
  const ocular = cls === 'I';
  const steps: { tone: Tone; title: string; body: string }[] = [];
  if (cls === 'V' || cls === 'IV') steps.push({ tone: 'stop', title: cls === 'V' ? 'Myasthenic crisis: ICU, ventilate, IVIg or PLEX' : 'Severe or bulbar disease: rapid therapy first', body: 'IVIg 2 g/kg over 2-5 days or plasma exchange (5 exchanges); PLEX may act faster and is preferred by many in crisis and in MuSK-MG. Hold pyridostigmine while intubated (secretions). Treat the trigger (infection, drugs). Start or raise long-term immunotherapy at the same time.' });
  steps.push({ tone: 'info', title: 'Symptomatic: pyridostigmine', body: 'Typical 30-60 mg every 4-6 h awake; label average ~600 mg/day, up to ~1500 mg/day in severe cases. MuSK-MG often responds poorly and gets cholinergic side effects. Muscarinic effects (cramps, diarrhoea, salivation) can be blunted with glycopyrrolate.' });
  if (ocular) steps.push({ tone: 'warn', title: 'Ocular MG not controlled by pyridostigmine: low-dose prednisone', body: 'International consensus: corticosteroids are the first immunosuppressant in ocular MG; a small RCT achieved minimal manifestations at a median of 15 mg/day. About half of ocular MG generalizes, mostly within 2 years.' });
  else if (cls !== 'V') steps.push({ tone: 'warn', title: 'Immunotherapy: prednisone, then a steroid-sparing agent', body: 'Start low and escalate (for example 10-20 mg/day, increase every few days) to avoid steroid-induced early worsening in the first 1-2 weeks, or start high in hospital with IVIg/PLEX cover. ABN 2025: daily rather than alternate-day dosing. Add azathioprine or mycophenolate when steroids are needed long term (both take months to act).' });
  if (thymoma) steps.push({ tone: 'stop', title: 'Thymoma: resect', body: 'Chest CT (or MRI) in every new MG diagnosis; about 10% have a thymoma. Surgery is for oncological control regardless of MG severity, timed when MG is stable.' });
  else if (ab === 'achr' && !ocular && age >= 18 && age <= 50) steps.push({ tone: 'ok', title: 'Thymectomy: consider early', body: 'Non-thymomatous AChR+ generalized MG aged 18-50 (consensus 2020; MGTX enrolled up to 65 y with benefit sustained to 5 years). Elective, when stable. Not supported in MuSK or LRP4 MG.' });
  else if (ab === 'achr' && !ocular && age > 50) steps.push({ tone: 'info', title: 'Thymectomy: individual decision over 50', body: 'MGTX post hoc showed no clear benefit at 50 or older; consider if response to immunotherapy is poor.' });
  else if (ab === 'musk') steps.push({ tone: 'info', title: 'MuSK-MG: rituximab early', body: 'Consensus: rituximab is an early option if initial immunotherapy is unsatisfactory; ~58-72% reach minimal manifestations in series. Complement inhibitors do not apply (MuSK antibodies are IgG4 and do not fix complement); FcRn blockers and inebilizumab are labelled for MuSK+.' });
  if (refractory) {
    const pool = TARGETED.filter((d) => d.ab.includes(ab) && d.ages !== 'Off-label');
    steps.push({ tone: 'warn', title: 'Refractory or intolerant: targeted biologic', body: pool.length ? `Options for ${ab === 'achr' ? 'AChR+' : ab === 'musk' ? 'MuSK+' : 'seronegative'} gMG: ${pool.map((d) => d.name).join(', ')}. Complement inhibitors need meningococcal vaccination at least 2 weeks before the first dose (or antibiotic cover).` : 'Few labelled options: discuss in an MG centre.' });
  }
  if (preg) steps.push({ tone: 'warn', title: 'Pregnancy', body: 'Pyridostigmine, prednisone, azathioprine, IVIg and PLEX are used in pregnancy; mycophenolate and methotrexate are teratogenic (stop before conception). Magnesium sulfate for eclampsia can precipitate crisis. Watch the newborn for transient neonatal MG (maternal antibodies).' });
  return (
    <Frame id="mg-therapy" title="MG treatment plan builder" sub="Set the antibody, MGFA class and context; the plan is built step by step with the reason for each step." src={['nm-mgcons2020', 'nm-abn2025', 'nm-mgfa', 'nm-mestinon']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented label="Antibody" value={ab} onChange={setAb} options={[{ v: 'achr', l: 'AChR+' }, { v: 'musk', l: 'MuSK+' }, { v: 'seroneg', l: 'Seronegative/LRP4' }]} />
        <Segmented label="MGFA class" value={cls} onChange={setCls} options={[{ v: 'I', l: 'I ocular' }, { v: 'II', l: 'II mild' }, { v: 'III', l: 'III moderate' }, { v: 'IV', l: 'IV severe' }, { v: 'V', l: 'V intubated' }]} />
        <Slider label="Age" value={age} min={6} max={90} unit=" y" onChange={setAge} />
        <div className="grid gap-2">
          <Toggle label="Thymoma on chest CT" on={thymoma} onChange={setThymoma} />
          <Toggle label="Refractory or intolerant to standard therapy" on={refractory} onChange={setRefractory} />
          <Toggle label="Pregnant or planning pregnancy" on={preg} onChange={setPreg} />
        </div>
      </div>
      <ol className="mt-3 space-y-2" aria-live="polite">
        {steps.map((st, i) => (
          <li key={st.title} className="flex gap-2">
            <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
            <div className="min-w-0 flex-1"><Verdict tone={st.tone} title={st.title}>{st.body}</Verdict></div>
          </li>
        ))}
      </ol>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-xs">
          <thead><tr className="text-left text-muted-foreground"><th className="py-1">Targeted drug (US label, Dec 2026)</th><th>Class</th><th>Antibody</th><th>Ages</th><th>Route</th><th>Key caution</th></tr></thead>
          <tbody>
            {TARGETED.map((d) => (
              <tr key={d.name} className={cn('border-t', d.ab.includes(ab) ? '' : 'opacity-40')}>
                <td className="py-1 font-medium">{d.name} <Cite ids={[d.src]} /></td>
                <td>{d.cls === 'complement' ? 'C5' : d.cls === 'fcrn' ? 'FcRn' : 'B cell'}</td>
                <td>{d.ab.map((a) => (a === 'achr' ? 'AChR' : a === 'musk' ? 'MuSK' : 'seroneg')).join(', ')}</td>
                <td>{d.ages}</td><td>{d.route}</td><td>{d.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Rows dimmed do not cover the selected antibody. Approvals checked against FDA pages and news reports through December 2026; check the current label before prescribing.</p>
    </Frame>
  );
}

/* ───────────── 7. Crisis sorter + drug check */
const CRISIS_ITEMS = [
  { text: 'Weak cough, pooled secretions after a chest infection; pupils normal', bucket: 'mg', why: 'Infection is the commonest trigger of myasthenic crisis; pupils are normal.' },
  { text: 'Pinpoint pupils, sweating, diarrhoea, bradycardia, fasciculations', bucket: 'chol', why: 'Muscarinic (SLUDGE, miosis, bradycardia) plus nicotinic (fasciculations) excess: cholinergic crisis from anticholinesterase overdose.' },
  { text: 'Pyridostigmine recently raised to 1800 mg/day; weakness worse after each dose', bucket: 'chol', why: 'Above the usual maximum (~1500 mg/day) and worse after doses: depolarizing block.' },
  { text: 'Weakness worse at end of day, better after rest; skipped doses', bucket: 'mg', why: 'Under-treatment and fatigability point to myasthenic crisis.' },
  { text: 'Started ciprofloxacin and IV magnesium 2 days ago', bucket: 'mg', why: 'Fluoroquinolones and magnesium impair NMJ transmission and precipitate myasthenic crisis.' },
  { text: 'Management: hold anticholinesterase, ventilate, IVIg or PLEX', bucket: 'mg', why: 'Standard myasthenic crisis care; pyridostigmine is held while ventilated because it adds secretions.' },
  { text: 'Management: atropine for muscarinic effects, stop the cholinergic drug', bucket: 'chol', why: 'The pyridostigmine label advises atropine for cholinergic crisis.' },
  { text: 'Both: falling FVC, weak neck flexion, bulbar weakness', bucket: 'both', why: 'Both crises cause respiratory failure; secure the airway first and sort the cause after. True cholinergic crisis is rare at usual doses.' },
];
const DRUGS: { name: string; worse: 'yes' | 'caution' | 'ok'; why: string }[] = [
  { name: 'Gentamicin (aminoglycosides)', worse: 'yes', why: 'Block presynaptic release and postsynaptic receptors; avoid or use only when essential.' },
  { name: 'Ciprofloxacin, levofloxacin', worse: 'yes', why: 'Fluoroquinolones carry an FDA boxed warning for MG exacerbation.' },
  { name: 'Azithromycin, erythromycin', worse: 'yes', why: 'Macrolides can worsen MG (consensus 2020); telithromycin is contraindicated.' },
  { name: 'Magnesium sulfate IV', worse: 'yes', why: 'Reduces ACh release; can precipitate crisis (pre-eclampsia, arrhythmia, bowel prep).' },
  { name: 'Pembrolizumab, nivolumab, ipilimumab', worse: 'yes', why: 'Checkpoint inhibitors cause de novo or worsened MG, often with myositis/myocarditis; 45% ventilated in one series.' },
  { name: 'Botulinum toxin', worse: 'yes', why: 'Blocks ACh release; generalized weakness possible.' },
  { name: 'Beta-blockers (incl. timolol eye drops)', worse: 'caution', why: 'Can worsen weakness; use with caution and monitoring.' },
  { name: 'Neuromuscular blockers (rocuronium, succinylcholine)', worse: 'caution', why: 'Altered and prolonged response: lower doses of non-depolarizers; succinylcholine resistance.' },
  { name: 'Iodinated contrast', worse: 'caution', why: 'Rare exacerbations reported; not a reason to withhold needed imaging.' },
  { name: 'Statins', worse: 'caution', why: 'Occasional worsening; monitor rather than avoid when indicated.' },
  { name: 'D-penicillamine', worse: 'yes', why: 'Can induce MG (antibody-mediated); avoid.' },
  { name: 'Amoxicillin, ceftriaxone, doxycycline', worse: 'ok', why: 'Beta-lactams are usual choices in MG; doxycycline is generally used without problems.' },
];
function DrugCheck() {
  const [pick, setPick] = useState<number | null>(null);
  const d = pick === null ? null : DRUGS[pick];
  return (
    <Frame id="crisis-sorter" title="Drug check: does it worsen MG?" sub="Tap a drug." src={['nm-mgcons2020']}>
      <div className="flex flex-wrap gap-1.5">
        {DRUGS.map((x, i) => (
          <button key={x.name} type="button" onClick={() => setPick(i)} aria-pressed={pick === i} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary', pick === i && 'border-primary bg-primary/10')}>{x.name}</button>
        ))}
      </div>
      <div className="mt-3" aria-live="polite">
        {d ? <Verdict tone={d.worse === 'yes' ? 'stop' : d.worse === 'caution' ? 'warn' : 'ok'} title={d.worse === 'yes' ? 'Can worsen MG: avoid or use only if essential' : d.worse === 'caution' ? 'Use with caution and watch strength' : 'Generally safe in MG'}>{d.why}</Verdict> : <p className="text-sm text-muted-foreground">No drug selected.</p>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The 2020 consensus table of drugs to avoid or use with caution is the reference; a needed drug is still given when the benefit is clear, with closer monitoring.</p>
    </Frame>
  );
}
function CrisisSorterTool() {
  return (
    <div className="space-y-4">
      <Sorter id="crisis-sorter" title="Myasthenic or cholinergic crisis?" sub="Sort each feature." src={['nm-mgcons2020', 'nm-mestinon', 'nm-statpearls-mg']}
        buckets={[{ id: 'mg', label: 'Myasthenic crisis', hue: 215 }, { id: 'chol', label: 'Cholinergic crisis', hue: 38 }, { id: 'both', label: 'Both', hue: 265 }]} items={CRISIS_ITEMS} />
      <DrugCheck />
    </div>
  );
}

/* ───────────── 8. NMJ animation */
function NmjTool() {
  const [cond, setCond] = useState<N.NmjCond>('achr');
  const [pyr, setPyr] = useState(false);
  const { t, playing, setPlaying } = useClock(3);
  const stim = Math.floor(t / 0.333) % 10;
  const phase = (t % 0.333) / 0.333;
  const epps = Array.from({ length: 10 }, (_, i) => N.nmjEpp(cond, pyr, i));
  const firing = epps.map((e) => N.fibresFiring(e));
  const epp = epps[stim];
  const presyn = cond === 'vgcc' || cond === 'botulinum';
  const vesicleN = Math.max(2, Math.round(10 * (cond === 'vgcc' ? 0.38 : cond === 'botulinum' ? 0.22 : 1)));
  const receptorsLost = cond === 'achr' || cond === 'musk';
  const where: Record<N.NmjCond, string> = {
    normal: 'Each impulse opens P/Q-type calcium channels; ~50-100 quanta are released; ACh binds AChRs on the crests of the junctional folds; AChE ends the signal within ~1 ms. The EPP is 3-4 times threshold: the safety factor.',
    achr: 'Postsynaptic: AChR antibodies (IgG1/3) block, cross-link and internalize receptors and fix complement, which flattens the junctional folds. Fewer receptors shrink the EPP; with normal run-down some fibres fail by the 4th stimulus: the decrement.',
    musk: 'Postsynaptic: MuSK antibodies (mostly IgG4, no complement) disrupt agrin-LRP4-MuSK signalling that clusters AChRs. Fewer clustered receptors: same failure of the safety factor, often bulbar and neck weakness.',
    vgcc: 'Presynaptic: P/Q-type VGCC antibodies cut calcium entry, so fewer quanta are released and the first CMAP is small. High-rate stimulation or brief exercise lets calcium accumulate: release and CMAP rise (facilitation).',
    botulinum: 'Presynaptic: the toxin light chain cleaves SNARE proteins (SNAP-25 for type A), so vesicles cannot fuse. Weakness is descending, with dilated poorly reactive pupils in many cases.',
    organophosphate: 'AChE is blocked: ACh persists, first giving muscarinic and nicotinic excess, then depolarizing block as end plates stay depolarized. Treat with atropine and pralidoxime.',
  };
  return (
    <Frame id="nmj-animation" title="The neuromuscular junction and its safety factor" sub="Pick a disease and watch where it acts; the plot shows the end-plate potential (EPP) against the firing threshold over a 3 Hz train." src={['nm-statpearls-mg', 'nm-lems2026', 'nm-mestinon']}>
      <Segmented label="Condition" value={cond} onChange={setCond} options={(Object.keys(N.NMJ_LABEL) as N.NmjCond[]).map((k) => ({ v: k, l: N.NMJ_LABEL[k] }))} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <div className="min-w-[220px] flex-1"><Toggle label="Add pyridostigmine (AChE inhibitor)" on={pyr} onChange={setPyr} hint="ACh lasts longer in the cleft" /></div>
        <Button variant="outline" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause animation' : 'Play animation'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? 'Pause' : 'Play'}</Button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <svg viewBox="0 0 300 230" className="h-auto w-full" role="img" aria-label={`Neuromuscular junction, ${N.NMJ_LABEL[cond]}`}>
          <path d="M60,10 L240,10 Q260,10 260,30 L260,95 Q150,120 40,95 L40,30 Q40,10 60,10 Z" fill={`hsl(45 70% 50% / .15)`} stroke={AMBER} />
          <text x={150} y={24} fontSize={10} textAnchor="middle" fill="currentColor">Motor nerve terminal</text>
          {[90, 210].map((x) => (
            <g key={`ca${x}`}>
              <rect x={x - 6} y={88} width={12} height={14} rx={3} fill={cond === 'vgcc' ? RED : TEAL} />
              <text x={x} y={84} fontSize={7} textAnchor="middle" fill={cond === 'vgcc' ? RED : TEAL}>Ca²⁺ channel{cond === 'vgcc' ? ' ✕' : ''}</text>
            </g>
          ))}
          {Array.from({ length: 10 }, (_, i) => {
            const x = 70 + i * 17;
            const released = i < vesicleN;
            const drop = released && phase < 0.5 ? phase * 2 : 0;
            return <circle key={`v${i}`} cx={x} cy={55 + drop * 45} r={6} fill={released ? BLUE : GRAY} opacity={released ? 1 - drop * 0.6 : 0.5} />;
          })}
          {cond === 'botulinum' && <text x={150} y={72} fontSize={9} textAnchor="middle" fill={RED}>SNARE cleaved: vesicles cannot fuse</text>}
          <text x={150} y={118} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">synaptic cleft</text>
          {Array.from({ length: 14 }, (_, i) => {
            const x = 40 + i * 17;
            const glow = phase > 0.35 && phase < 0.85 && !presyn;
            return <circle key={`m${i}`} cx={x + 8} cy={112 + (i % 2) * 4} r={(glow ? 2.6 : 1.8) * (pyr || cond === 'organophosphate' ? 1.4 : 1)} fill={VIOLET} opacity={glow || presyn ? 0.9 : 0.5} />;
          })}
          <path d="M20,130 L60,130 L60,170 L80,170 L80,130 L130,130 L130,175 L150,175 L150,130 L200,130 L200,170 L220,170 L220,130 L280,130 L280,220 L20,220 Z" fill={`hsl(0 60% 55% / .12)`} stroke={RED} />
          <text x={150} y={210} fontSize={10} textAnchor="middle" fill="currentColor">Muscle end plate (junctional folds)</text>
          {Array.from({ length: 12 }, (_, i) => {
            const x = 30 + i * 21;
            const lost = receptorsLost && i % 2 === 1;
            return <rect key={`r${i}`} x={x} y={130} width={8} height={7} rx={1.5} fill={lost ? 'none' : GREEN} stroke={lost ? RED : GREEN} strokeDasharray={lost ? '2 1' : undefined} />;
          })}
          {cond === 'musk' && <text x={150} y={155} fontSize={8} textAnchor="middle" fill={RED}>MuSK-LRP4 clustering disrupted</text>}
          {cond === 'achr' && <text x={150} y={155} fontSize={8} textAnchor="middle" fill={RED}>AChR lost; folds simplified</text>}
          <text x={290} y={113} fontSize={7} textAnchor="end" fill={VIOLET}>AChE</text>
          <text x={22} y={127} fontSize={7} fill={GREEN}>AChR</text>
        </svg>
        <div>
          <Plot w={320} h={200} x={[0.5, 10.5]} y={[0, 4.5]} xTicks={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} yTicks={[0, 1, 2, 3, 4]} xLabel="Stimulus number (3 Hz)" yLabel="EPP / threshold" title="End-plate potential against threshold">
            {(sx, sy) => (
              <g>
                <line x1={sx(0.5)} x2={sx(10.5)} y1={sy(1)} y2={sy(1)} stroke={RED} strokeDasharray="4 3" />
                <text x={sx(10.4)} y={sy(1) - 3} fontSize={9} textAnchor="end" fill={RED}>threshold</text>
                {epps.map((e, i) => (
                  <rect key={`e${i}`} x={sx(i + 1) - 9} y={sy(Math.min(4.5, e))} width={18} height={sy(0) - sy(Math.min(4.5, e))} rx={2} fill={i === stim ? AMBER : e >= 1.3 ? GREEN : e >= 1 ? AMBER : RED} opacity={0.85} />
                ))}
              </g>
            )}
          </Plot>
          <div className="grid grid-cols-2 gap-2" aria-live="polite">
            <Stat label={`EPP, stimulus ${stim + 1}`} value={`${epp.toFixed(1)}×`} tone={epp >= 1.3 ? GREEN : RED} />
            <Stat label="Fibres firing, 1st → 4th" value={`${(firing[0] * 100).toFixed(0)}% → ${(firing[3] * 100).toFixed(0)}%`} tone={firing[3] < 0.9 ? RED : GREEN} />
          </div>
        </div>
      </div>
      <p className="mt-2 text-sm">{where[cond]}</p>
      <p className="mt-1 text-xs text-muted-foreground">Model: EPP = safety factor (3.5) × quanta released (normal run-down to ~75% by the 4th-5th stimulus) × receptors available × ACh persistence. Each fibre fires if its EPP reaches threshold; the share of fibres firing is what the CMAP reports. Schematic values, not measurements.</p>
    </Frame>
  );
}

/* ═════════════════════════ Nerve, muscle and motor neuron tools */

/* ───────────── 9. Nerve conduction traces */
function NcsTraceTool() {
  const [p, setP] = useState<N.NcsParams>(N.NCS_PRESETS.demyelinating);
  const d = N.ncsDerived(p);
  const set = (k: keyof N.NcsParams, v: number) => setP({ ...p, [k]: v });
  const tMax = 30;
  const trace = (amp: number, lat: number, dur: number) => Array.from({ length: 241 }, (_, i) => { const t = (i / 240) * tMax; return [t, N.cmapWave(amp, lat, dur, t)] as [number, number]; });
  const yMax = Math.max(10, p.distAmp * 1.2);
  const verdictText: Record<string, { tone: Tone; title: string; body: string }> = {
    normal: { tone: 'ok', title: 'Normal motor conduction', body: 'Amplitude, latency and velocity within the example limits; proximal and distal CMAPs have the same size and shape.' },
    axonal: { tone: 'warn', title: 'Axonal pattern', body: 'Low amplitude with near-normal latency and velocity: axons are lost but the survivors conduct at normal speed. Think length-dependent polyneuropathy (diabetes), AMAN/AMSAN, vasculitis, toxins. Recheck after 3-4 weeks: early AMAN can mimic block (reversible conduction failure).' },
    demyelinating: { tone: 'stop', title: 'Demyelinating pattern', body: 'Slowing out of proportion to axon loss (≥30% below LLN, latency ≥50% above ULN), conduction block or dispersion: AIDP, CIDP, multifocal motor neuropathy (block), hereditary (uniform slowing without block or dispersion, as in CMT1A).' },
    mixed: { tone: 'warn', title: 'Mixed: axon loss with a demyelinating feature', body: 'Low amplitude plus one demyelinating feature. Severe axon loss alone can slow CV down to ~70-75% of the lower limit, so judge slowing against the amplitude; look for block or dispersion in other nerves.' },
  };
  const v = verdictText[d.verdict];
  return (
    <Frame id="ncs-trace" title="Nerve conduction: read the two CMAPs" sub="Median motor nerve, recording abductor pollicis brevis; stimulation at the wrist (distal) and the elbow (proximal)." src={['nm-cidp2021', 'nm-mallik2005']}>
      <Chips label="Patterns" onPick={(k) => setP(N.NCS_PRESETS[k])} items={[{ v: 'normal', l: 'Normal' }, { v: 'axonal', l: 'Axonal loss' }, { v: 'demyelinating', l: 'Demyelination' }, { v: 'block', l: 'Conduction block' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Distal CMAP amplitude" value={p.distAmp} min={0.5} max={12} step={0.1} unit=" mV" onChange={(x) => set('distAmp', x)} hint="Reflects the number of conducting motor axons" />
          <Slider label="Distal motor latency" value={p.distLat} min={2.5} max={10} step={0.1} unit=" ms" onChange={(x) => set('distLat', x)} />
          <Slider label="Forearm conduction velocity" value={p.cv} min={15} max={70} unit=" m/s" onChange={(x) => set('cv', x)} hint="Reflects the fastest myelinated fibres" />
          <Slider label="Proximal amplitude drop (block)" value={p.blockPct} min={0} max={90} unit="%" onChange={(x) => set('blockPct', x)} />
          <Slider label="Proximal duration increase (dispersion)" value={p.dispersionPct} min={0} max={120} unit="%" onChange={(x) => set('dispersionPct', x)} />
        </div>
        <div>
          <Plot w={340} h={240} x={[0, tMax]} y={[-yMax * 0.6, yMax * 2.3]} xTicks={[0, 5, 10, 15, 20, 25, 30]} yTicks={[]} xLabel="Time from stimulus (ms)" title="Distal and proximal CMAPs">
            {(sx, sy) => {
              const off = yMax * 1.25;
              const dPts = trace(p.distAmp, p.distLat, d.distDur);
              const pPts = trace(d.proxAmp, d.proxLat, d.proxDur).map(([t, y]) => [t, y + off] as [number, number]);
              return (
                <g>
                  <path d={pathOf(pPts, sx, sy)} fill="none" stroke={VIOLET} strokeWidth={1.8} />
                  <path d={pathOf(dPts, sx, sy)} fill="none" stroke={BLUE} strokeWidth={1.8} />
                  <text x={sx(tMax) - 2} y={sy(off) - 4} fontSize={9} textAnchor="end" fill={VIOLET}>Elbow</text>
                  <text x={sx(tMax) - 2} y={sy(0) - 4} fontSize={9} textAnchor="end" fill={BLUE}>Wrist</text>
                  <line x1={sx(p.distLat)} x2={sx(p.distLat)} y1={sy(-yMax * 0.4)} y2={sy(yMax * 0.3)} stroke={BLUE} strokeDasharray="2 2" />
                  <line x1={sx(d.proxLat)} x2={sx(d.proxLat)} y1={sy(off - yMax * 0.4)} y2={sy(off + yMax * 0.3)} stroke={VIOLET} strokeDasharray="2 2" />
                  <text x={sx(p.distLat) + 2} y={sy(-yMax * 0.45)} fontSize={8} fill={BLUE}>{p.distLat.toFixed(1)} ms</text>
                  <text x={sx(d.proxLat) + 2} y={sy(off - yMax * 0.45)} fontSize={8} fill={VIOLET}>{d.proxLat.toFixed(1)} ms</text>
                  <g className="text-muted-foreground" stroke="currentColor" fill="currentColor">
                    <line x1={sx(1)} x2={sx(1)} y1={sy(yMax * 0.1)} y2={sy(yMax * 0.1 + 2)} />
                    <text x={sx(1) + 3} y={sy(yMax * 0.1 + 1)} fontSize={8} stroke="none">2 mV</text>
                    <line x1={sx(1)} x2={sx(6)} y1={sy(yMax * 2.1)} y2={sy(yMax * 2.1)} />
                    <text x={sx(6) + 3} y={sy(yMax * 2.1) + 3} fontSize={8} stroke="none">5 ms</text>
                  </g>
                </g>
              );
            }}
          </Plot>
        </div>
      </div>
      <div className="mt-2 rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
        <div className="font-mono text-xs sm:text-sm">CV = distance / (proximal latency − distal latency) = {p.distanceMm} mm / ({d.proxLat.toFixed(1)} − {p.distLat.toFixed(1)} ms) = <b>{d.cv.toFixed(1)} m/s</b></div>
        <div className="mt-1 text-xs text-muted-foreground">The distal latency includes NMJ transmission time, so velocity needs two stimulation sites: subtracting the latencies removes it.</div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Distal amplitude" value={`${p.distAmp.toFixed(1)} mV`} tone={p.distAmp < N.MEDIAN_REF.ampLln ? RED : undefined} />
        <Stat label="Proximal amplitude" value={`${d.proxAmp.toFixed(1)} mV`} />
        <Stat label="Amplitude drop" value={`${d.ampDropPct.toFixed(0)}%`} tone={d.ampDropPct >= 30 ? RED : undefined} />
        <Stat label="Conduction velocity" value={`${d.cv.toFixed(0)} m/s`} tone={d.cv <= N.MEDIAN_REF.cvLln * 0.7 ? RED : undefined} />
      </div>
      <div className="mt-2"><Verdict tone={v.tone} title={v.title}>
        <ul className="list-disc pl-4">{d.findings.map((f) => <li key={f.text}>{f.text}</li>)}{!d.findings.length && <li>No abnormal value.</li>}</ul>
        <span className="mt-1 block">{v.body}</span>
      </Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Example median motor limits used here: distal latency ≤{N.MEDIAN_REF.distLatUln} ms, CV ≥{N.MEDIAN_REF.cvLln} m/s, amplitude ≥{N.MEDIAN_REF.ampLln} mV (each laboratory sets its own, by age and temperature; cold limbs slow conduction). Demyelinating thresholds follow the EAN/PNS 2021 CIDP criteria, which require them in two nerves.</p>
    </Frame>
  );
}

/* ───────────── 10. PNS localizer */
const SITE_INFO: Record<N.PnsSite, { label: string; topic?: string; step: number }> = {
  anteriorHorn: { label: 'Anterior horn cell', topic: 'nmd', step: 0 },
  root: { label: 'Nerve root', topic: 'gbs', step: 1 },
  plexus: { label: 'Plexus', step: 2 },
  nerve: { label: 'Single nerve', topic: 'nmd', step: 3 },
  mononeuritis: { label: 'Several nerves (mononeuritis multiplex)', topic: 'nmd', step: 3 },
  polyneuropathy: { label: 'Polyneuropathy', topic: 'nmd', step: 3 },
  nmj: { label: 'Neuromuscular junction', topic: 'mg', step: 4 },
  muscle: { label: 'Muscle', topic: 'nmd', step: 5 },
};
const LADDER = ['Anterior horn', 'Root', 'Plexus', 'Nerve', 'NMJ', 'Muscle'];
const PNS_PRESETS: Record<string, N.PnsIn> = {
  mg: { pattern: 'ocularBulbar', sensory: false, reflexes: 'normal', fasciculations: false, ck: 'normal', fatigable: true, radicularPain: false },
  als: { pattern: 'bulbarLimb', sensory: false, reflexes: 'brisk', fasciculations: true, ck: 'normal', fatigable: false, radicularPain: false },
  dsp: { pattern: 'distalSym', sensory: true, reflexes: 'low', fasciculations: false, ck: 'normal', fatigable: false, radicularPain: false },
  myo: { pattern: 'proximalSym', sensory: false, reflexes: 'normal', fasciculations: false, ck: 'high', fatigable: false, radicularPain: false },
};
function PnsLocalizerTool() {
  const [x, setX] = useState<N.PnsIn>(PNS_PRESETS.myo);
  const r = N.localizePns(x);
  const info = SITE_INFO[r.site];
  const set = <K extends keyof N.PnsIn>(k: K, v: N.PnsIn[K]) => setX({ ...x, [k]: v });
  return (
    <Frame id="pns-localizer" title="Where in the motor unit?" sub="Describe the weakness; the localizer walks the lower motor neuron from cell body to muscle and says why." src={['nm-england2009', 'nm-goldcoast2020', 'nm-lundberg2017']}>
      <Chips label="Patients" onPick={(k) => setX(PNS_PRESETS[k])} items={[{ v: 'mg', l: 'Droopy lids by evening' }, { v: 'als', l: 'Wasting, fasciculations, brisk reflexes' }, { v: 'dsp', l: 'Burning feet' }, { v: 'myo', l: 'Cannot climb stairs, CK 4000' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Distribution" value={x.pattern} onChange={(v) => set('pattern', v)} options={[{ v: 'distalSym', l: 'Distal symmetric' }, { v: 'proximalSym', l: 'Proximal symmetric' }, { v: 'single', l: 'One nerve/root' }, { v: 'multifocal', l: 'Asymmetric multifocal' }, { v: 'bulbarLimb', l: 'Bulbar + limbs' }, { v: 'ocularBulbar', l: 'Ocular/bulbar' }]} />
        <Segmented label="Reflexes" value={x.reflexes} onChange={(v) => set('reflexes', v)} options={[{ v: 'low', l: 'Reduced/absent' }, { v: 'normal', l: 'Normal' }, { v: 'brisk', l: 'Brisk' }]} />
        <Segmented label="CK" value={x.ck} onChange={(v) => set('ck', v)} options={[{ v: 'normal', l: 'Normal' }, { v: 'high', l: 'Raised' }]} />
        <div className="grid gap-2">
          <Toggle label="Sensory loss" on={x.sensory} onChange={(v) => set('sensory', v)} />
          <Toggle label="Fasciculations" on={x.fasciculations} onChange={(v) => set('fasciculations', v)} />
          <Toggle label="Fatigable, fluctuating" on={x.fatigable} onChange={(v) => set('fatigable', v)} />
          <Toggle label="Radiating pain" on={x.radicularPain} onChange={(v) => set('radicularPain', v)} />
        </div>
      </div>
      <svg viewBox="0 0 360 70" className="mt-3 h-auto w-full" role="img" aria-label={`Localized to ${info.label}`}>
        {LADDER.map((l, i) => {
          const on = i === info.step;
          return (
            <g key={l}>
              {i > 0 && <line x1={i * 60 - 8} x2={i * 60 + 8} y1={30} y2={30} stroke="currentColor" className="text-muted-foreground" />}
              <rect x={i * 60 + 8} y={12} width={44} height={36} rx={8} fill={on ? 'hsl(150 60% 40% / .25)' : 'transparent'} stroke={on ? GREEN : 'currentColor'} strokeOpacity={on ? 1 : 0.35} strokeWidth={on ? 2 : 1} />
              <text x={i * 60 + 30} y={34} fontSize={8.5} textAnchor="middle" fill="currentColor" fontWeight={on ? 700 : 400}>{l}</text>
            </g>
          );
        })}
        <text x={180} y={64} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">lower motor neuron: cell body → axon → junction → muscle fibre</text>
      </svg>
      <div className="mt-2" aria-live="polite">
        <Verdict tone="info" title={info.label}>
          <ul className="list-disc pl-4">{r.why.map((w) => <li key={w}>{w}</li>)}</ul>
          {info.topic && <Link to={`/learn/${info.topic}`} className="mt-1 inline-block font-medium text-primary underline">Open the {info.topic === 'mg' ? 'NMJ' : info.topic === 'gbs' ? 'GBS' : 'nerve, muscle and motor neuron'} topic</Link>}
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Rules of thumb: sensory loss excludes anterior horn, NMJ and muscle; fasciculations and brisk reflexes in wasted muscles mean motor neuron; fatigability means NMJ; CK rises in most myopathies (often more than 10× in necrotizing myopathy, normal or mildly raised in inclusion body myositis). EMG and NCS confirm the level.</p>
    </Frame>
  );
}

/* ───────────── 11. Mononeuropathy map */
type Mono = 'median' | 'ulnar' | 'radial' | 'fibular';
const MONO: Record<Mono, { site: string; weak: string; spared: string; sign: string; mimic: string; sensory: string }> = {
  median: { site: 'Median nerve at the wrist (carpal tunnel)', weak: 'Abductor pollicis brevis, opponens pollicis (thenar wasting)', spared: 'Forearm flexors and pronator teres (innervated above the wrist); flexor pollicis longus', sign: 'Nocturnal tingling of thumb, index, middle and radial half of ring finger; thenar atrophy late ("ape hand" when severe)', mimic: 'C6/C7 radiculopathy: neck pain, biceps/triceps reflex change, sensory loss beyond the hand, pronator weakness. Palmar cutaneous branch (thenar eminence) is spared in carpal tunnel.', sensory: 'palmar thumb to radial half of ring finger, sparing the thenar eminence' },
  ulnar: { site: 'Ulnar nerve at the elbow (cubital tunnel)', weak: 'First dorsal interosseous, adductor pollicis, hypothenar muscles, FDP to ring and little fingers', spared: 'Thenar abductor (APB, median) and medial forearm sensation (medial antebrachial cutaneous nerve)', sign: 'Claw of ring and little fingers, Froment sign (thumb IP flexion when pinching), Wartenberg sign', mimic: 'C8/T1 radiculopathy or lower trunk lesion: also weak APB and flexor pollicis longus, sensory loss up the medial forearm.', sensory: 'little finger, ulnar half of ring finger, and ulnar palm and dorsum' },
  radial: { site: 'Radial nerve at the spiral groove (humerus; "Saturday night palsy")', weak: 'Wrist and finger extensors, brachioradialis', spared: 'Triceps (branches leave above the groove); wrist and finger flexors', sign: 'Wrist drop and finger drop; apparent grip weakness that improves when the wrist is held extended', mimic: 'C7 radiculopathy: weak triceps and wrist flexors too, triceps reflex lost. Posterior interosseous neuropathy: finger drop without sensory loss, wrist extends with radial deviation.', sensory: 'dorsum of the first web space (superficial radial nerve)' },
  fibular: { site: 'Common fibular (peroneal) nerve at the fibular head', weak: 'Tibialis anterior and toe extensors (deep), fibularis longus and brevis (superficial): weak dorsiflexion and eversion', spared: 'Inversion (tibialis posterior, tibial nerve) and hip abduction (gluteus medius, superior gluteal nerve); ankle reflex normal', sign: 'Foot drop with high-steppage gait after leg crossing, weight loss or a tight cast', mimic: 'L5 radiculopathy: also weak inversion and hip abduction, back pain radiating down the leg. Sciatic lesions add hamstrings and tibial muscles.', sensory: 'lateral lower leg and dorsum of the foot (first web space for the deep branch)' },
};
function HandSvg({ mono }: { mono: Mono }) {
  const shade = 'hsl(0 75% 55% / .45)';
  const slotX = [18, 46, 74, 102, 130];
  const len = [50, 70, 78, 72, 58]; // thumb, index, middle, ring, little
  const hand = (dx: number, label: string, palmar: boolean) => {
    // Right hand: palm view has the thumb on the viewer's right; back view has it on the left.
    const digitAt = (slot: number) => (palmar ? 4 - slot : slot);
    // which drawn half (left/right) faces the thumb (radial side)
    const radialHalf: 'left' | 'right' = palmar ? 'right' : 'left';
    const shaded = (d: number, half: 'left' | 'right') => {
      const side = half === radialHalf ? 'radial' : 'ulnar';
      if (mono === 'median' && palmar && (d <= 2 || (d === 3 && side === 'radial'))) return true;
      if (mono === 'ulnar' && (d === 4 || (d === 3 && side === 'ulnar'))) return true;
      if (mono === 'radial' && !palmar && (d === 0 || (d === 1 && side === 'radial'))) return true;
      return false;
    };
    return (
      <g transform={`translate(${dx},0)`}>
        {mono === 'ulnar' && <rect x={palmar ? 10 : 110} y={92} width={40} height={86} rx={18} fill={shade} />}
        {mono === 'radial' && !palmar && <rect x={10} y={92} width={50} height={52} rx={18} fill={shade} />}
        <rect x={10} y={90} width={140} height={90} rx={24} fill="transparent" stroke="currentColor" strokeOpacity={0.6} />
        {slotX.map((sx0, slot) => {
          const dgt = digitAt(slot);
          const thumb = dgt === 0;
          const x = sx0 + (thumb ? (palmar ? 12 : -12) : 0);
          const h = thumb ? len[0] * 0.9 : len[dgt];
          const y = thumb ? 118 - h * 0.6 : 92 - h;
          return (
            <g key={`f${label}${slot}`}>
              {shaded(dgt, 'left') && <rect x={x} y={y} width={13} height={h} rx={6} fill={shade} />}
              {shaded(dgt, 'right') && <rect x={x + 13} y={y} width={13} height={h} rx={6} fill={shade} />}
              <rect x={x} y={y} width={26} height={h} rx={12} fill="transparent" stroke="currentColor" strokeOpacity={0.6} />
            </g>
          );
        })}
        <text x={80} y={198} fontSize={10} textAnchor="middle" fill="currentColor">{label}</text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 340 205" className="h-auto w-full" role="img" aria-label={`Right hand sensory map, ${mono} lesion`}>
      {hand(0, 'Right hand, palm', true)}
      {hand(175, 'Right hand, back', false)}
    </svg>
  );
}
function LegSvg() {
  const shade = 'hsl(0 75% 55% / .45)';
  return (
    <svg viewBox="0 0 340 205" className="h-auto w-full" role="img" aria-label="Right leg, lateral view, common fibular sensory area shaded">
      <path d="M120,10 L170,10 L172,140 L176,150 L250,170 Q262,182 248,188 L130,188 Q118,182 120,160 Z" fill="transparent" stroke="currentColor" strokeOpacity={0.6} />
      <path d="M146,70 L172,70 L172,140 L176,150 L250,170 Q262,182 248,188 L160,186 L150,150 Z" fill={shade} />
      <circle cx={158} cy={58} r={6} fill="none" stroke={RED} strokeWidth={2} />
      <text x={180} y={58} fontSize={9} fill={RED}>fibular head: lesion site</text>
      <text x={180} y={110} fontSize={9} fill="currentColor">lateral leg</text>
      <text x={200} y={162} fontSize={9} fill="currentColor">dorsum of foot</text>
      <text x={60} y={198} fontSize={10} fill="currentColor">Right leg, lateral view</text>
    </svg>
  );
}
function MononeuropathyTool() {
  const [m, setM] = useState<Mono>('ulnar');
  const info = MONO[m];
  return (
    <Frame id="mononeuropathy-map" title="Common mononeuropathies and their root mimics" sub="Tap a lesion site: sensory area, weak and spared muscles, the classic sign and how it differs from a root lesion." src={['nm-mallik2005']}>
      <Segmented label="Lesion" value={m} onChange={setM} options={[{ v: 'median', l: 'Median, wrist' }, { v: 'ulnar', l: 'Ulnar, elbow' }, { v: 'radial', l: 'Radial, spiral groove' }, { v: 'fibular', l: 'Fibular, fibular head' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>{m === 'fibular' ? <LegSvg /> : <HandSvg mono={m} />}<p className="text-center text-xs text-muted-foreground">Shaded: sensory loss ({info.sensory})</p></div>
        <div className="space-y-2 text-sm" aria-live="polite">
          <div className="font-semibold">{info.site}</div>
          <div><span className="font-medium text-rose-600 dark:text-rose-400">Weak: </span>{info.weak}</div>
          <div><span className="font-medium text-emerald-700 dark:text-emerald-400">Spared: </span>{info.spared}</div>
          <div><span className="font-medium">Classic sign: </span>{info.sign}</div>
        </div>
      </div>
      <div className="mt-2"><Verdict tone="info" title="Nerve or root?">{info.mimic} The rule: a root supplies muscles through several nerves, so find a weak muscle of the same root outside the suspected nerve, or a spared muscle inside it.</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Schematic drawings, not to scale; cutaneous territories overlap and vary between people. NCS localizes focal slowing or block across the site (wrist, elbow, fibular head).</p>
    </Frame>
  );
}

/* ───────────── 12. Gold Coast criteria */
const GC_PRESETS: Record<string, { prog: boolean; umn: Record<N.Region, boolean>; lmn: Record<N.Region, boolean>; ex: boolean }> = {
  als: { prog: true, umn: { bulbar: true, cervical: true, thoracic: false, lumbosacral: false }, lmn: { bulbar: false, cervical: true, thoracic: false, lumbosacral: false }, ex: true },
  pma: { prog: true, umn: { bulbar: false, cervical: false, thoracic: false, lumbosacral: false }, lmn: { bulbar: false, cervical: true, thoracic: false, lumbosacral: true }, ex: true },
  myel: { prog: true, umn: { bulbar: false, cervical: false, thoracic: false, lumbosacral: true }, lmn: { bulbar: false, cervical: true, thoracic: false, lumbosacral: false }, ex: false },
  one: { prog: true, umn: { bulbar: false, cervical: false, thoracic: false, lumbosacral: false }, lmn: { bulbar: false, cervical: true, thoracic: false, lumbosacral: false }, ex: true },
};
const REGION_Y: Record<N.Region, number> = { bulbar: 30, cervical: 75, thoracic: 120, lumbosacral: 170 };
function GoldCoastTool() {
  const [s, setS] = useState(GC_PRESETS.als);
  const r = N.goldCoast(s.prog, s.umn, s.lmn, s.ex);
  const flip = (kind: 'umn' | 'lmn', reg: N.Region) => setS({ ...s, [kind]: { ...s[kind], [reg]: !s[kind][reg] } });
  return (
    <Frame id="gold-coast" title="Gold Coast criteria for ALS" sub="Mark upper (UMN) and lower motor neuron (LMN) signs by body region. LMN evidence may come from examination or EMG." src={['nm-goldcoast2020', 'nm-pumch2021']}>
      <Chips label="Patients" onPick={(k) => setS(GC_PRESETS[k])} items={[{ v: 'als', l: 'Bulbar UMN + arm UMN/LMN' }, { v: 'pma', l: 'LMN arms and legs only' }, { v: 'myel', l: 'Spastic legs, wasted hands' }, { v: 'one', l: 'Wasting of one arm' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.1fr]">
        <svg viewBox="0 0 200 210" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label="Body regions with UMN and LMN marks">
          <circle cx={100} cy={30} r={20} fill="transparent" stroke="currentColor" strokeOpacity={0.6} />
          <path d="M70,55 L130,55 L140,150 L60,150 Z" fill="transparent" stroke="currentColor" strokeOpacity={0.6} />
          <path d="M70,58 L40,120 M130,58 L160,120" stroke="currentColor" strokeOpacity={0.6} strokeWidth={6} strokeLinecap="round" />
          <path d="M80,150 L72,205 M120,150 L128,205" stroke="currentColor" strokeOpacity={0.6} strokeWidth={7} strokeLinecap="round" />
          {N.REGIONS.map((reg) => (
            <g key={reg}>
              <text x={6} y={REGION_Y[reg] + 3} fontSize={8} fill="currentColor">{reg}</text>
              {s.umn[reg] && <circle cx={160} cy={REGION_Y[reg]} r={7} fill={VIOLET} />}
              {s.lmn[reg] && <circle cx={180} cy={REGION_Y[reg]} r={7} fill={AMBER} />}
            </g>
          ))}
          <text x={160} y={200} fontSize={7} textAnchor="middle" fill={VIOLET}>UMN</text>
          <text x={182} y={200} fontSize={7} textAnchor="middle" fill={AMBER}>LMN</text>
        </svg>
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted-foreground"><th className="text-left">Region</th><th>UMN</th><th>LMN</th></tr></thead>
              <tbody>
                {N.REGIONS.map((reg) => (
                  <tr key={reg} className="border-t">
                    <td className="py-1 capitalize">{reg}</td>
                    {(['umn', 'lmn'] as const).map((k) => (
                      <td key={k} className="text-center">
                        <button type="button" role="switch" aria-checked={s[k][reg]} aria-label={`${k.toUpperCase()} signs in ${reg} region`} onClick={() => flip(k, reg)}
                          className={cn('h-7 w-12 rounded-lg border text-xs font-semibold', s[k][reg] ? (k === 'umn' ? 'border-violet-500 bg-violet-500/20' : 'border-amber-500 bg-amber-500/20') : 'text-muted-foreground')}>{s[k][reg] ? 'yes' : 'no'}</button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Toggle label="Progressive, after normal motor function" on={s.prog} onChange={(v) => setS({ ...s, prog: v })} />
          <Toggle label="Mimics excluded by investigations" on={s.ex} onChange={(v) => setS({ ...s, ex: v })} hint="MRI spine/brain, NCS for conduction block, labs as indicated" />
        </div>
      </div>
      <div className="mt-2" aria-live="polite">
        <Verdict tone={r.met ? 'stop' : 'warn'} title={r.met ? 'Meets the Gold Coast criteria: ALS' : 'Does not meet the Gold Coast criteria yet'}>
          <ul className="pl-1">{r.reasons.map((x) => <li key={x.text}>{x.ok ? '✓' : '✗'} {x.text}</li>)}</ul>
          <span className="mt-1 block">UMN signs: spasticity, brisk reflexes in wasted muscles, Hoffmann, Babinski, brisk jaw jerk, pseudobulbar affect. LMN signs: weakness, wasting, fasciculations, or EMG denervation (fibrillations, fasciculation potentials) with reinnervation.</span>
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Gold Coast (2020) replaced the graded El Escorial/Awaji categories (definite, probable, possible) with a yes/no decision; sensitivity 96.6% vs 85% in a 1185-patient cohort, at the cost of specificity. A myelopathy with arm LMN and leg UMN signs can fit anatomically: exclusion of mimics is what protects the diagnosis.</p>
    </Frame>
  );
}

export const TOOLS_NM: Record<string, () => ReactElement> = {
  'egris': () => <EgrisTool />,
  'resp-trend': () => <RespTrendTool />,
  'megos': () => <MegosTool />,
  'brighton': () => <BrightonTool />,
  'nmj-animation': () => <NmjTool />,
  'rns': () => <RnsTool />,
  'mg-therapy': () => <MgTherapyTool />,
  'crisis-sorter': () => <CrisisSorterTool />,
  'pns-localizer': () => <PnsLocalizerTool />,
  'ncs-trace': () => <NcsTraceTool />,
  'mononeuropathy-map': () => <MononeuropathyTool />,
  'gold-coast': () => <GoldCoastTool />,
};
