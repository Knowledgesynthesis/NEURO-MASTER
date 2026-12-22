/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Order, Sorter, Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import * as S from '@/lib/clinical/stroke';

/* ───────────────────────── shared bits */
const RED = 'hsl(352 75% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const GREEN = 'hsl(150 60% 40%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';
const GRAY = 'hsl(220 10% 55%)';
const fmt = (v: number, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const big = (v: number) => (!Number.isFinite(v) ? '–' : v >= 1e9 ? `${(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : Math.round(v).toLocaleString());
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

/** Horizontal score line with threshold ticks and the current value. */
function ScoreLine({ min, max, value, marks, color, label, step = 1 }: { min: number; max: number; value: number; marks: { at: number; text: string }[]; color: string; label: string; step?: number }) {
  const w = 340, pad = 14;
  const sx = (v: number) => pad + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (w - 2 * pad);
  const ticks: number[] = [];
  for (let t = min; t <= max; t += step) ticks.push(t);
  return (
    <svg viewBox={`0 0 ${w} 60`} className="h-auto w-full" role="img" aria-label={`${label}: ${value}`}>
      <line x1={pad} x2={w - pad} y1={30} y2={30} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.5} strokeWidth={2} />
      {ticks.map((t) => (
        <g key={`t${t}`} className="text-muted-foreground">
          <line x1={sx(t)} x2={sx(t)} y1={26} y2={34} stroke="currentColor" strokeOpacity={0.5} />
          <text x={sx(t)} y={48} fontSize={8} textAnchor="middle" fill="currentColor">{t}</text>
        </g>
      ))}
      {marks.map((m, i) => (
        <g key={`m${m.at}${m.text}`}>
          <line x1={sx(m.at)} x2={sx(m.at)} y1={i % 2 ? 16 : 9} y2={36} stroke={AMBER} strokeDasharray="3 2" strokeWidth={1.3} />
          <text x={sx(m.at)} y={i % 2 ? 14 : 7} fontSize={7.5} textAnchor="middle" fill={AMBER}>{m.text}</text>
        </g>
      ))}
      <circle cx={sx(value)} cy={30} r={7.5} fill={color} />
      <text x={sx(value)} y={33} fontSize={8} fontWeight={700} textAnchor="middle" fill="white">{value}</text>
    </svg>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/** Pausable clock. Starts paused when the user prefers reduced motion, pauses when the page is hidden, stops on unmount. */
function useClock() {
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const [ms, setMs] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (ts: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) { const d = ts - last.current; if (d > 0 && d < 1000) setMs((v) => Math.min(v + d, 24 * 3600 * 1000)); }
      last.current = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing]);
  return { ms, playing, setPlaying, reset: () => setMs(0) };
}

/* ═════════════════════════ Topic 1: acute ischemic stroke */

/* ───────────── NIHSS calculator with body map */
type Scores = Record<string, number>;
const NIHSS_PRESETS: Record<string, { l: string; s: Scores }> = {
  lmca: { l: 'Left MCA (dominant)', s: { loc: 0, locQ: 2, locC: 1, gaze: 1, visual: 2, face: 2, armR: 4, legR: 3, sensory: 1, language: 3, dysarthria: 0 } },
  rmca: { l: 'Right MCA with neglect', s: { gaze: 2, visual: 2, face: 2, armL: 3, legL: 2, sensory: 2, dysarthria: 1, neglect: 2 } },
  basilar: { l: 'Basilar occlusion', s: { loc: 2, locQ: 2, locC: 2, gaze: 1, face: 2, armL: 3, armR: 3, legL: 3, legR: 3, ataxia: 0, dysarthria: 2 } },
  lacune: { l: 'Pure motor lacune', s: { face: 1, armR: 2, legR: 2, dysarthria: 1 } },
  sensory: { l: 'Isolated sensory', s: { sensory: 1 } },
};
function heat(score: number, max: number) {
  if (score <= 0) return 'hsl(220 10% 55% / 0.15)';
  const f = Math.min(1, score / Math.max(1, max));
  return `hsl(${Math.round(40 - 40 * f)} 85% ${Math.round(60 - 12 * f)}% / ${0.35 + 0.55 * f})`;
}
function BodyMap({ s }: { s: Scores }) {
  const v = (k: string) => s[k] ?? 0;
  const headMax = Math.max(v('loc') / 3, v('locQ') / 2, v('locC') / 2, v('neglect') / 2);
  const ataxia = v('ataxia');
  return (
    <svg viewBox="0 0 200 250" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Body map of NIHSS deficits; patient faces you, so the patient's right is on the left">
      <text x={100} y={10} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Patient faces you</text>
      <text x={20} y={22} fontSize={8} fill="currentColor" className="text-muted-foreground">R</text>
      <text x={174} y={22} fontSize={8} fill="currentColor" className="text-muted-foreground">L</text>
      <circle cx={100} cy={40} r={24} fill={heat(headMax * 3, 3)} stroke="currentColor" strokeOpacity={0.5} />
      <ellipse cx={90} cy={36} rx={5} ry={3.5} fill={heat(Math.max(v('gaze'), v('visual') * 0.67), 2)} stroke="currentColor" strokeOpacity={0.5} />
      <ellipse cx={110} cy={36} rx={5} ry={3.5} fill={heat(Math.max(v('gaze'), v('visual') * 0.67), 2)} stroke="currentColor" strokeOpacity={0.5} />
      <path d="M88 50 Q100 57 112 50" fill="none" stroke={v('face') ? RED : 'currentColor'} strokeOpacity={v('face') ? 1 : 0.5} strokeWidth={2 + v('face')} />
      <rect x={72} y={66} width={56} height={78} rx={10} fill={heat(v('sensory'), 2)} stroke="currentColor" strokeOpacity={0.5} />
      <rect x={46} y={70} width={22} height={74} rx={10} fill={heat(v('armR'), 4)} stroke="currentColor" strokeOpacity={0.5} />
      <rect x={132} y={70} width={22} height={74} rx={10} fill={heat(v('armL'), 4)} stroke="currentColor" strokeOpacity={0.5} />
      <rect x={74} y={148} width={24} height={88} rx={10} fill={heat(v('legR'), 4)} stroke="currentColor" strokeOpacity={0.5} />
      <rect x={102} y={148} width={24} height={88} rx={10} fill={heat(v('legL'), 4)} stroke="currentColor" strokeOpacity={0.5} />
      {ataxia > 0 && <text x={100} y={246} fontSize={8} textAnchor="middle" fill={VIOLET}>ataxia in {ataxia} limb{ataxia > 1 ? 's' : ''}</text>}
      {(v('language') > 0 || v('dysarthria') > 0) && (
        <g>
          <path d="M126 30 h40 a6 6 0 0 1 6 6 v12 a6 6 0 0 1 -6 6 h-28 l-8 6 v-6 h-4 a6 6 0 0 1 -6 -6 v-12 a6 6 0 0 1 6 -6z" fill={heat(Math.max(v('language'), v('dysarthria')), 3)} stroke="currentColor" strokeOpacity={0.5} />
          <text x={149} y={46} fontSize={7} textAnchor="middle" fill="currentColor">{v('language') > 0 ? 'aphasia' : 'dysarthria'}</text>
        </g>
      )}
    </svg>
  );
}
function NihssTool() {
  const [s, setS] = useState<Scores>(NIHSS_PRESETS.lmca.s);
  const total = S.nihssTotal(s);
  const evtRelevant = total >= 6;
  return (
    <Frame id="nihss" title="NIH Stroke Scale" sub="Score each of the 15 items as you examine. The body map lights the deficits; the line shows the cut points trials and guidelines use." src={['sk-nihss', 'sk-emdocs2026', 'sk-point', 'sk-thales', 'sk-dawn']}>
      <Chips label="Patients" onPick={(k) => setS(k === 'clear' ? {} : NIHSS_PRESETS[k].s)} items={[...Object.entries(NIHSS_PRESETS).map(([v, p]) => ({ v, l: p.l })), { v: 'clear', l: 'Clear' }]} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-[1fr_220px]">
        <div className="min-w-0 space-y-2">
          {S.NIHSS_ITEMS.map((it) => (
            <div key={it.key} className="rounded-xl border p-2">
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm"><span className="font-medium"><span className="mr-1 text-muted-foreground">{it.code}</span>{it.name}</span><span className="tabular-nums text-xs text-muted-foreground">{s[it.key] ?? 0}/{it.options.length - 1}</span></div>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={it.name}>
                {it.options.map((o, k) => (
                  <button key={o} type="button" role="radio" aria-checked={(s[it.key] ?? 0) === k} title={o} onClick={() => setS({ ...s, [it.key]: k })}
                    className={cn('rounded-lg border px-2 py-1 text-left text-xs transition', (s[it.key] ?? 0) === k ? 'border-primary bg-primary/15 font-semibold' : 'hover:bg-muted')}>
                    <span className="tabular-nums font-bold">{k}</span> {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-3 md:sticky md:top-2 md:self-start">
          <BodyMap s={s} />
          <div className="grid grid-cols-2 gap-2"><Stat label="Total NIHSS" value={`${total} / 42`} tone={total >= 6 ? RED : total > 0 ? AMBER : GREEN} /><Stat label="Max possible" value={S.NIHSS_MAX} /></div>
        </div>
      </div>
      <div className="mt-3"><ScoreLine label="NIHSS" min={0} max={42} step={6} value={total} color={total >= 6 ? RED : GREEN} marks={S.NIHSS_MARKS} /></div>
      <Verdict tone={evtRelevant ? 'warn' : total > 0 ? 'info' : 'ok'} title={evtRelevant ? `NIHSS ${total}: in the range where an LVO is worth finding now` : total > 0 ? `NIHSS ${total}: minor deficit` : 'NIHSS 0'}>
        {evtRelevant
          ? <>Every anterior-circulation EVT recommendation needs NIHSS ≥6; get CTA. {total >= 10 ? 'NIHSS ≥10 also meets the basilar EVT and DAWN thresholds.' : ''} Thrombolysis depends on whether the deficit is disabling, not on the number.</>
          : total > 0
            ? <>NIHSS ≤5 is the range of minor-stroke DAPT trials (POINT ≤3, THALES ≤5). If the deficit is disabling (aphasia, hemianopia, can&apos;t walk) it still qualifies for IVT within 4.5 h.</>
            : 'No measurable deficit. NIHSS misses some posterior-circulation signs (gait ataxia, vertigo); examine gait.'}
      </Verdict>
    </Frame>
  );
}

/* ───────────── Thrombolysis eligibility walker */
type Anticoag = 'none' | 'warfarin' | 'doac48' | 'doacOld' | 'lmwh';
function LysisCheck() {
  const [hours, setHours] = useState(2);
  const [unknown, setUnknown] = useState(false);
  const [mismatch, setMismatch] = useState<'none' | 'dwiflair' | 'perfusion'>('none');
  const [ich, setIch] = useState(false);
  const [bigHypo, setBigHypo] = useState(false);
  const [sbp, setSbp] = useState(172);
  const [dbp, setDbp] = useState(94);
  const [glucose, setGlucose] = useState(130);
  const [ac, setAc] = useState<Anticoag>('none');
  const [inr, setInr] = useState(1.1);
  const [plt, setPlt] = useState(220);
  const [disabling, setDisabling] = useState(true);
  const [kg, setKg] = useState(80);
  const [hx, setHx] = useState<Record<string, boolean>>({});
  const H = [
    { k: 'stroke3', l: 'Ischemic stroke or severe head trauma within 3 months' },
    { k: 'priorIch', l: 'Any prior intracranial hemorrhage' },
    { k: 'surg3', l: 'Intracranial or spinal surgery within 3 months' },
    { k: 'gi21', l: 'GI bleeding or structural GI cancer within 21 days' },
    { k: 'puncture', l: 'Arterial puncture at a noncompressible site within 7 days' },
    { k: 'endo', l: 'Infective endocarditis or aortic arch dissection' },
    { k: 'tumor', l: 'Intra-axial intracranial tumor' },
  ];
  const stops: string[] = [];
  const fixes: string[] = [];
  if (ich) stops.push('Hemorrhage on CT.');
  if (bigHypo) stops.push('Clear hypodensity over more than one-third of the MCA territory.');
  H.forEach((h) => { if (hx[h.k]) stops.push(h.l + '.'); });
  if (ac === 'warfarin' && inr > 1.7) stops.push(`Warfarin with INR ${inr.toFixed(1)} (>1.7).`);
  if (ac === 'doac48') stops.push('DOAC within 48 h with anticoagulant effect on testing (consider EVT if LVO).');
  if (ac === 'lmwh') stops.push('Treatment-dose LMWH within 24 h.');
  if (plt < 100) stops.push(`Platelets ${plt},000/µL (<100,000).`);
  if (sbp > 185 || dbp > 110) fixes.push(`BP ${sbp}/${dbp} mmHg: lower to <185/110 before the bolus; if it cannot be lowered, do not lyse.`);
  if (glucose < 60) fixes.push(`Glucose ${glucose} mg/dL: treat hypoglycemia and re-examine; it can mimic stroke.`);
  if (!disabling) stops.push('Nondisabling deficit: DAPT instead (PRISMS, ARAMIS).');
  const onsetKnown = !unknown;
  let window: { tone: Tone; title: string; body: string };
  if (onsetKnown && hours <= 4.5) window = { tone: 'ok', title: `Inside 4.5 h (${hours} h)`, body: 'Standard window: no advanced imaging needed before the bolus.' };
  else if ((unknown || hours <= 9) && mismatch !== 'none') window = { tone: 'ok', title: unknown ? 'Unknown onset with tissue mismatch' : `4.5-9 h with perfusion mismatch (${hours} h)`, body: mismatch === 'dwiflair' ? 'DWI lesion without FLAIR change: WAKE-UP selection (COR 2a).' : 'Salvageable penumbra on automated perfusion imaging within 9 h (or within 9 h of the sleep midpoint): EXTEND selection (COR 2a).' };
  else if (unknown || hours <= 9) window = { tone: 'warn', title: unknown ? 'Unknown onset: tissue imaging needed' : `${hours} h: beyond 4.5 h`, body: 'Get MRI (DWI-FLAIR) or perfusion imaging. Without a mismatch, no IVT; look for an LVO for EVT.' };
  else window = { tone: 'stop', title: `${hours} h: beyond the IVT windows`, body: 'IVT only if LVO with salvageable penumbra and EVT is not possible (up to 24 h). Otherwise go to EVT selection.' };
  const windowOk = window.tone === 'ok';
  const eligible = windowOk && stops.length === 0;
  const tpa = S.alteplaseDose(kg);
  const tnk = S.tenecteplaseDose(kg);
  const tier = S.tenecteplaseLabelTier(kg);
  return (
    <Frame id="lysis-check" title="Thrombolysis eligibility" sub="Set time, imaging, BP, labs and history. The verdict lists each exclusion that fired; the dose panel caps both drugs." src={['sk-emdocs2026', 'sk-uic2026', 'sk-msd-ivt', 'sk-extend', 'sk-wakeup', 'sk-tnk-label', 'sk-tpa-label']}>
      <Chips label="Patients" onPick={(k) => {
        const base = () => { setUnknown(false); setMismatch('none'); setIch(false); setBigHypo(false); setSbp(168); setDbp(90); setGlucose(128); setAc('none'); setInr(1.0); setPlt(230); setDisabling(true); setHx({}); };
        base();
        if (k === 'wake') { setUnknown(true); setHours(8); setMismatch('dwiflair'); }
        if (k === 'doac') { setHours(1.5); setAc('doac48'); }
        if (k === 'bp') { setHours(2.5); setSbp(204); setDbp(112); }
        if (k === 'mild') { setHours(1); setDisabling(false); }
        if (k === 'clean') setHours(2);
      }} items={[{ v: 'clean', l: 'Clean 2 h' }, { v: 'wake', l: 'Wake-up, DWI-FLAIR mismatch' }, { v: 'doac', l: 'Apixaban this morning' }, { v: 'bp', l: 'BP 204/112' }, { v: 'mild', l: 'Isolated numbness' }]} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="space-y-3">
          <Toggle label="Onset unknown (wake-up or unwitnessed)" on={unknown} onChange={setUnknown} />
          {!unknown && <Slider label="Time from last known well" value={hours} min={0} max={24} step={0.5} unit=" h" onChange={setHours} />}
          {(unknown || hours > 4.5) && <Segmented label="Tissue imaging" value={mismatch} onChange={setMismatch} options={[{ v: 'none', l: 'None / no mismatch' }, { v: 'dwiflair', l: 'DWI-FLAIR mismatch' }, { v: 'perfusion', l: 'Perfusion mismatch' }]} />}
          <Item label="Hemorrhage on CT" tag={ich ? 'stop' : 'no'} on={ich} onChange={setIch} danger />
          <Item label="Hypodensity >1/3 MCA territory" tag={bigHypo ? 'stop' : 'no'} on={bigHypo} onChange={setBigHypo} danger />
          <Toggle label="Deficit is disabling" hint="e.g. aphasia, hemianopia, weakness that stops walking" on={disabling} onChange={setDisabling} />
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2"><Slider label="Systolic" value={sbp} min={90} max={240} unit=" mmHg" onChange={setSbp} /><Slider label="Diastolic" value={dbp} min={40} max={140} unit=" mmHg" onChange={setDbp} /></div>
          <Slider label="Glucose" value={glucose} min={30} max={450} step={5} unit=" mg/dL" onChange={setGlucose} />
          <Slider label="Platelets" value={plt} min={20} max={450} step={5} unit=",000/µL" onChange={setPlt} />
          <Segmented label="Anticoagulant" value={ac} onChange={setAc} options={[{ v: 'none', l: 'None' }, { v: 'warfarin', l: 'Warfarin' }, { v: 'doac48', l: 'DOAC <48 h' }, { v: 'doacOld', l: 'DOAC >48 h' }, { v: 'lmwh', l: 'LMWH full dose <24 h' }]} />
          {ac === 'warfarin' && <Slider label="INR" value={inr} min={0.8} max={4} step={0.1} onChange={setInr} />}
        </div>
      </div>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {H.map((h) => <Item key={h.k} label={h.l} tag={hx[h.k] ? 'stop' : 'no'} on={!!hx[h.k]} onChange={(v) => setHx({ ...hx, [h.k]: v })} danger />)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Verdict tone={window.tone} title={window.title}>{window.body}</Verdict>
        <Verdict tone={eligible ? (fixes.length ? 'warn' : 'ok') : 'stop'} title={eligible ? (fixes.length ? 'Eligible once corrected' : 'Eligible: give thrombolysis now') : 'Not eligible for IV thrombolysis'}>
          {stops.length > 0 && <Bullets items={stops} />}
          {fixes.length > 0 && <Bullets items={fixes} />}
          {eligible && !fixes.length && 'No exclusion fired. Start without waiting for CTA; if an LVO is found, go straight on to EVT.'}
          {!windowOk && stops.length === 0 && 'The time window, not a contraindication, is the barrier.'}
        </Verdict>
      </div>
      <div className="mt-3 rounded-xl border p-3">
        <Slider label="Weight" value={kg} min={30} max={160} unit=" kg" onChange={setKg} />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <Stat label="Tenecteplase 0.25 mg/kg" value={`${fmt(tnk.mg, 1)} mg`} tone={tnk.capped ? AMBER : undefined} />
          <Stat label="Alteplase total 0.9 mg/kg" value={`${fmt(tpa.total, 1)} mg`} tone={tpa.capped ? AMBER : undefined} />
          <Stat label="Alteplase bolus / infusion" value={`${fmt(tpa.bolus, 1)} / ${fmt(tpa.infusion, 1)} mg`} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
          Tenecteplase: single IV push, cap 25 mg{tnk.capped ? ' (cap reached)' : ''}; FDA label tier {tier.tier} = {tier.mg} mg. Alteplase: 10% bolus over 1 min, rest over 60 min, cap 90 mg{tpa.capped ? ' (cap reached)' : ''}. After lysis keep BP &lt;180/105 mmHg for 24 h.
        </p>
      </div>
    </Frame>
  );
}

/* ───────────── ASPECTS on two axial levels */
const sector = (cx: number, cy: number, r1: number, r2: number, a0: number, a1: number) => {
  const p = (r: number, a: number) => `${(cx + r * Math.cos((a * Math.PI) / 180)).toFixed(1)},${(cy - r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`;
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M${p(r2, a0)} A${r2},${r2} 0 ${large} 0 ${p(r2, a1)} L${p(r1, a1)} A${r1},${r1} 0 ${large} 1 ${p(r1, a0)}Z`;
};
const lab = (cx: number, cy: number, r: number, a: number) => ({ x: cx + r * Math.cos((a * Math.PI) / 180), y: cy - r * Math.sin((a * Math.PI) / 180) });
/* Angles in degrees, counter-clockwise from the right; 90 = anterior (top). Image left = patient right. Pass a0 < a1. */
const CORTEX: Record<string, [number, number]> = { M1: [150, 122], M2: [195, 150], M3: [235, 195], M4: [150, 122], M5: [195, 150], M6: [235, 195] };
function AspectsSlice({ level, marked, toggle }: { level: 'ganglionic' | 'supraganglionic'; marked: string[]; toggle: (id: string) => void }) {
  const cx = 110, cy = 105, R = 92;
  const on = (id: string) => marked.includes(id);
  const fill = (id: string) => (on(id) ? 'hsl(352 75% 52% / 0.55)' : 'hsl(215 75% 55% / 0.12)');
  const ids = level === 'ganglionic' ? ['M1', 'M2', 'M3'] : ['M4', 'M5', 'M6'];
  const keyH = (id: string) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(id); } };
  const hit = (id: string, name: string) => ({ role: 'button', tabIndex: 0, 'aria-pressed': on(id), 'aria-label': `${id} ${name}`, onClick: () => toggle(id), onKeyDown: keyH(id), className: 'cursor-pointer outline-none focus-visible:stroke-[3]' });
  return (
    <svg viewBox="0 0 220 220" className="h-auto w-full" role="group" aria-label={`ASPECTS ${level} level`}>
      <text x={110} y={9} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{level === 'ganglionic' ? 'Ganglionic level' : 'Supraganglionic level'} · anterior up</text>
      <ellipse cx={cx} cy={cy + 6} rx={R + 4} ry={R + 4} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.5} />
      <line x1={cx} y1={cy - R + 2} x2={cx} y2={cy + R + 8} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="3 3" />
      {/* ACA and PCA (not scored) */}
      <path d={sector(cx, cy + 6, 40, R, 95, 122)} fill="hsl(220 10% 55% / 0.08)" stroke="currentColor" strokeOpacity={0.25} />
      <path d={sector(cx, cy + 6, 40, R, 235, 265)} fill="hsl(220 10% 55% / 0.08)" stroke="currentColor" strokeOpacity={0.25} />
      <text {...lab(cx, cy + 6, 70, 108)} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">ACA</text>
      <text {...lab(cx, cy + 6, 70, 252)} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">PCA</text>
      {ids.map((id) => {
        const [a0, a1] = CORTEX[id];
        const reg = S.ASPECTS_REGIONS.find((r) => r.id === id)!;
        const p = lab(cx, cy + 6, 74, (a0 + a1) / 2);
        return (
          <g key={id} {...hit(id, reg.name)}>
            <path d={sector(cx, cy + 6, level === 'ganglionic' ? 60 : 40, R, a1, a0)} fill={fill(id)} stroke="currentColor" strokeOpacity={0.6} />
            <text x={p.x} y={p.y + 3} fontSize={10} fontWeight={700} textAnchor="middle" fill="currentColor">{id}</text>
          </g>
        );
      })}
      {level === 'ganglionic' && (
        <>
          <g {...hit('I', 'Insular ribbon')}><path d={sector(cx, cy + 6, 52, 60, 150, 205)} fill={fill('I')} stroke="currentColor" strokeOpacity={0.6} /><text {...lab(cx, cy + 6, 56, 178)} dy={3} fontSize={8} fontWeight={700} textAnchor="middle" fill="currentColor">I</text></g>
          <g {...hit('L', 'Lentiform nucleus')}><ellipse cx={cx - 33} cy={cy + 8} rx={11} ry={20} fill={fill('L')} stroke="currentColor" strokeOpacity={0.6} /><text x={cx - 33} y={cy + 11} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor">L</text></g>
          <g {...hit('IC', 'Internal capsule')}><path d={`M${cx - 18},${cy - 14} L${cx - 13},${cy - 12} L${cx - 15},${cy + 6} L${cx - 13},${cy + 26} L${cx - 18},${cy + 28} L${cx - 21},${cy + 6}Z`} fill={fill('IC')} stroke="currentColor" strokeOpacity={0.6} /><text x={cx - 17} y={cy + 44} fontSize={8} fontWeight={700} textAnchor="middle" fill="currentColor">IC</text></g>
          <g {...hit('C', 'Caudate')}><ellipse cx={cx - 12} cy={cy - 22} rx={7} ry={10} fill={fill('C')} stroke="currentColor" strokeOpacity={0.6} /><text x={cx - 12} y={cy - 19} fontSize={8} fontWeight={700} textAnchor="middle" fill="currentColor">C</text></g>
          <path d={`M${cx - 4},${cy - 32} Q${cx - 8},${cy - 18} ${cx - 3},${cy - 6}`} fill="none" stroke="currentColor" strokeOpacity={0.4} />
        </>
      )}
      <text x={20} y={214} fontSize={8} fill="currentColor" className="text-muted-foreground">Patient right</text>
      <text x={200} y={214} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">left (unscored side)</text>
    </svg>
  );
}
function AspectsTool() {
  const [marked, setMarked] = useState<string[]>(['I', 'M2', 'L']);
  const toggle = (id: string) => setMarked((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const score = S.aspects(marked);
  const tone: Tone = score >= 6 ? 'ok' : score >= 3 ? 'warn' : 'stop';
  return (
    <Frame id="aspects" title="ASPECTS: score the early CT" sub="Tap each MCA region that looks hypodense or swollen. Start at 10 and subtract one per region. Right hemisphere shown on the image left (radiological convention)." src={['sk-barber2000', 'sk-emdocs2026', 'sk-aha2026-resp']}>
      <Chips label="Scans" onPick={(k) => setMarked(k === 'normal' ? [] : k === 'small' ? ['I', 'M2', 'L'] : k === 'large' ? ['I', 'L', 'IC', 'M2', 'M3', 'M5'] : ['C', 'L', 'IC', 'I', 'M1', 'M2', 'M3', 'M4', 'M5'])} items={[{ v: 'normal', l: 'Normal' }, { v: 'small', l: 'Insula and lentiform' }, { v: 'large', l: 'Large core' }, { v: 'massive', l: 'Near-total MCA' }]} />
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        <AspectsSlice level="ganglionic" marked={marked} toggle={toggle} />
        <AspectsSlice level="supraganglionic" marked={marked} toggle={toggle} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1 text-xs">
        {S.ASPECTS_REGIONS.map((r) => <span key={r.id} className={cn('rounded-md border px-1.5 py-0.5', marked.includes(r.id) ? 'border-rose-500 bg-rose-500/10' : 'text-muted-foreground')}>{r.id}: {r.name}</span>)}
      </div>
      <div className="mt-3"><ScoreLine label="ASPECTS" min={0} max={10} value={score} color={tone === 'ok' ? GREEN : tone === 'warn' ? AMBER : RED} marks={[{ at: 6, text: '≥6' }, { at: 3, text: '3-5 large core' }, { at: 2, text: '0-2' }]} /></div>
      <Verdict tone={tone} title={`ASPECTS ${score}`}>
        {score >= 6 && 'Small to moderate core. Anterior LVO with NIHSS ≥6 and mRS 0-1: EVT COR 1 at 0-6 h and at 6-24 h (DAWN/DEFUSE 3 population).'}
        {score >= 3 && score <= 5 && 'Large core. EVT is COR 1 at 0-6 h, and at 6-24 h if age <80 with no significant mass effect (SELECT2, ANGEL-ASPECT, RESCUE-Japan LIMIT, TENSION).'}
        {score <= 2 && 'Very large core. EVT is reasonable (COR 2a) only at 0-6 h with age <80, NIHSS ≥6, mRS 0-1 and no significant mass effect.'}
        {' '}ASPECTS ≤7 predicted poor recovery after alteplase in the 2000 derivation.
      </Verdict>
    </Frame>
  );
}

/* ───────────── CT perfusion core and penumbra */
function CtpMismatch() {
  const [core, setCore] = useState(23);
  const [tmax, setTmax] = useState(128);
  const [age, setAge] = useState(59);
  const [nihss, setNihss] = useState(23);
  const m = S.mismatch(core, tmax);
  const dawn = S.dawnGroup(age, nihss, m.core);
  const rOf = (ml: number) => 8 + Math.sqrt(Math.max(0, ml)) * 4.2;
  const rp = Math.min(86, rOf(m.tmax)), rc = Math.min(rp, rOf(m.core));
  const checks: [string, boolean][] = [['Core <70 mL', m.core < 70], ['Ratio Tmax/core ≥1.8', m.ratio >= 1.8], ['Mismatch ≥15 mL', m.vol >= 15]];
  return (
    <Frame id="ctp-mismatch" title="CT perfusion: core, penumbra, mismatch" sub="Core = rCBF <30%; hypoperfused tissue = Tmax >6 s. Slide the volumes and see whether DEFUSE 3 and DAWN would have enrolled the patient." src={['sk-defuse3', 'sk-dawn', 'sk-extend', 'sk-aha2026-resp']}>
      <Chips label="Scans" onPick={(k) => {
        if (k === 'fig') { setCore(23); setTmax(128); setAge(59); setNihss(23); }
        if (k === 'big') { setCore(85); setTmax(150); setAge(70); setNihss(20); }
        if (k === 'none') { setCore(40); setTmax(55); setAge(75); setNihss(12); }
        if (k === 'old') { setCore(15); setTmax(90); setAge(84); setNihss(14); }
      }} items={[{ v: 'fig', l: 'DEFUSE 3 figure patient' }, { v: 'big', l: 'Large core' }, { v: 'none', l: 'Little mismatch' }, { v: 'old', l: 'Age 84' }]} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <svg viewBox="0 0 220 210" className="h-auto w-full" role="img" aria-label={`Core ${m.core} mL inside a Tmax >6 s region of ${m.tmax} mL`}>
          <ellipse cx={110} cy={108} rx={98} ry={96} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} />
          <line x1={110} y1={14} x2={110} y2={202} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" />
          <circle cx={62} cy={108} r={rp} fill="hsl(150 60% 40% / 0.35)" stroke={GREEN} />
          <circle cx={62 - (rp - rc) * 0.35} cy={108} r={rc} fill="hsl(352 75% 52% / 0.7)" stroke={RED} />
          <text x={62} y={108 - rp - 4} fontSize={9} textAnchor="middle" fill={GREEN}>Tmax &gt;6 s {m.tmax} mL</text>
          <text x={62 - (rp - rc) * 0.35} y={111} fontSize={9} fontWeight={700} textAnchor="middle" fill="white">core {m.core}</text>
          <text x={160} y={200} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">penumbra = green ring</text>
        </svg>
        <div className="space-y-3">
          <Slider label="Core (rCBF <30%)" value={core} min={0} max={160} unit=" mL" onChange={setCore} accent={RED} />
          <Slider label="Tmax >6 s volume" value={tmax} min={0} max={300} unit=" mL" onChange={setTmax} accent={GREEN} hint="cannot be smaller than the core" />
          <div className="grid grid-cols-2 gap-2"><Slider label="Age" value={age} min={18} max={100} unit=" y" onChange={setAge} /><Slider label="NIHSS" value={nihss} min={0} max={42} onChange={setNihss} /></div>
          <div className="grid grid-cols-2 gap-2"><Stat label="Mismatch volume" value={`${fmt(m.vol)} mL`} /><Stat label="Mismatch ratio" value={m.core > 0 ? fmt(m.ratio, 2) : 'core 0'} /></div>
        </div>
      </div>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-3">
        {checks.map(([l, ok]) => <div key={l} className={cn('rounded-xl border px-3 py-2 text-sm', ok ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-rose-500/50 bg-rose-500/10')}>{ok ? '✓' : '✗'} {l}</div>)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Verdict tone={m.defuse3 ? 'ok' : 'warn'} title={m.defuse3 ? 'Meets DEFUSE 3 imaging criteria (6-16 h)' : 'Fails DEFUSE 3 imaging criteria'}>{m.defuse3 ? 'Salvageable tissue: the trial population with mRS 0-2 45% vs 17%.' : 'One or more criteria failed (see above). Under the 2026 guideline, NCCT ASPECTS ≥6 still selects for EVT at 6-24 h; large cores have their own criteria.'}</Verdict>
        <Verdict tone={dawn ? 'ok' : 'info'} title={dawn ? `DAWN group ${dawn}` : 'Outside DAWN clinical-core mismatch'}>{dawn === 'A' ? 'Age ≥80, NIHSS ≥10, core <21 mL.' : dawn === 'B' ? 'Age <80, NIHSS ≥10, core <31 mL.' : dawn === 'C' ? 'Age <80, NIHSS ≥20, core 31-<51 mL.' : 'DAWN needed NIHSS ≥10 and a small core for age (≥80: <21 mL; <80: <31 mL, or <51 mL if NIHSS ≥20).'}</Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── EVT selection grid */
function EvtSelect() {
  const [site, setSite] = useState<S.EvtSite>('icaM1');
  const [hours, setHours] = useState(9);
  const [nihss, setNihss] = useState(16);
  const [asp, setAsp] = useState(7);
  const [pc, setPc] = useState(8);
  const [mrs, setMrs] = useState('0');
  const [age, setAge] = useState(72);
  const [mass, setMass] = useState(false);
  const input = { hours, aspects: asp, nihss, site, mrs: Number(mrs), age, massEffect: mass, pcAspects: pc };
  const r = S.evtRecommend(input);
  const col = (c: S.EvtOut['cls']) => (c === '1' ? GREEN : c === '2a' ? TEAL : c === 'no' ? RED : GRAY);
  const times = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
  const W = 340, H = 190, L = 34, B = 26, cw = (W - L - 6) / 12, ch = (H - B - 8) / 11;
  return (
    <Frame id="evt-select" title="Thrombectomy selection (2026 AHA/ASA)" sub="Set the patient. The grid colors every time-by-ASPECTS cell for this NIHSS, prestroke mRS, age and mass effect; the dot is your patient." src={['sk-emdocs2026', 'sk-aha2026-resp', 'sk-dawn', 'sk-defuse3', 'sk-angel', 'sk-attention', 'sk-baoche', 'sk-escapemevo', 'sk-distal']}>
      <Segmented label="Occlusion" value={site} onChange={setSite} options={[{ v: 'icaM1', l: 'ICA or M1' }, { v: 'basilar', l: 'Basilar' }, { v: 'mevo', l: 'M2-M4, ACA or PCA branch' }]} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Time from last known well" value={hours} min={0} max={30} step={0.5} unit=" h" onChange={setHours} />
          <Slider label="NIHSS" value={nihss} min={0} max={42} onChange={setNihss} />
          {site === 'basilar' ? <Slider label="PC-ASPECTS" value={pc} min={0} max={10} onChange={setPc} /> : <Slider label="ASPECTS" value={asp} min={0} max={10} onChange={setAsp} />}
        </div>
        <div className="space-y-3">
          <Segmented label="Prestroke mRS" value={mrs} onChange={setMrs} options={['0', '1', '2', '3', '4'].map((v) => ({ v, l: v }))} />
          <Slider label="Age" value={age} min={18} max={100} unit=" y" onChange={setAge} />
          <Toggle label="Significant mass effect on CT" on={mass} onChange={setMass} />
        </div>
      </div>
      {site === 'icaM1' && (
        <div className="mt-3 overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[300px]" role="img" aria-label="Recommendation class by time and ASPECTS">
            {times.map((t, i) => Array.from({ length: 11 }, (_, a) => {
              const c = S.evtRecommend({ ...input, hours: t, aspects: a }).cls;
              return <rect key={`${t}-${a}`} x={L + i * cw} y={8 + (10 - a) * ch} width={cw - 1} height={ch - 1} fill={col(c)} fillOpacity={c === 'none' ? 0.15 : 0.55} />;
            }))}
            {Array.from({ length: 11 }, (_, a) => <text key={`a${a}`} x={L - 4} y={8 + (10 - a) * ch + ch * 0.7} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">{a}</text>)}
            {[0, 6, 12, 18, 24].map((t) => <text key={`h${t}`} x={L + (t / 2) * cw} y={H - B + 12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t} h</text>)}
            <line x1={L + 3 * cw} x2={L + 3 * cw} y1={6} y2={H - B} stroke="currentColor" strokeOpacity={0.6} strokeDasharray="3 2" />
            <text x={10} y={H / 2} fontSize={8} fill="currentColor" className="text-muted-foreground" transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle">ASPECTS</text>
            {hours <= 24 && <circle cx={L + Math.min(11.99, hours / 2) * cw} cy={8 + (10 - asp) * ch + ch / 2} r={6} fill="none" stroke="currentColor" strokeWidth={2.5} />}
          </svg>
          <div className="flex flex-wrap gap-3 text-xs"><span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: GREEN }} />COR 1</span><span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: TEAL }} />COR 2a</span><span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm opacity-40" style={{ background: GRAY }} />no recommendation</span></div>
        </div>
      )}
      <div className="mt-3">
        <Verdict tone={r.cls === '1' ? 'ok' : r.cls === '2a' ? 'info' : r.cls === 'no' ? 'stop' : 'warn'} title={r.title}>
          {r.why}{r.trials.length > 0 && <span className="mt-1 block text-xs">Evidence: {r.trials.join(', ')}.</span>}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── Stroke clock: door-to-needle order + neuron counter */
const DTN_STEPS = [
  { label: 'Prehospital alert', detail: 'EMS notes last known well, checks glucose, and pre-notifies; suspected LVO goes to an EVT-capable center if transfer would be slow.' },
  { label: 'Arrival and rapid triage', detail: 'Stroke team meets the patient; weight, IV access, bloods drawn but not awaited.' },
  { label: 'NIHSS', detail: 'Quantifies the deficit and asks: is it disabling?' },
  { label: 'Non-contrast CT', detail: 'Within 25 min of arrival: rules out hemorrhage, gives ASPECTS.' },
  { label: 'BP below 185/110 and decision', detail: 'Treat BP, confirm no exclusion, consent discussion.' },
  { label: 'Thrombolytic bolus', detail: 'Tenecteplase push or alteplase bolus; door-to-needle tracked as a quality metric.' },
  { label: 'CTA read', detail: 'Do not hold the bolus for it; LVO triggers the angiography team.' },
  { label: 'Groin puncture', detail: 'Door-to-puncture tracked at EVT-capable centers (COR 1).' },
];
function BrainCounter() {
  const { ms, playing, setPlaying, reset } = useClock();
  const [speed, setSpeed] = useState<'real' | 'fast'>('fast');
  const minutes = speed === 'fast' ? ms / 1000 : ms / 60000;
  const loss = S.brainLoss(minutes);
  return (
    <div className="mt-4 rounded-xl border p-3" aria-live="off">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">Untreated large-vessel stroke, minute by minute</div>
        <div className="flex items-center gap-2">
          <Segmented value={speed} onChange={setSpeed} options={[{ v: 'fast', l: '1 s = 1 min' }, { v: 'real', l: 'Real time' }]} />
          <Button variant="outline" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause counter' : 'Start counter'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
          <Button variant="ghost" onClick={reset} aria-label="Reset counter"><RotateCcw className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Minutes" value={fmt(minutes, 0)} />
        <Stat label="Neurons lost" value={big(loss.neurons)} tone={RED} />
        <Stat label="Synapses lost" value={big(loss.synapses)} />
        <Stat label="Myelinated fiber" value={`${fmt(loss.km, 0)} km`} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Saver 2006: 1.9 million neurons, 14 billion synapses and 12 km of myelinated fiber per minute; each hour ages the brain about 3.6 years (now {fmt(loss.years, 1)} years).</p>
    </div>
  );
}
function StrokeClock() {
  return (
    <div className="space-y-0">
      <Order id="stroke-clock" title="Stroke clock: door to needle to groin" sub="Tap the steps in the order they should happen. Everything runs in parallel where it can; nothing waits for CTA before the bolus." src={['sk-aha2026-news', 'sk-emdocs2026', 'sk-saver2006']} steps={DTN_STEPS} seed={11} />
      <BrainCounter />
    </div>
  );
}

/* ═════════════════════════ Topic 2: stroke syndromes */

/* ───────────── Vascular territory map */
type Terr = 'aca' | 'mcaSup' | 'mcaInf' | 'pca' | 'thal' | 'lsa' | 'acha' | 'ws';
const TERR: Record<Terr, { name: string; color: string; both: string[]; dom: string[]; nondom: string[] }> = {
  aca: { name: 'Anterior cerebral artery', color: BLUE, both: ['Contralateral leg-predominant weakness and sensory loss', 'Urinary incontinence', 'Abulia (apathy), poor judgment', 'Grasp reflex, gait apraxia'], dom: [], nondom: [] },
  mcaSup: { name: 'MCA superior division (frontal and parietal)', color: RED, both: ['Contralateral face and arm weakness worse than leg', 'Contralateral sensory loss', 'Gaze deviation toward the lesion'], dom: ['Nonfluent (Broca-type) aphasia'], nondom: ['Hemispatial neglect, anosognosia'] },
  mcaInf: { name: 'MCA inferior division (temporal and inferior parietal)', color: 'hsl(12 80% 55%)', both: ['Contralateral homonymous hemianopia or superior quadrantanopia', 'Little or no weakness'], dom: ['Fluent (Wernicke-type) aphasia; may be mistaken for confusion'], nondom: ['Neglect, constructional apraxia, agitated confusion'] },
  pca: { name: 'Posterior cerebral artery (occipital and inferior temporal)', color: VIOLET, both: ['Contralateral homonymous hemianopia, often macular sparing', 'Memory loss (medial temporal)'], dom: ['Alexia without agraphia (with splenium)'], nondom: ['Left visual neglect'] },
  thal: { name: 'Thalamic perforators (from PCA and P1)', color: 'hsl(290 55% 55%)', both: ['Contralateral sensory loss (pure sensory lacune)', 'Later thalamic pain (Dejerine-Roussy)', 'Paramedian bilateral: hypersomnolence, vertical gaze palsy, memory loss'], dom: [], nondom: [] },
  lsa: { name: 'Lenticulostriate arteries (from M1)', color: AMBER, both: ['Pure motor hemiparesis: face = arm = leg', 'No aphasia, neglect or field defect', 'Lacune from small-vessel disease'], dom: [], nondom: [] },
  acha: { name: 'Anterior choroidal artery (from ICA)', color: TEAL, both: ['Contralateral hemiparesis (posterior limb of internal capsule)', 'Contralateral hemisensory loss', 'Contralateral hemianopia (optic tract or lateral geniculate)', 'No cortical signs'], dom: [], nondom: [] },
  ws: { name: 'Watershed (ACA-MCA border zone)', color: GRAY, both: ['Proximal arm and hip weakness, hands and face spared ("man in a barrel" when bilateral)', 'After hypotension or with severe carotid stenosis'], dom: ['Transcortical aphasia (repetition spared)'], nondom: [] },
};
const QUIZ: { d: string; a: Terr }[] = [
  { d: 'Right leg weakness, incontinence, grasp reflex', a: 'aca' },
  { d: 'Fluent nonsense speech, right upper quadrantanopia, no weakness', a: 'mcaInf' },
  { d: 'Left face and arm weakness, eyes deviated to the right, denies any problem', a: 'mcaSup' },
  { d: 'Equal weakness of right face, arm and leg; speech and vision normal', a: 'lsa' },
  { d: 'Cannot read but can write; right homonymous hemianopia', a: 'pca' },
  { d: 'Hemiparesis, hemisensory loss and hemianopia on one side; no aphasia or neglect', a: 'acha' },
  { d: 'Numbness of the whole left side of the body and face, nothing else', a: 'thal' },
];
function TerritoryMap() {
  const [view, setView] = useState<'lateral' | 'medial' | 'axial'>('lateral');
  const [hemi, setHemi] = useState<'dom' | 'nondom'>('dom');
  const [sel, setSel] = useState<Terr>('mcaSup');
  const [mode, setMode] = useState<'explore' | 'quiz'>('explore');
  const [qi, setQi] = useState(0);
  const [ans, setAns] = useState<Terr | null>(null);
  const [right, setRight] = useState(0);
  const pick = (t: Terr) => {
    if (mode === 'explore') { setSel(t); return; }
    if (ans) return;
    setAns(t); if (t === QUIZ[qi].a) setRight((r) => r + 1);
  };
  const region = (t: Terr, d: string, extra?: { dashed?: boolean }) => (
    <path key={t + d.slice(0, 12)} d={d} fill={TERR[t].color} fillOpacity={(mode === 'explore' ? sel === t : ans === t) ? 0.75 : 0.32}
      stroke={extra?.dashed ? 'currentColor' : TERR[t].color} strokeDasharray={extra?.dashed ? '4 3' : undefined} strokeWidth={(mode === 'explore' ? sel === t : ans === t) ? 2.5 : 1}
      role="button" tabIndex={0} aria-label={TERR[t].name} className="cursor-pointer outline-none"
      onClick={() => pick(t)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(t); } }} />
  );
  const T = TERR[sel];
  const deficits = [...T.both, ...(hemi === 'dom' ? T.dom : T.nondom)];
  return (
    <Frame id="territory-map" title="Vascular territory map" sub="Tap a territory to see its deficits for the dominant (usually left) or nondominant hemisphere. Quiz mode reverses it: read the deficits, tap the territory." src={['sk-msd-syndromes', 'sk-bs-table', 'sk-fisher1982']}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Segmented label="View" value={view} onChange={setView} options={[{ v: 'lateral', l: 'Lateral' }, { v: 'medial', l: 'Medial' }, { v: 'axial', l: 'Axial' }]} />
        <Segmented label="Hemisphere" value={hemi} onChange={setHemi} options={[{ v: 'dom', l: 'Dominant' }, { v: 'nondom', l: 'Nondominant' }]} />
        <Segmented label="Mode" value={mode} onChange={(m) => { setMode(m); setAns(null); }} options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz' }]} />
      </div>
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-[1.2fr_1fr]">
        <svg viewBox="0 0 300 210" className="h-auto w-full" role="group" aria-label={`${view} brain territories`}>
          {view === 'lateral' && (
            <g>
              <text x={150} y={12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Lateral surface · front to the left</text>
              {region('mcaSup', 'M84,72 C120,46 180,42 222,54 L236,82 C224,96 200,100 172,104 C140,108 110,112 70,118 C56,104 62,84 84,72Z')}
              {region('mcaInf', 'M70,118 C110,112 140,108 172,104 C200,100 224,96 236,82 C248,118 230,144 200,150 L190,166 C160,176 128,176 118,168 C86,164 58,144 70,118Z')}
              {region('aca', 'M70,62 C110,30 180,24 232,40 L222,54 C180,42 120,46 84,72Z')}
              {region('pca', 'M242,62 C272,82 282,122 262,152 C242,168 212,172 190,166 L200,150 C230,144 248,118 236,82Z')}
              {region('ws', 'M84,72 C120,46 180,42 222,54 L226,60 C182,50 122,54 90,78Z', { dashed: true })}
              <path d="M70,118 C110,112 140,108 172,104" fill="none" stroke="currentColor" strokeOpacity={0.5} />
              <text x={130} y={84} fontSize={9} fontWeight={700} fill="currentColor">MCA sup.</text>
              <text x={120} y={145} fontSize={9} fontWeight={700} fill="currentColor">MCA inf.</text>
              <text x={150} y={40} fontSize={9} fontWeight={700} fill="currentColor">ACA</text>
              <text x={250} y={124} fontSize={9} fontWeight={700} fill="currentColor">PCA</text>
              <text x={96} y={100} fontSize={7} fill="currentColor" className="text-muted-foreground">Sylvian fissure</text>
            </g>
          )}
          {view === 'medial' && (
            <g>
              <text x={150} y={12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Medial surface · front to the left</text>
              {region('aca', 'M44,112 C40,56 110,24 180,26 C204,28 218,34 226,44 L214,96 C190,92 140,96 100,108 C80,116 64,130 56,146 C48,136 44,124 44,112Z')}
              {region('pca', 'M226,44 C262,62 280,104 268,146 C254,176 210,184 172,174 C150,170 120,170 104,164 L126,136 C160,126 196,118 214,96Z')}
              {region('thal', 'M120,112 C132,104 150,104 158,112 C156,124 140,128 124,124Z')}
              <path d="M88,96 C110,80 170,76 200,90 C190,100 170,96 150,96 C120,96 100,102 92,110Z" fill="none" stroke="currentColor" strokeOpacity={0.55} />
              <text x={110} y={60} fontSize={9} fontWeight={700} fill="currentColor">ACA</text>
              <text x={228} y={130} fontSize={9} fontWeight={700} fill="currentColor">PCA</text>
              <text x={139} y={120} fontSize={7} fontWeight={700} textAnchor="middle" fill="currentColor">thal.</text>
              <text x={150} y={90} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">corpus callosum</text>
            </g>
          )}
          {view === 'axial' && (
            <g>
              <text x={150} y={12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Axial, ganglionic level · anterior up</text>
              <ellipse cx={150} cy={112} rx={100} ry={92} fill="none" stroke="currentColor" strokeOpacity={0.5} />
              {[-1, 1].map((sgn) => (
                <g key={sgn}>
                  {region('aca', sector(150, 112, 30, 92, sgn < 0 ? 90 : 52, sgn < 0 ? 128 : 90))}
                  {region('mcaSup', sgn < 0 ? sector(150, 112, 56, 92, 128, 182) : sector(150, 112, 56, 92, 0, 52))}
                  {region('mcaInf', sgn < 0 ? sector(150, 112, 56, 92, 182, 228) : sector(150, 112, 56, 92, 312, 360))}
                  {region('pca', sgn < 0 ? sector(150, 112, 30, 92, 228, 270) : sector(150, 112, 30, 92, 270, 312))}
                  {region('ws', sgn < 0 ? sector(150, 112, 56, 92, 124, 132) : sector(150, 112, 56, 92, 48, 56), { dashed: true })}
                  {region('lsa', `M${150 + sgn * 22},92 C${150 + sgn * 40},90 ${150 + sgn * 46},116 ${150 + sgn * 34},128 C${150 + sgn * 24},124 ${150 + sgn * 18},108 ${150 + sgn * 22},92Z`)}
                  {region('acha', `M${150 + sgn * 16},118 L${150 + sgn * 26},128 L${150 + sgn * 24},140 L${150 + sgn * 14},132Z`)}
                  {region('thal', `M${150 + sgn * 4},124 C${150 + sgn * 14},120 ${150 + sgn * 16},140 ${150 + sgn * 6},146 C${150 + sgn * 2},140 ${150 + sgn * 2},130 ${150 + sgn * 4},124Z`)}
                </g>
              ))}
              <text x={150} y={42} fontSize={8} fontWeight={700} textAnchor="middle" fill="currentColor">ACA</text>
              <text x={74} y={100} fontSize={8} fontWeight={700} fill="currentColor">MCA</text>
              <text x={150} y={196} fontSize={8} fontWeight={700} textAnchor="middle" fill="currentColor">PCA</text>
              <text x={150} y={84} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">deep: LSA (amber), AChA (teal), thalamus</text>
            </g>
          )}
        </svg>
        <div className="min-w-0" aria-live="polite">
          {mode === 'explore' ? (
            <div className="rounded-xl border p-3">
              <div className="flex items-center gap-2 font-semibold"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: T.color }} />{T.name}</div>
              <div className="mt-1 text-xs text-muted-foreground">{hemi === 'dom' ? 'Dominant (language) hemisphere' : 'Nondominant hemisphere'}</div>
              <Bullets items={deficits} />
            </div>
          ) : qi < QUIZ.length ? (
            <div className="rounded-xl border p-3">
              <div className="text-xs text-muted-foreground">Case {qi + 1} of {QUIZ.length} · {right} right</div>
              <div className="mt-1 font-medium">{QUIZ[qi].d}</div>
              <div className="mt-1 text-sm text-muted-foreground">Tap the territory (any view).</div>
              {ans && (
                <div className="mt-2 text-sm">
                  <b>{ans === QUIZ[qi].a ? 'Right: ' : `It is ${TERR[QUIZ[qi].a].name}: `}</b>{TERR[QUIZ[qi].a].both[0]}.
                  <div className="mt-2"><Button onClick={() => { setQi(qi + 1); setAns(null); }}>Next</Button></div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border p-3 text-center"><div className="font-semibold">{right} / {QUIZ.length} right</div><Button variant="outline" className="mt-2" onClick={() => { setQi(0); setRight(0); setAns(null); }}><RotateCcw className="h-4 w-4" /> Again</Button></div>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Brainstem syndromes */
type Level = 'midbrain' | 'pons' | 'medulla';
interface Struct { id: string; name: string; x: number; y: number; rx: number; ry: number }
const LEVELS: Record<Level, { outline: string; structs: Struct[] }> = {
  midbrain: {
    outline: 'M120,22 C150,22 176,36 182,60 C194,80 200,110 186,140 C176,158 152,160 140,146 C132,136 126,132 120,132 C114,132 108,136 100,146 C88,160 64,158 54,140 C40,110 46,80 58,60 C64,36 90,22 120,22Z',
    structs: [
      { id: 'cn3n', name: 'Oculomotor nucleus', x: 113, y: 54, rx: 5, ry: 5 },
      { id: 'mlf', name: 'MLF', x: 116, y: 66, rx: 3, ry: 3 },
      { id: 'cn3f', name: 'CN III fascicle', x: 104, y: 110, rx: 3, ry: 24 },
      { id: 'red', name: 'Red nucleus', x: 98, y: 88, rx: 11, ry: 10 },
      { id: 'scp', name: 'Superior cerebellar peduncle fibers', x: 108, y: 72, rx: 6, ry: 4 },
      { id: 'ml', name: 'Medial lemniscus', x: 76, y: 98, rx: 9, ry: 5 },
      { id: 'stt', name: 'Spinothalamic tract', x: 64, y: 80, rx: 7, ry: 5 },
      { id: 'ped', name: 'Cerebral peduncle (corticospinal, corticobulbar)', x: 80, y: 132, rx: 22, ry: 11 },
    ],
  },
  pons: {
    outline: 'M120,24 C152,24 178,30 188,46 C204,70 204,120 186,144 C170,164 140,168 120,168 C100,168 70,164 54,144 C36,120 36,70 52,46 C62,30 88,24 120,24Z',
    structs: [
      { id: 'mlf', name: 'MLF', x: 116, y: 44, rx: 3, ry: 3 },
      { id: 'cn6n', name: 'Abducens nucleus and PPRF', x: 108, y: 54, rx: 6, ry: 5 },
      { id: 'cn6f', name: 'CN VI fascicle', x: 104, y: 100, rx: 3, ry: 30 },
      { id: 'cn7', name: 'Facial nucleus and fascicle', x: 86, y: 72, rx: 7, ry: 6 },
      { id: 'cn5', name: 'Trigeminal nuclei', x: 70, y: 60, rx: 7, ry: 6 },
      { id: 'vest', name: 'Vestibular and cochlear nuclei', x: 76, y: 44, rx: 7, ry: 5 },
      { id: 'symp', name: 'Descending sympathetic fibers', x: 80, y: 86, rx: 4, ry: 4 },
      { id: 'stt', name: 'Spinothalamic tract', x: 64, y: 96, rx: 7, ry: 5 },
      { id: 'ml', name: 'Medial lemniscus', x: 104, y: 112, rx: 14, ry: 4 },
      { id: 'mcp', name: 'Middle cerebellar peduncle', x: 54, y: 112, rx: 10, ry: 18 },
      { id: 'basis', name: 'Basis pontis (corticospinal, corticobulbar)', x: 96, y: 140, rx: 22, ry: 14 },
    ],
  },
  medulla: {
    outline: 'M120,26 C146,26 168,34 176,52 C188,76 184,112 168,134 C156,150 140,160 120,160 C100,160 84,150 72,134 C56,112 52,76 64,52 C72,34 94,26 120,26Z',
    structs: [
      { id: 'cn12', name: 'Hypoglossal nucleus and fibers', x: 112, y: 50, rx: 5, ry: 5 },
      { id: 'vest', name: 'Vestibular nuclei', x: 92, y: 44, rx: 8, ry: 5 },
      { id: 'icp', name: 'Inferior cerebellar peduncle', x: 72, y: 54, rx: 8, ry: 7 },
      { id: 'sp5', name: 'Spinal trigeminal nucleus and tract', x: 74, y: 74, rx: 6, ry: 7 },
      { id: 'amb', name: 'Nucleus ambiguus (IX, X)', x: 88, y: 86, rx: 5, ry: 5 },
      { id: 'symp', name: 'Descending sympathetic fibers', x: 82, y: 98, rx: 4, ry: 4 },
      { id: 'stt', name: 'Spinothalamic tract', x: 76, y: 112, rx: 7, ry: 5 },
      { id: 'ml', name: 'Medial lemniscus', x: 110, y: 106, rx: 6, ry: 14 },
      { id: 'pyr', name: 'Pyramid (corticospinal)', x: 106, y: 140, rx: 10, ry: 11 },
    ],
  },
};
const BS: { id: string; name: string; level: Level; artery: string; hit: string[]; bilateral?: boolean; findings: { side: 'ipsi' | 'contra' | 'both'; text: string; from: string }[] }[] = [
  { id: 'weber', name: 'Weber', level: 'midbrain', artery: 'PCA paramedian branches', hit: ['cn3f', 'ped'], findings: [
    { side: 'ipsi', text: 'CN III palsy: ptosis, eye down and out, dilated pupil', from: 'CN III fascicle' },
    { side: 'contra', text: 'Hemiparesis including lower face', from: 'Cerebral peduncle' }] },
  { id: 'benedikt', name: 'Benedikt', level: 'midbrain', artery: 'PCA paramedian branches', hit: ['cn3f', 'red', 'ml'], findings: [
    { side: 'ipsi', text: 'CN III palsy', from: 'CN III fascicle' },
    { side: 'contra', text: 'Tremor, involuntary movements, ataxia', from: 'Red nucleus' },
    { side: 'contra', text: 'Loss of position and vibration sense', from: 'Medial lemniscus' }] },
  { id: 'claude', name: 'Claude', level: 'midbrain', artery: 'PCA paramedian branches', hit: ['cn3f', 'scp', 'red'], findings: [
    { side: 'ipsi', text: 'CN III palsy', from: 'CN III fascicle' },
    { side: 'contra', text: 'Limb ataxia', from: 'Superior cerebellar peduncle fibers (dentatorubral)' }] },
  { id: 'mg', name: 'Millard-Gubler', level: 'pons', artery: 'Basilar paramedian or short circumferential branches', hit: ['cn6f', 'cn7', 'basis'], findings: [
    { side: 'ipsi', text: 'Lateral rectus palsy (eye cannot abduct)', from: 'CN VI fascicle' },
    { side: 'ipsi', text: 'Facial palsy, whole face (peripheral pattern)', from: 'CN VII fascicle' },
    { side: 'contra', text: 'Hemiparesis', from: 'Basis pontis' }] },
  { id: 'medpons', name: 'Medial pontine', level: 'pons', artery: 'Basilar paramedian perforators', hit: ['basis', 'ml', 'cn6n', 'mlf'], findings: [
    { side: 'contra', text: 'Hemiparesis, often with ataxia', from: 'Basis pontis' },
    { side: 'contra', text: 'Loss of position and vibration sense', from: 'Medial lemniscus' },
    { side: 'ipsi', text: 'Horizontal gaze palsy toward the lesion', from: 'Abducens nucleus and PPRF' },
    { side: 'ipsi', text: 'Internuclear ophthalmoplegia', from: 'MLF' }] },
  { id: 'aica', name: 'Lateral pontine (AICA)', level: 'pons', artery: 'Anterior inferior cerebellar artery', hit: ['cn7', 'cn5', 'vest', 'symp', 'stt', 'mcp'], findings: [
    { side: 'ipsi', text: 'Facial weakness', from: 'Facial nucleus' },
    { side: 'ipsi', text: 'Facial sensory loss', from: 'Trigeminal nuclei' },
    { side: 'ipsi', text: 'Hearing loss, tinnitus, vertigo, nystagmus', from: 'Vestibular and cochlear nuclei (and labyrinthine artery)' },
    { side: 'ipsi', text: 'Horner syndrome', from: 'Descending sympathetic fibers' },
    { side: 'ipsi', text: 'Limb ataxia', from: 'Middle cerebellar peduncle' },
    { side: 'contra', text: 'Pain and temperature loss, body', from: 'Spinothalamic tract' }] },
  { id: 'locked', name: 'Locked-in', level: 'pons', artery: 'Basilar artery', hit: ['basis'], bilateral: true, findings: [
    { side: 'both', text: 'Quadriplegia and anarthria', from: 'Bilateral basis pontis' },
    { side: 'both', text: 'Consciousness, vertical gaze and blinking preserved', from: 'Tegmentum and midbrain spared' }] },
  { id: 'wallenberg', name: 'Wallenberg (lateral medullary)', level: 'medulla', artery: 'Vertebral artery or PICA', hit: ['sp5', 'amb', 'symp', 'stt', 'icp', 'vest'], findings: [
    { side: 'ipsi', text: 'Face pain and temperature loss', from: 'Spinal trigeminal nucleus and tract' },
    { side: 'ipsi', text: 'Dysphagia, hoarseness, weak palate', from: 'Nucleus ambiguus' },
    { side: 'ipsi', text: 'Horner syndrome', from: 'Descending sympathetic fibers' },
    { side: 'ipsi', text: 'Limb ataxia', from: 'Inferior cerebellar peduncle' },
    { side: 'both', text: 'Vertigo, nausea, nystagmus', from: 'Vestibular nuclei' },
    { side: 'contra', text: 'Pain and temperature loss, body', from: 'Spinothalamic tract' }] },
  { id: 'medmed', name: 'Medial medullary (Dejerine)', level: 'medulla', artery: 'Vertebral paramedian or anterior spinal artery', hit: ['pyr', 'ml', 'cn12'], findings: [
    { side: 'ipsi', text: 'Tongue weakness; protrudes toward the lesion', from: 'Hypoglossal nucleus and fibers' },
    { side: 'contra', text: 'Hemiparesis sparing the face', from: 'Pyramid' },
    { side: 'contra', text: 'Loss of position and vibration sense', from: 'Medial lemniscus' }] },
];
function BrainstemSyndromes() {
  const [id, setId] = useState('wallenberg');
  const syn = BS.find((b) => b.id === id) ?? BS[0];
  const L = LEVELS[syn.level];
  const hit = new Set(syn.hit);
  const sideCol = { ipsi: BLUE, contra: RED, both: VIOLET };
  return (
    <Frame id="brainstem-syndromes" title="Brainstem syndromes: crossed signs" sub="Pick a syndrome. The lesion is drawn on the left half of the section (dorsal up). Blue findings are ipsilateral (cranial nuclei and cerebellar paths), red contralateral (long tracts that cross below)." src={['sk-bs-table', 'sk-bs-review', 'sk-msd-syndromes']}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Brainstem syndrome">
        {BS.map((b) => <button key={b.id} type="button" role="radio" aria-checked={b.id === id} onClick={() => setId(b.id)} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', b.id === id ? 'border-primary bg-primary/15' : 'hover:bg-muted')}>{b.name}</button>)}
      </div>
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <svg viewBox="0 0 240 180" className="h-auto w-full" role="img" aria-label={`${syn.level} section with the ${syn.name} lesion`}>
          <text x={120} y={12} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{syn.level} · dorsal up · lesion side on the left</text>
          <path d={L.outline} fill="hsl(220 10% 55% / 0.08)" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.5} />
          <line x1={120} y1={22} x2={120} y2={168} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" />
          {L.structs.map((s) => {
            const on = hit.has(s.id);
            return (
              <g key={s.id}>
                <ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={on ? 'hsl(352 75% 52% / 0.6)' : 'hsl(215 75% 55% / 0.18)'} stroke={on ? RED : 'currentColor'} strokeOpacity={on ? 1 : 0.4}><title>{s.name}</title></ellipse>
                <ellipse cx={240 - s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={syn.bilateral && on ? 'hsl(352 75% 52% / 0.6)' : 'hsl(215 75% 55% / 0.1)'} stroke="currentColor" strokeOpacity={0.25} />
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 text-sm" aria-live="polite">
          <div className="font-semibold">{syn.name}</div>
          <div className="text-xs text-muted-foreground">{syn.artery}</div>
          <ul className="mt-2 space-y-1.5">
            {syn.findings.map((f) => (
              <li key={f.text} className="rounded-lg border p-2">
                <span className="mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-white" style={{ background: sideCol[f.side] }}>{f.side === 'both' ? 'bilateral' : f.side === 'ipsi' ? 'ipsilateral' : 'contralateral'}</span>
                {f.text}<span className="block text-xs text-muted-foreground">from {f.from}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1 text-xs text-muted-foreground">
        {L.structs.map((s) => <span key={s.id} className={cn('rounded-md border px-1.5 py-0.5', hit.has(s.id) && 'border-rose-500 text-foreground')}>{s.name}</span>)}
      </div>
    </Frame>
  );
}

/* ───────────── Lacune sorter */
const LAC_B = [
  { id: 'pm', label: 'Pure motor', hue: 0, hint: 'internal capsule, basis pontis' },
  { id: 'ps', label: 'Pure sensory', hue: 210, hint: 'thalamus (VPL/VPM)' },
  { id: 'ah', label: 'Ataxic hemiparesis', hue: 265, hint: 'pons, internal capsule' },
  { id: 'dch', label: 'Dysarthria-clumsy hand', hue: 38, hint: 'basis pontis, capsule genu' },
  { id: 'sm', label: 'Sensorimotor', hue: 150, hint: 'thalamocapsular' },
];
function LacuneSorter() {
  return (
    <Sorter id="lacune-sorter" title="Sort the lacunar syndrome" sub="No aphasia, neglect, field defect or gaze deviation in any of these. Pick the syndrome." src={['sk-fisher1982', 'sk-msd-syndromes']} buckets={LAC_B} items={[
      { text: 'Equal weakness of left face, arm and leg; sensation normal', bucket: 'pm', why: 'Corticospinal and corticobulbar fibers packed in the posterior limb of the internal capsule or basis pontis.' },
      { text: 'Numbness of the right face, arm and leg splitting the midline, strength normal', bucket: 'ps', why: 'The thalamic ventral posterior nuclei carry all body sensation in a small space.' },
      { text: 'Mild right leg weakness with right arm dysmetria worse than the weakness explains', bucket: 'ah', why: 'Ataxia out of proportion to weakness: corticospinal plus corticopontocerebellar fibers in the pons or capsule.' },
      { text: 'Slurred speech and a clumsy right hand writing, mild facial weakness', bucket: 'dch', why: 'Basis pontis or genu of the internal capsule.' },
      { text: 'Left hemiparesis plus left hemisensory loss, no cortical signs', bucket: 'sm', why: 'A lacune bridging the thalamus and adjacent posterior limb of the capsule.' },
      { text: 'Right hemiplegia from a 9-mm infarct in the left basis pontis', bucket: 'pm', why: 'Ventral pons carries descending motor fibers only.' },
      { text: 'Perioral and hand numbness on one side (cheiro-oral)', bucket: 'ps', why: 'Face and hand representations lie next to each other in VPM/VPL.' },
      { text: 'Heel-shin ataxia and leg weakness on the same side after a pontine lacune', bucket: 'ah', why: 'Classic ataxic hemiparesis.' },
    ]} />
  );
}

/* ───────────── TOAST classifier */
const TOAST_NODES: Record<string, TreeNode> = {
  workup: { q: 'Is the workup complete?', help: 'Brain imaging, vessel imaging (CTA/MRA or duplex), ECG, echocardiography and ≥24 h of rhythm monitoring.', options: [{ label: 'Yes', next: 'cardiac' }, { label: 'No', result: { tone: 'warn', title: 'Undetermined: incomplete evaluation', body: 'TOAST category 5 includes incomplete workups. Finish the evaluation; ESUS cannot be called before it is done.', src: ['sk-toast', 'sk-esus'] } }] },
  cardiac: { q: 'Major cardioembolic source?', help: 'Atrial fibrillation, LV thrombus, recent MI, mechanical valve, infective endocarditis, severe LV dysfunction.', options: [{ label: 'Yes', next: 'both' }, { label: 'No', next: 'artery' }] },
  both: { q: 'Is there also ≥50% stenosis of the artery supplying the infarct?', options: [{ label: 'Yes', result: { tone: 'warn', title: 'Undetermined: two potential causes', body: 'TOAST puts competing etiologies in category 5. Treat both (anticoagulation for AF; revascularization if symptomatic carotid ≥70%).', src: ['sk-toast'] } }, { label: 'No', result: { tone: 'info', title: 'Cardioembolism', body: 'Usually cortical or multiple-territory infarcts. AF: anticoagulate; DOAC can start early (ELAN, OPTIMAS).', src: ['sk-toast', 'sk-elan', 'sk-optimas'] } }] },
  artery: { q: '≥50% stenosis or occlusion of the artery supplying the infarct?', options: [{ label: 'Yes', result: { tone: 'info', title: 'Large-artery atherosclerosis', body: 'Carotid: endarterectomy for symptomatic 70-99% (and selected 50-69%), ideally within 2 weeks. Intracranial: aggressive medical therapy (SAMMPRIS).', src: ['sk-toast', 'sk-cochrane-cea', 'sk-sammpris'] } }, { label: 'No', next: 'lacune' }] },
  lacune: { q: 'Lacunar syndrome with a deep infarct <1.5 cm (or normal imaging)?', options: [{ label: 'Yes', result: { tone: 'info', title: 'Small-vessel occlusion', body: 'Lipohyalinosis of a penetrating artery, usually with hypertension. BP <130/80 mmHg, statin, antiplatelet.', src: ['sk-toast', 'sk-fisher1982', 'sk-acc2021'] } }, { label: 'No', next: 'other' }] },
  other: { q: 'Another determined cause?', help: 'Dissection, vasculitis, moyamoya, hypercoagulable state, sickle cell disease, drug-related.', options: [{ label: 'Yes', result: { tone: 'info', title: 'Other determined etiology', body: 'Treat the cause (for dissection: antithrombotic per CADISS and TREAT-CAD; sickle cell: transfusion programs).', src: ['sk-toast', 'sk-cadiss', 'sk-treatcad'] } }, { label: 'No', result: { tone: 'warn', title: 'Undetermined; meets ESUS', body: 'Non-lacunar, no ≥50% stenosis, no major cardiac source after a full workup. Antiplatelet, longer rhythm monitoring; no empiric anticoagulation. In patients <60 with PFO, apply RoPE and PASCAL.', src: ['sk-esus', 'sk-acc2021', 'sk-scope'] } }] },
};
function ToastClassify() {
  return <Tree id="toast-classify" title="TOAST classification walker" sub="Answer from the workup. Each result names the category and what changes in treatment." src={['sk-toast', 'sk-esus']} start="workup" nodes={TOAST_NODES} />;
}

/* ───────────── Stroke versus mimic */
function MimicSorter() {
  return (
    <Sorter id="mimic-sorter" title="Stroke or mimic?" sub="Each feature: does it favor stroke or a mimic? Feedback says why." src={['sk-uic2026', 'sk-aha2026-news', 'sk-msd-syndromes']} buckets={[{ id: 'stroke', label: 'Favors stroke', hue: 352 }, { id: 'mimic', label: 'Favors mimic', hue: 210 }]} items={[
      { text: 'Sudden onset of negative symptoms (loss of vision, strength, speech) maximal at onset', bucket: 'stroke', why: 'Ischemia removes function abruptly.' },
      { text: 'Tingling that marches from hand to face over 15 min, then headache', bucket: 'mimic', why: 'Slow spread of positive symptoms is migraine aura.' },
      { text: 'Glucose 38 mg/dL with right hemiparesis', bucket: 'mimic', why: 'Hypoglycemia causes focal deficits; treat (<60 mg/dL) and re-examine before calling it stroke.' },
      { text: 'Weakness after a witnessed generalized seizure, improving over hours', bucket: 'mimic', why: 'Postictal (Todd) paresis; seizure at onset was a relative IVT exclusion in 2019.' },
      { text: 'Hoover sign positive; give-way weakness', bucket: 'mimic', why: 'Signs of functional neurological disorder (formerly conversion disorder).' },
      { text: 'Gaze deviation with left neglect and a dense hemiparesis', bucket: 'stroke', why: 'A cortical syndrome that matches one arterial territory.' },
      { text: 'Deficits that fit one vascular territory and appear in a patient with AF', bucket: 'stroke', why: 'Territory-congruent deficits plus an embolic source.' },
      { text: 'Old deficit worsening during urinary sepsis, no new DWI lesion', bucket: 'mimic', why: 'Recrudescence of an old stroke during infection or metabolic stress.' },
      { text: 'Isolated vertigo with inability to sit unaided and direction-changing nystagmus', bucket: 'stroke', why: 'A chameleon: central vertigo from cerebellar or brainstem infarction.' },
    ]} />
  );
}

/* ═════════════════════════ Topic 3: TIA and secondary prevention */

/* ───────────── ABCD2 */
function Abcd2Tool() {
  const [x, setX] = useState<S.Abcd2Input>({ age60: true, bp: true, clinical: 'weakness', duration: '10to59', diabetes: false });
  const r = S.abcd2(x);
  const col = r.band === 'high' ? RED : r.band === 'moderate' ? AMBER : GREEN;
  const bars: { band: string; risk: number; on: boolean; c: string }[] = [
    { band: '0-3', risk: 1.0, on: r.band === 'low', c: GREEN },
    { band: '4-5', risk: 4.1, on: r.band === 'moderate', c: AMBER },
    { band: '6-7', risk: 8.1, on: r.band === 'high', c: RED },
  ];
  return (
    <Frame id="abcd2" title="ABCD2 after a TIA" sub="Tap the findings. The bar shows the 2-day stroke risk of each band in the derivation cohorts." src={['sk-abcd2', 'sk-easton2009', 'sk-emdocs2026']}>
      <Chips label="Patients" onPick={(k) => setX(k === 'hi' ? { age60: true, bp: true, clinical: 'weakness', duration: 'ge60', diabetes: true } : k === 'lo' ? { age60: false, bp: false, clinical: 'none', duration: 'lt10', diabetes: false } : { age60: true, bp: true, clinical: 'weakness', duration: '10to59', diabetes: false })} items={[{ v: 'mid', l: '69 y, arm weakness 40 min' }, { v: 'hi', l: 'Everything' }, { v: 'lo', l: '45 y, 5 min of numbness' }]} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Item label="Age ≥60 y" tag="+1" on={x.age60} onChange={(v) => setX({ ...x, age60: v })} />
        <Item label="BP ≥140/90 mmHg at first assessment" tag="+1" on={x.bp} onChange={(v) => setX({ ...x, bp: v })} />
        <Item label="Diabetes" tag="+1" on={x.diabetes} onChange={(v) => setX({ ...x, diabetes: v })} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Clinical features" value={x.clinical} onChange={(v) => setX({ ...x, clinical: v })} options={[{ v: 'none', l: 'Other (0)' }, { v: 'speech', l: 'Speech only (1)' }, { v: 'weakness', l: 'Weakness (2)' }]} />
        <Segmented label="Duration" value={x.duration} onChange={(v) => setX({ ...x, duration: v })} options={[{ v: 'lt10', l: '<10 min (0)' }, { v: '10to59', l: '10-59 (1)' }, { v: 'ge60', l: '≥60 (2)' }]} />
      </div>
      <div className="mt-3"><ScoreLine label="ABCD2" min={0} max={7} value={r.score} color={col} marks={[{ at: 4, text: '≥4 high-risk TIA' }, { at: 3, text: '≥3 admit if <72 h' }]} /></div>
      <svg viewBox="0 0 320 110" className="mt-2 h-auto w-full" role="img" aria-label="2-day stroke risk by ABCD2 band">
        {bars.map((b, i) => (
          <g key={b.band}>
            <rect x={40 + i * 95} y={90 - b.risk * 9} width={60} height={b.risk * 9} fill={b.c} fillOpacity={b.on ? 0.9 : 0.3} />
            <text x={70 + i * 95} y={84 - b.risk * 9} fontSize={10} fontWeight={700} textAnchor="middle" fill="currentColor">{b.risk}%</text>
            <text x={70 + i * 95} y={104} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">score {b.band}</text>
          </g>
        ))}
      </svg>
      <Verdict tone={r.band === 'low' ? 'info' : 'warn'} title={`ABCD2 ${r.score}: ${r.band} risk band (2-day stroke ${r.twoDay}%)`}>
        {r.parts.filter((p) => p[1] > 0).map((p) => `${p[0]} +${p[1]}`).join(' · ') || 'No points'}.{' '}
        {r.score >= 4 ? 'High-risk TIA: clopidogrel plus aspirin for 21 days if noncardioembolic, with urgent MRI, vessel imaging and ECG.' : 'Low scores do not exclude carotid stenosis or AF: image the vessels and record the rhythm anyway.'}
        {r.score >= 3 && ' Admission is reasonable within 72 h of the event.'}
      </Verdict>
    </Frame>
  );
}

/* ───────────── NASCET vs ECST on a carotid schematic */
function NascetTool() {
  const [narrow, setNarrow] = useState(1.4);
  const [distal, setDistal] = useState(5.0);
  const [bulb, setBulb] = useState(8.0);
  const [sx, setSx] = useState(true);
  const n = S.nascet(narrow, distal);
  const e = S.ecst(narrow, bulb);
  const band = !sx ? (n >= 70 ? 'Asymptomatic ≥70%' : 'Asymptomatic <70%') : n >= 70 ? '70-99%' : n >= 50 ? '50-69%' : '<50%';
  const tone: Tone = sx ? (n >= 70 ? 'warn' : n >= 50 ? 'info' : 'ok') : 'info';
  const k = 6; // px per mm
  const cy = 80;
  const half = (mm: number) => Math.max(0.5, (mm * k) / 2);
  const wall = (side: 1 | -1) => {
    const pts: [number, number][] = [[10, cy - side * half(7.5)], [90, cy - side * half(7.5)], [130, cy - side * half(bulb)], [165, cy - side * half(narrow)], [195, cy - side * half(distal * 1.05)], [310, cy - side * half(distal)]];
    return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y.toFixed(1)}`).join(' ');
  };
  return (
    <Frame id="nascet" title="Carotid stenosis: NASCET vs ECST" sub="Set the narrowest residual lumen, the normal distal ICA and the estimated original bulb. NASCET compares with the distal ICA; ECST with the bulb, so it reads higher." src={['sk-cochrane-cea', 'sk-nascet1991', 'sk-crest2', 'sk-acc2021']}>
      <div className="overflow-x-auto">
        <svg viewBox="0 0 320 170" className="h-auto w-full min-w-[300px]" role="img" aria-label={`Carotid with NASCET ${n}% and ECST ${e}%`}>
          <path d={`${wall(1)} L310,${cy + half(distal)} L195,${cy + half(distal * 1.05)} L165,${cy + half(narrow)} L130,${cy + half(bulb)} L90,${cy + half(7.5)} L10,${cy + half(7.5)}Z`} fill="hsl(352 75% 52% / 0.18)" stroke="none" />
          <path d={wall(1)} fill="none" stroke={RED} strokeWidth={2} />
          <path d={wall(-1)} fill="none" stroke={RED} strokeWidth={2} />
          <path d={`M120,${cy - half(bulb)} Q165,${cy - half(bulb) - 2} 185,${cy - half(narrow) - 1} L165,${cy - half(narrow)}Z`} fill="hsl(38 92% 50% / 0.5)" />
          <line x1={165} x2={165} y1={cy - half(narrow)} y2={cy + half(narrow)} stroke="currentColor" strokeWidth={1.5} />
          <text x={165} y={cy + half(bulb) + 14} fontSize={8} textAnchor="middle" fill="currentColor">a = {narrow} mm</text>
          <line x1={260} x2={260} y1={cy - half(distal)} y2={cy + half(distal)} stroke={BLUE} strokeWidth={1.5} />
          <text x={260} y={cy + half(distal) + 12} fontSize={8} textAnchor="middle" fill={BLUE}>b = {distal} mm (distal ICA)</text>
          <line x1={140} x2={140} y1={cy - half(bulb)} y2={cy + half(bulb)} stroke={VIOLET} strokeDasharray="3 2" />
          <text x={128} y={cy - half(bulb) - 6} fontSize={8} textAnchor="middle" fill={VIOLET}>c = {bulb} mm (bulb)</text>
          <text x={40} y={cy - half(7.5) - 6} fontSize={8} fill="currentColor" className="text-muted-foreground">common carotid</text>
          <text x={10} y={160} fontSize={9} fill={BLUE}>NASCET = (1 − a/b) × 100 = {n}%</text>
          <text x={190} y={160} fontSize={9} fill={VIOLET}>ECST = (1 − a/c) × 100 = {e}%</text>
        </svg>
      </div>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <Slider label="Narrowest lumen (a)" value={narrow} min={0.2} max={6} step={0.1} unit=" mm" onChange={setNarrow} />
        <Slider label="Normal distal ICA (b)" value={distal} min={3} max={7} step={0.1} unit=" mm" onChange={setDistal} />
        <Slider label="Estimated bulb (c)" value={bulb} min={5} max={12} step={0.1} unit=" mm" onChange={setBulb} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Stat label="NASCET" value={`${fmt(n, 1)}%`} tone={BLUE} />
        <Stat label="ECST" value={`${fmt(e, 1)}%`} tone={VIOLET} />
        <Toggle label="Symptomatic (TIA, amaurosis or nondisabling stroke on that side)" on={sx} onChange={setSx} />
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={`${band} (NASCET)`}>
          {sx && n >= 70 && 'Endarterectomy strongly beneficial (pooled RR 0.53 for stroke or operative death at 5 y), ideally within 2 weeks of the last event. Stenting is an alternative chosen by comorbidity and anatomy.'}
          {sx && n >= 50 && n < 70 && 'Modest benefit from endarterectomy (RR 0.77) if surgical risk is low; decide individually and operate early.'}
          {sx && n < 50 && 'No benefit from endarterectomy; intensive medical therapy.'}
          {!sx && n >= 70 && 'CREST-2: with intensive medical management, adding stenting lowered 4-year events (2.8% vs 6.0%); endarterectomy did not reach significance.'}
          {!sx && n < 70 && 'Intensive medical management: BP, LDL, antiplatelet, smoking cessation.'}
          {' '}Near-occlusion (string sign) behaves differently: no clear surgical benefit.
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── DAPT planner on a day axis */
type Dapt = 'chance' | 'point' | 'thales' | 'inspires' | 'chance2';
const DAPT: Record<Dapt, { name: string; entry: string; window: string; load: string; daily: string; days: number; second: string; result: string }> = {
  chance: { name: 'CHANCE', entry: 'NIHSS ≤3 or high-risk TIA', window: 'within 24 h', load: 'Clopidogrel 300 mg + aspirin 75-300 mg day 1', daily: 'Clopidogrel 75 mg + aspirin 75 mg', days: 21, second: 'Clopidogrel alone to day 90', result: 'Stroke 8.2% vs 11.7%; bleeding 0.3% both' },
  point: { name: 'POINT', entry: 'NIHSS ≤3 or ABCD2 ≥4', window: 'within 12 h', load: 'Clopidogrel 600 mg + aspirin', daily: 'Clopidogrel 75 mg + aspirin 50-325 mg', days: 90, second: '(trial ran DAPT to day 90; benefit was early, bleeding later)', result: 'Major ischemic events 5.0% vs 6.5%; major bleed 0.9% vs 0.4%' },
  thales: { name: 'THALES', entry: 'NIHSS ≤5 or TIA, noncardioembolic', window: 'within 24 h', load: 'Ticagrelor 180 mg + aspirin 300-325 mg', daily: 'Ticagrelor 90 mg twice daily + aspirin 75-100 mg', days: 30, second: 'Single antiplatelet after day 30', result: 'Stroke or death 5.5% vs 6.6%; severe bleed 0.5% vs 0.1%' },
  inspires: { name: 'INSPIRES', entry: 'Mild stroke or high-risk TIA, presumed atherosclerotic', window: 'within 72 h', load: 'Clopidogrel 300 mg + aspirin 100-300 mg', daily: 'Clopidogrel 75 mg + aspirin 100 mg', days: 21, second: 'Clopidogrel alone to day 90', result: 'New stroke 7.3% vs 9.2%; moderate-severe bleed 0.9% vs 0.4%' },
  chance2: { name: 'CHANCE-2 (CYP2C19 LOF)', entry: 'Minor stroke or TIA, CYP2C19 loss-of-function carrier', window: 'within 24 h', load: 'Ticagrelor 180 mg + aspirin', daily: 'Ticagrelor 90 mg twice daily + aspirin', days: 21, second: 'Ticagrelor alone to day 90', result: 'Stroke 6.0% vs 7.6% (vs clopidogrel); more total bleeding' },
};
function DaptPlanner() {
  const [k, setK] = useState<Dapt>('chance');
  const [nihss, setNihss] = useState(2);
  const [hrs, setHrs] = useState(10);
  const [cardio, setCardio] = useState(false);
  const [ivt, setIvt] = useState(false);
  const [lof, setLof] = useState(false);
  const t = DAPT[k];
  const eligible = !cardio && !ivt && nihss <= 5 && hrs <= 72;
  const plan2026 = cardio ? 'Cardioembolic source: anticoagulate instead of DAPT.' : ivt ? 'IVT given: DAPT trials excluded thrombolysed patients; follow post-IVT antithrombotic timing.' : nihss > 5 ? 'NIHSS >5: outside minor-stroke DAPT trials.' : hrs > 72 ? 'Beyond 72 h: outside the DAPT trial windows.' : nihss >= 4 && hrs > 24 ? 'NIHSS 4-5 needs a start within 24 h in the 2026 recommendation.' : 'Clopidogrel plus aspirin for 21 days, then one antiplatelet (2026 COR 2a).';
  const ok = eligible && !(nihss >= 4 && hrs > 24);
  const X = (d: number) => 30 + (Math.min(d, 90) / 90) * 290;
  return (
    <Frame id="dapt-planner" title="Short dual antiplatelet therapy planner" sub="Set the patient, pick a trial regimen, and read the day axis: loading dose, dual phase, then a single agent." src={['sk-emdocs2026', 'sk-chance', 'sk-point', 'sk-thales', 'sk-inspires', 'sk-chance2']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="NIHSS" value={nihss} min={0} max={10} onChange={setNihss} />
        <Slider label="Hours since onset" value={hrs} min={0} max={96} onChange={setHrs} />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Toggle label="Cardioembolic source (e.g. AF)" on={cardio} onChange={setCardio} />
        <Toggle label="Received IV thrombolysis" on={ivt} onChange={setIvt} />
        <Toggle label="CYP2C19 loss-of-function carrier" on={lof} onChange={(v) => { setLof(v); if (v) setK('chance2'); }} />
      </div>
      <div className="mt-3"><Verdict tone={ok ? 'ok' : 'warn'} title={ok ? 'DAPT indicated' : 'DAPT not indicated as set'}>{plan2026}{ok && lof && ' Loss-of-function carrier: CHANCE-2 supports ticagrelor in place of clopidogrel.'}</Verdict></div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Trial regimen">
        {(Object.keys(DAPT) as Dapt[]).map((d) => <button key={d} type="button" role="radio" aria-checked={d === k} onClick={() => setK(d)} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', d === k ? 'border-primary bg-primary/15' : 'hover:bg-muted')}>{DAPT[d].name}</button>)}
      </div>
      <div className="mt-2 overflow-x-auto">
        <svg viewBox="0 0 330 120" className="h-auto w-full min-w-[300px]" role="img" aria-label={`${t.name} regimen on a 90-day axis`}>
          <line x1={30} x2={320} y1={95} y2={95} stroke="currentColor" strokeOpacity={0.5} />
          {[0, 21, 30, 60, 90].map((d) => <g key={d}><line x1={X(d)} x2={X(d)} y1={92} y2={98} stroke="currentColor" strokeOpacity={0.6} /><text x={X(d)} y={110} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">day {d}</text></g>)}
          <polygon points={`${X(0)},18 ${X(0) + 7},30 ${X(0)},42`} fill={AMBER} />
          <text x={X(0) + 10} y={16} fontSize={8} fill={AMBER}>load</text>
          <rect x={X(0)} y={34} width={X(t.days) - X(0)} height={20} rx={4} fill={RED} fillOpacity={0.6} />
          <text x={X(0) + 4} y={48} fontSize={8} fill="white" fontWeight={700}>dual: {t.days} days</text>
          <rect x={X(t.days)} y={60} width={Math.max(0, X(90) - X(t.days))} height={16} rx={4} fill={BLUE} fillOpacity={0.45} />
          {t.days < 90 && <text x={X(t.days) + 4} y={71} fontSize={8} fill="currentColor">single agent</text>}
          <line x1={X(21)} x2={X(21)} y1={26} y2={92} stroke={GREEN} strokeDasharray="3 2" />
          <text x={X(21) + 2} y={26} fontSize={7.5} fill={GREEN}>2026: stop DAPT day 21</text>
        </svg>
      </div>
      <div className="mt-2 grid gap-1 text-sm">
        <div><b>{t.name}</b>: {t.entry}, {t.window}.</div>
        <div>Load: {t.load}. Daily: {t.daily}. Then: {t.second}.</div>
        <div className="text-muted-foreground">{t.result}.</div>
      </div>
    </Frame>
  );
}

/* ───────────── RoPE and PASCAL */
function RopePfo() {
  const [x, setX] = useState<S.RopeInput>({ age: 34, noHtn: true, noDm: true, noPriorStroke: true, nonsmoker: true, cortical: true });
  const [shunt, setShunt] = useState(true);
  const [asa, setAsa] = useState(false);
  const score = S.rope(x);
  const cat = S.pascal(score, shunt || asa);
  const tone: Tone = cat === 'probable' ? 'ok' : cat === 'possible' ? 'info' : 'stop';
  return (
    <Frame id="rope-pfo" title="RoPE score and PASCAL class" sub="Score the patient (cryptogenic stroke, PFO found), add the TEE features, and read whether the PFO is likely causal and whether closure helps." src={['sk-scope', 'sk-rope', 'sk-pascal2026', 'sk-acc2021']}>
      <Chips label="Patients" onPick={(k) => {
        if (k === 'young') { setX({ age: 29, noHtn: true, noDm: true, noPriorStroke: true, nonsmoker: true, cortical: true }); setShunt(true); setAsa(true); }
        if (k === 'mid') { setX({ age: 47, noHtn: true, noDm: true, noPriorStroke: true, nonsmoker: false, cortical: true }); setShunt(false); setAsa(false); }
        if (k === 'old') { setX({ age: 58, noHtn: false, noDm: false, noPriorStroke: true, nonsmoker: false, cortical: false }); setShunt(false); setAsa(false); }
      }} items={[{ v: 'young', l: '29 y, large shunt + ASA' }, { v: 'mid', l: '47 y smoker, small shunt' }, { v: 'old', l: '58 y, vascular risks, deep infarct' }]} />
      <div className="mt-3"><Slider label="Age" value={x.age} min={18} max={80} unit={` y (+${S.ropeAgePoints(x.age)})`} onChange={(v) => setX({ ...x, age: v })} /></div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        <Item label="No history of hypertension" tag="+1" on={x.noHtn} onChange={(v) => setX({ ...x, noHtn: v })} />
        <Item label="No history of diabetes" tag="+1" on={x.noDm} onChange={(v) => setX({ ...x, noDm: v })} />
        <Item label="No prior stroke or TIA" tag="+1" on={x.noPriorStroke} onChange={(v) => setX({ ...x, noPriorStroke: v })} />
        <Item label="Nonsmoker" tag="+1" on={x.nonsmoker} onChange={(v) => setX({ ...x, nonsmoker: v })} />
        <Item label="Cortical infarct on imaging" tag="+1" on={x.cortical} onChange={(v) => setX({ ...x, cortical: v })} />
      </div>
      <div className="mt-3"><ScoreLine label="RoPE" min={0} max={10} value={score} color={score >= 7 ? GREEN : AMBER} marks={[{ at: 7, text: '≥7 high RoPE' }, { at: 3, text: '0-3 ≈0% PFO-attributable' }, { at: 9, text: '9-10 ≈90%' }]} /></div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        <Item label="Large shunt (>20 bubbles on TEE)" tag="high-risk" on={shunt} onChange={setShunt} />
        <Item label="Atrial septal aneurysm (≥10 mm excursion)" tag="high-risk" on={asa} onChange={setAsa} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1 text-center text-xs" aria-hidden>
        {(['unlikely', 'possible', 'probable'] as const).map((c) => <div key={c} className={cn('rounded-lg border p-2 font-semibold capitalize', c === cat && 'border-primary bg-primary/15')}>{c}</div>)}
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={`RoPE ${score} · PASCAL ${cat}`}>
          {cat === 'probable' && 'High RoPE and a high-risk PFO: closure reduced 5-year recurrent stroke more than it increased late AF (−2.5% vs +1.3%).'}
          {cat === 'possible' && 'One of the two criteria: closure still gave net benefit in the pooled trials (−3.4% strokes vs +1.1% late AF). Shared decision.'}
          {cat === 'unlikely' && 'Neither criterion: closure did not reduce strokes and raised late AF (4.6%). Look for another mechanism; antiplatelet therapy.'}
          {' '}Trials enrolled ages 18-60; age now {x.age}{x.age > 60 ? ' (outside the trial range)' : ''}.
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────── DOAC timing after AF-related stroke */
function DoacTiming() {
  const [size, setSize] = useState<S.ElanSize>('moderate');
  const t = S.elanTiming(size);
  const X = (d: number) => 30 + (d / 15) * 290;
  const desc: Record<S.ElanSize, string> = { minor: 'Infarct ≤1.5 cm', moderate: 'Cortical superficial branch of ACA, MCA or PCA', major: 'Larger arterial territory, or brainstem/cerebellar infarct >1.5 cm' };
  const post: Record<S.ElanSize, string> = { minor: '2.7% vs 3.0%', moderate: '2.8% vs 3.6%', major: '3.7% vs 7.0%' };
  return (
    <Frame id="doac-timing" title="When to start a DOAC after AF-related stroke" sub="Choose infarct size by the ELAN imaging definition. The timeline shows the trial arms; OPTIMAS adds ≤4 days vs 7-14 days." src={['sk-elan', 'sk-elan-acc', 'sk-elan-posthoc', 'sk-optimas', 'sk-emdocs2026']}>
      <Segmented label="Infarct size on imaging" value={size} onChange={setSize} options={[{ v: 'minor', l: 'Minor' }, { v: 'moderate', l: 'Moderate' }, { v: 'major', l: 'Major' }]} />
      <p className="mt-1 text-sm text-muted-foreground">{desc[size]}.</p>
      <div className="mt-2 overflow-x-auto">
        <svg viewBox="0 0 330 140" className="h-auto w-full min-w-[300px]" role="img" aria-label={`ELAN early start day ${t.early[0]}-${t.early[1]}, later start day ${t.late[0]}-${t.late[1]}`}>
          <line x1={30} x2={320} y1={118} y2={118} stroke="currentColor" strokeOpacity={0.5} />
          {Array.from({ length: 16 }, (_, d) => <g key={d}><line x1={X(d)} x2={X(d)} y1={115} y2={121} stroke="currentColor" strokeOpacity={0.5} />{d % 2 === 0 && <text x={X(d)} y={132} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{d}</text>}</g>)}
          <text x={322} y={132} fontSize={8} textAnchor="end" fill="currentColor" className="text-muted-foreground">day</text>
          <text x={30} y={20} fontSize={9} fontWeight={700} fill={GREEN}>ELAN early</text>
          <rect x={X(t.early[0])} y={24} width={Math.max(4, X(t.early[1]) - X(t.early[0]))} height={16} rx={4} fill={GREEN} fillOpacity={0.7} />
          <text x={30} y={56} fontSize={9} fontWeight={700} fill={AMBER}>ELAN later</text>
          <rect x={X(t.late[0])} y={60} width={Math.max(4, X(t.late[1]) - X(t.late[0]))} height={16} rx={4} fill={AMBER} fillOpacity={0.7} />
          <text x={30} y={92} fontSize={9} fontWeight={700} fill={BLUE}>OPTIMAS</text>
          <rect x={X(0)} y={96} width={X(4) - X(0)} height={12} rx={3} fill={BLUE} fillOpacity={0.6} />
          <rect x={X(7)} y={96} width={X(14) - X(7)} height={12} rx={3} fill={GRAY} fillOpacity={0.4} />
          <text x={X(2)} y={105} fontSize={7} textAnchor="middle" fill="white">≤4 d</text>
          <text x={X(10.5)} y={105} fontSize={7} textAnchor="middle" fill="currentColor">7-14 d</text>
        </svg>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Stat label="Early start" value={t.early[0] === 0 ? 'within 48 h' : `day ${t.early[0]}-${t.early[1]}`} tone={GREEN} />
        <Stat label="Later start" value={`day ${t.late[0]}-${t.late[1]}`} tone={AMBER} />
        <Stat label="30-day events, early vs late" value={post[size]} />
      </div>
      <div className="mt-3">
        <Verdict tone="ok" title="Early start is safe">ELAN: overall composite 2.9% vs 4.1%, symptomatic ICH 0.2% in both arms; effect consistent across sizes. OPTIMAS: ≤4 days noninferior (3.3% vs 3.3%). 2026 guideline: early anticoagulation reasonable in selected patients (COR 2a).</Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ registry */
export const TOOLS_STROKE: Record<string, () => ReactElement> = {
  'nihss': () => <NihssTool />,
  'lysis-check': () => <LysisCheck />,
  'aspects': () => <AspectsTool />,
  'ctp-mismatch': () => <CtpMismatch />,
  'evt-select': () => <EvtSelect />,
  'stroke-clock': () => <StrokeClock />,
  'territory-map': () => <TerritoryMap />,
  'brainstem-syndromes': () => <BrainstemSyndromes />,
  'lacune-sorter': () => <LacuneSorter />,
  'toast-classify': () => <ToastClassify />,
  'mimic-sorter': () => <MimicSorter />,
  'abcd2': () => <Abcd2Tool />,
  'nascet': () => <NascetTool />,
  'dapt-planner': () => <DaptPlanner />,
  'rope-pfo': () => <RopePfo />,
  'doac-timing': () => <DoacTiming />,
};
