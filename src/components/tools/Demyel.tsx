/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter } from './Kit';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { cn } from '@/lib/utils';
import * as D from '@/lib/clinical/demyel';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(205 80% 50%)';
const AMBER = 'hsl(38 92% 50%)';
const RED = 'hsl(352 75% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';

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

/** A lit or unlit checklist line. */
function Check({ on, children, tone = GREEN }: { on: boolean; children: ReactNode; tone?: string }) {
  return (
    <li className={cn('flex items-start gap-2 rounded-lg px-2 py-1 text-sm transition', on ? 'bg-emerald-500/10' : 'opacity-70')}>
      <span aria-hidden className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: on ? tone : 'transparent', border: `1.5px solid ${on ? tone : 'currentColor'}` }} />
      <span className="min-w-0">{children}<span className="sr-only">{on ? ' (met)' : ' (not met)'}</span></span>
    </li>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

/* ═════════════════════════ Topic 1: multiple sclerosis */

/* ───────────── McDonald 2024 lesion map */
type Lesions = Record<D.Region, number>;
const ZERO: Lesions = { pv: 0, ctx: 0, it: 0, sc: 0, on: 0 };
const DOTS: Record<D.Region, [number, number][]> = {
  pv: [[172, 86], [232, 78], [196, 70], [252, 98], [160, 104], [214, 66]],
  ctx: [[92, 70], [300, 64], [200, 24], [338, 112], [70, 120], [140, 34]],
  it: [[228, 186], [282, 186], [300, 198], [228, 204], [266, 200], [306, 180]],
  sc: [[228, 246], [228, 262], [228, 278], [228, 294], [228, 308], [228, 254]],
  on: [[84, 142], [100, 138], [70, 146], [108, 136], [92, 140], [76, 144]],
};
interface McState { lesions: Lesions; enh: Record<D.Region, boolean>; newLesion: boolean; attacks: number; presentation: D.Presentation; csf: D.Csf; cvs: number; prl: number; age: number; vascular: boolean }
const MC_DEFAULT: McState = { lesions: { pv: 3, ctx: 1, it: 0, sc: 1, on: 0 }, enh: { pv: false, ctx: false, it: false, sc: true, on: false }, newLesion: false, attacks: 1, presentation: 'attack', csf: 'none', cvs: 0, prl: 0, age: 29, vascular: false };
const MC_PRESETS: Record<string, { l: string; s: McState }> = {
  four: { l: '4 locations, no extras', s: { ...MC_DEFAULT, lesions: { pv: 4, ctx: 1, it: 1, sc: 1, on: 0 }, enh: { ...ZERO_ENH() } } },
  on: { l: 'Optic neuritis + 2 brain locations', s: { ...MC_DEFAULT, lesions: { pv: 3, ctx: 1, it: 0, sc: 0, on: 1 }, enh: { ...ZERO_ENH() } } },
  kflc: { l: '2 locations + kFLC', s: { ...MC_DEFAULT, lesions: { pv: 2, ctx: 0, it: 1, sc: 0, on: 0 }, enh: { ...ZERO_ENH() }, csf: 'kflc' } },
  single: { l: '1 location + OCB + PRL', s: { ...MC_DEFAULT, lesions: { pv: 5, ctx: 0, it: 0, sc: 0, on: 0 }, enh: { ...ZERO_ENH() }, csf: 'ocb', prl: 1 } },
  ris: { l: 'RIS with CVS', s: { ...MC_DEFAULT, presentation: 'ris', lesions: { pv: 5, ctx: 2, it: 1, sc: 0, on: 0 }, enh: { ...ZERO_ENH() }, cvs: 6 } },
  older: { l: '58 y, vascular risk', s: { ...MC_DEFAULT, age: 58, vascular: true, lesions: { pv: 2, ctx: 3, it: 0, sc: 0, on: 0 }, enh: { ...ZERO_ENH() }, newLesion: true } },
};
function ZERO_ENH(): Record<D.Region, boolean> { return { pv: false, ctx: false, it: false, sc: false, on: false }; }

function CnsMap({ s, onTap }: { s: McState; onTap: (r: D.Region) => void }) {
  const lit = (r: D.Region) => s.lesions[r] > 0;
  const hit = (r: D.Region) => ({
    role: 'button' as const, tabIndex: 0, 'aria-label': `${D.REGIONS.find((x) => x.id === r)!.name}: ${s.lesions[r]} lesion${s.lesions[r] === 1 ? '' : 's'}. Tap to add one.`,
    onClick: () => onTap(r), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(r); } },
    style: { cursor: 'pointer' },
  });
  const fillFor = (r: D.Region, hue: number) => (lit(r) ? `hsl(${hue} 75% 55% / .28)` : `hsl(${hue} 40% 55% / .08)`);
  return (
    <svg viewBox="0 0 400 320" className="h-auto w-full" role="group" aria-label="Schematic sagittal brain, brainstem, spinal cord and optic nerve. Tap a region to add a T2 lesion.">
      {/* cortex ring */}
      <g {...hit('ctx')}>
        <ellipse cx={200} cy={100} rx={150} ry={86} fill={fillFor('ctx', 30)} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
        <ellipse cx={200} cy={100} rx={128} ry={66} fill="hsl(var(--background))" stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 3" className="text-muted-foreground" />
      </g>
      {/* periventricular halo + ventricle */}
      <g {...hit('pv')}>
        <path d="M150 96 Q205 50 266 90 Q280 114 258 116 Q205 82 166 116 Q144 116 150 96Z" fill={fillFor('pv', 205)} stroke={lit('pv') ? BLUE : 'currentColor'} strokeOpacity={0.6} strokeWidth={14} strokeLinejoin="round" className="text-muted-foreground" />
        <path d="M150 96 Q205 50 266 90 Q280 114 258 116 Q205 82 166 116 Q144 116 150 96Z" fill="hsl(205 60% 50% / .35)" stroke="none" />
        <text x={207} y={96} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground" pointerEvents="none">ventricle</text>
      </g>
      {/* infratentorial: brainstem + cerebellum */}
      <g {...hit('it')}>
        <ellipse cx={285} cy={190} rx={44} ry={26} fill={fillFor('it', 150)} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
        <rect x={214} y={160} width={28} height={76} rx={12} fill={fillFor('it', 150)} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
      </g>
      {/* spinal cord */}
      <g {...hit('sc')}>
        <rect x={218} y={236} width={20} height={80} rx={8} fill={fillFor('sc', 265)} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
      </g>
      {/* eye + optic nerve */}
      <g {...hit('on')}>
        <circle cx={44} cy={150} r={17} fill={fillFor('on', 0)} stroke="currentColor" strokeOpacity={0.5} className="text-muted-foreground" />
        <circle cx={34} cy={150} r={5} fill="currentColor" className="text-muted-foreground" opacity={0.6} />
        <path d="M60 148 L118 134" stroke={lit('on') ? RED : 'currentColor'} strokeOpacity={lit('on') ? 0.8 : 0.4} strokeWidth={9} strokeLinecap="round" className="text-muted-foreground" />
      </g>
      {/* lesions */}
      {D.REGIONS.map((r) => DOTS[r.id].slice(0, Math.min(6, s.lesions[r.id])).map(([x, y], k) => (
        <g key={`${r.id}${k}`} pointerEvents="none">
          <ellipse cx={x} cy={y} rx={r.id === 'pv' ? 6 : 4.5} ry={r.id === 'sc' ? 6 : 3.5} fill="hsl(48 95% 60%)" stroke="hsl(30 80% 35%)" strokeWidth={0.8} />
          {s.enh[r.id] && k === 0 && <circle cx={x} cy={y} r={8} fill="none" stroke={RED} strokeWidth={1.8} strokeDasharray="2 1.5" />}
        </g>
      )))}
      {/* labels */}
      <g fontSize={9} fill="currentColor" className="text-muted-foreground" pointerEvents="none">
        <text x={200} y={10} textAnchor="middle">cortex / juxtacortical</text>
        <text x={330} y={228} textAnchor="middle">infratentorial</text>
        <text x={250} y={292}>spinal cord</text>
        <text x={44} y={180} textAnchor="middle">optic nerve</text>
      </g>
      <g fontSize={8} pointerEvents="none">
        <ellipse cx={14} cy={302} rx={4.5} ry={3.5} fill="hsl(48 95% 60%)" stroke="hsl(30 80% 35%)" strokeWidth={0.8} />
        <text x={22} y={305} fill="currentColor" className="text-muted-foreground">T2 lesion</text>
        <circle cx={86} cy={302} r={6} fill="none" stroke={RED} strokeWidth={1.6} strokeDasharray="2 1.5" />
        <text x={96} y={305} fill="currentColor" className="text-muted-foreground">gadolinium-enhancing</text>
      </g>
    </svg>
  );
}

function McDonaldTool() {
  const [s, setS] = useState<McState>(MC_DEFAULT);
  const set = (p: Partial<McState>) => setS((o) => ({ ...o, ...p }));
  const bump = (r: D.Region, d: number) => setS((o) => {
    const n = Math.max(0, Math.min(9, o.lesions[r] + d));
    return { ...o, lesions: { ...o.lesions, [r]: n }, enh: { ...o.enh, [r]: n > 0 ? o.enh[r] : false } };
  });
  const input: D.McInput = { lesions: s.lesions, enhancing: D.REGIONS.some((r) => s.enh[r.id] && s.lesions[r.id] > 0), newLesion: s.newLesion, attacks: s.attacks, presentation: s.presentation, csf: s.csf, cvs: s.cvs, prl: s.prl, age: s.age, vascularRisk: s.vascular };
  const r24 = D.mcdonald2024(input);
  const r17 = D.mcdonald2017(input);
  const ways = D.ditWays(input);
  const wm = D.wmLesions(s.lesions);
  const cvsMax = Math.max(0, wm);
  return (
    <Frame id="mcdonald" title="McDonald 2024 lesion map" sub="Tap a region to add a T2 lesion, mark enhancement, add CSF and imaging markers; the checklists show which rule fires, with the 2017 answer beside it." src={['dm-mcd2024', 'dm-magnims2024', 'dm-samara2025', 'dm-mcd2017']}>
      <Chips label="Presets" items={Object.entries(MC_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setS(MC_PRESETS[v].s)} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <CnsMap s={s} onTap={(r) => bump(r, 1)} />
          <div className="mt-2 space-y-1">
            {D.REGIONS.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 text-sm">
                <span className="min-w-0 flex-1"><b>{r.name}</b><span className="block text-xs text-muted-foreground">{r.hint}</span></span>
                <button type="button" aria-label={`Remove a ${r.name} lesion`} onClick={() => bump(r.id, -1)} className="rounded-md border p-1 hover:bg-muted"><Minus className="h-3.5 w-3.5" /></button>
                <span className="w-5 text-center font-semibold tabular-nums" aria-live="polite">{s.lesions[r.id]}</span>
                <button type="button" aria-label={`Add a ${r.name} lesion`} onClick={() => bump(r.id, 1)} className="rounded-md border p-1 hover:bg-muted"><Plus className="h-3.5 w-3.5" /></button>
                <button type="button" role="switch" aria-checked={s.enh[r.id]} aria-label={`${r.name} lesion enhances`} disabled={s.lesions[r.id] === 0}
                  onClick={() => set({ enh: { ...s.enh, [r.id]: !s.enh[r.id] } })}
                  className={cn('rounded-md border px-1.5 py-0.5 text-xs font-semibold disabled:opacity-40', s.enh[r.id] && 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300')}>Gd+</button>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <Segmented label="Presentation" value={s.presentation} onChange={(v) => set({ presentation: v })} options={[{ v: 'attack', l: 'Typical attack' }, { v: 'progressive', l: 'Progression ≥12 mo' }, { v: 'ris', l: 'RIS' }, { v: 'nonspecific', l: 'Nonspecific' }]} />
          {s.presentation === 'attack' && <Segmented label="Clinical attacks" value={s.attacks >= 2 ? '2' : '1'} onChange={(v) => set({ attacks: Number(v) })} options={[{ v: '1', l: '1 (CIS)' }, { v: '2', l: '≥2' }]} />}
          <Toggle label="New T2 or enhancing lesion versus an earlier MRI" on={s.newLesion} onChange={(v) => set({ newLesion: v })} />
          <Segmented label="CSF" value={s.csf} onChange={(v) => set({ csf: v })} options={[{ v: 'none', l: 'Negative / not done' }, { v: 'ocb', l: 'OCB' }, { v: 'kflc', l: 'kFLC index raised' }]} />
          <Slider label="CVS-positive white-matter lesions" value={Math.min(s.cvs, cvsMax)} min={0} max={Math.max(1, cvsMax)} onChange={(v) => set({ cvs: v })} hint={`${wm} brain white-matter lesions (PV + C/JC + IT) mapped`} />
          <Slider label="Paramagnetic rim lesions" value={s.prl} min={0} max={5} onChange={(v) => set({ prl: v })} />
          <div className="grid grid-cols-2 gap-2">
            <Slider label="Age" value={s.age} min={5} max={80} unit=" y" onChange={(v) => set({ age: v })} />
            <Toggle label="Vascular risk or migraine" on={s.vascular} onChange={(v) => set({ vascular: v })} />
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border p-2">
          <div className="mb-1 text-sm font-semibold">DIS: {r24.regions.length} of 5 locations</div>
          <ul className="space-y-0.5">
            {D.REGIONS.map((r) => <Check key={r.id} on={s.lesions[r.id] > 0} tone={r.id === 'on' ? RED : GREEN}>{r.short}{r.id === 'on' ? ' (new in 2024)' : ''}</Check>)}
          </ul>
          <div className="mt-1 text-xs text-muted-foreground">{r24.regions.length >= 4 ? '≥4 locations: MS without DIT, CSF or CVS.' : r24.dis ? 'DIS met: needs one more feature.' : 'DIS needs ≥2 locations (or ≥2 cord lesions in progressive disease).'}</div>
        </div>
        <div className="rounded-xl border p-2">
          <div className="mb-1 text-sm font-semibold">DIT {r24.dit ? 'met' : 'not met'}</div>
          <ul className="space-y-0.5">
            <Check on={ways.simultaneous}>Enhancing + non-enhancing lesions now</Check>
            <Check on={ways.newLesion}>New lesion versus baseline MRI</Check>
            <Check on={ways.secondAttack}>Second clinical attack</Check>
          </ul>
        </div>
        <div className="rounded-xl border p-2">
          <div className="mb-1 text-sm font-semibold">Substitutes and markers</div>
          <ul className="space-y-0.5">
            <Check on={r24.csfPos} tone={VIOLET}>CSF positive ({s.csf === 'kflc' ? 'kFLC: 2024 only' : s.csf === 'ocb' ? 'OCB' : 'none'})</Check>
            <Check on={r24.cvs} tone={VIOLET}>CVS select-6 ({Math.min(s.cvs, wm)} of {wm}; {wm < 10 ? 'majority rule' : '≥6 rule'})</Check>
            <Check on={r24.prl} tone={VIOLET}>≥1 paramagnetic rim lesion</Check>
          </ul>
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <Verdict tone={r24.ms ? 'ok' : 'warn'} title={`2024 criteria: ${r24.title}`}>{r24.rule}</Verdict>
        <Verdict tone={r17.ms ? 'ok' : 'info'} title={`2017 criteria: ${r17.title}`}>{r17.rule}{r17.notes.length > 0 && <Bullets items={r17.notes} />}</Verdict>
      </div>
      {r24.notes.length > 0 && <div className="mt-2"><Verdict tone="stop" title="Caveats">{<Bullets items={r24.notes} />}</Verdict></div>}
      <p className="mt-2 text-xs text-muted-foreground">Every pathway assumes no better explanation. The CVS denominator here counts mapped brain lesions; clinicians count white-matter lesions on susceptibility MRI.</p>
      <div className="mt-2 flex justify-end"><Button variant="outline" onClick={() => setS({ ...MC_DEFAULT, lesions: { ...ZERO }, enh: ZERO_ENH() })}><RotateCcw className="h-4 w-4" /> Clear map</Button></div>
    </Frame>
  );
}

/* ───────────── Relapse or pseudo-relapse */
const RELAPSE_PRESETS: Record<string, { l: string; s: D.RelapseInput }> = {
  shower: { l: 'Blurred vision after a hot shower', s: { hours: 1, feverOrInfection: false, heatOrExertion: true, daysSincePrior: 400, objective: false, disabling: false } },
  uti: { l: 'Weaker legs with a UTI', s: { hours: 48, feverOrInfection: true, heatOrExertion: false, daysSincePrior: 300, objective: true, disabling: true } },
  soon: { l: 'New numbness 2 weeks after ON', s: { hours: 72, feverOrInfection: false, heatOrExertion: false, daysSincePrior: 14, objective: true, disabling: false } },
  true: { l: 'New hemiparesis for 4 days', s: { hours: 96, feverOrInfection: false, heatOrExertion: false, daysSincePrior: 240, objective: true, disabling: true } },
};
function RelapseCheck() {
  const [s, setS] = useState<D.RelapseInput>(RELAPSE_PRESETS.true.s);
  const set = (p: Partial<D.RelapseInput>) => setS((o) => ({ ...o, ...p }));
  const r = D.classifyRelapse(s);
  const tone = r.kind === 'relapse' ? 'ok' : r.kind === 'pseudo' ? 'stop' : r.kind === 'unconfirmed' ? 'info' : 'warn';
  const prior = Math.min(120, s.daysSincePrior);
  return (
    <Frame id="relapse-check" title="Relapse or pseudo-relapse?" sub="Duration, triggers, timing and objective findings decide; the timeline shows the 24-h and 30-day rules." src={['dm-mcd2017', 'dm-mcd2005', 'dm-mstrust', 'dm-copousep', 'dm-aanplex']}>
      <Chips label="Presets" items={Object.entries(RELAPSE_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setS(RELAPSE_PRESETS[v].s)} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Symptom duration so far" value={s.hours} min={1} max={168} unit=" h" onChange={(v) => set({ hours: v })} hint={`${(s.hours / 24).toFixed(1)} days; threshold 24 h`} />
          <Slider label="Days since the previous attack began" value={s.daysSincePrior} min={0} max={365} onChange={(v) => set({ daysSincePrior: v })} hint="Separate attacks need ≥30 days between onsets" />
          <Toggle label="Fever or infection" on={s.feverOrInfection} onChange={(v) => set({ feverOrInfection: v })} />
          <Toggle label="Heat, hot bath or exercise trigger" on={s.heatOrExertion} onChange={(v) => set({ heatOrExertion: v })} />
          <Toggle label="New objective finding (exam or MRI)" on={s.objective} onChange={(v) => set({ objective: v })} />
          <Toggle label="Disabling (affects walking, vision, function)" on={s.disabling} onChange={(v) => set({ disabling: v })} />
        </div>
        <div className="min-w-0">
          <svg viewBox="0 0 340 120" className="h-auto w-full" role="img" aria-label={`Timeline: previous attack ${s.daysSincePrior} days ago; current symptoms ${s.hours} hours`}>
            <g className="text-muted-foreground" fontSize={8} fill="currentColor">
              <line x1={20} x2={320} y1={70} y2={70} stroke="currentColor" strokeOpacity={0.5} />
              <text x={20} y={112}>-120 d</text><text x={300} y={112}>today</text>
            </g>
            {(() => {
              const sx = (d: number) => 20 + ((120 - d) / 120) * 280;
              const x0 = sx(prior);
              const x30 = sx(Math.max(0, prior - 30));
              return (
                <g>
                  <rect x={x0} y={56} width={Math.max(0, x30 - x0)} height={28} fill="hsl(38 92% 50% / .18)" />
                  <text x={(x0 + x30) / 2} y={52} fontSize={8} textAnchor="middle" fill={AMBER}>30-day window</text>
                  <line x1={x0} x2={x0} y1={44} y2={92} stroke={VIOLET} strokeWidth={2} />
                  <text x={x0} y={100} fontSize={8} textAnchor="middle" fill={VIOLET}>{s.daysSincePrior > 120 ? '<- earlier attack' : 'previous onset'}</text>
                  <rect x={300} y={62} width={12} height={16} rx={3} fill={s.hours >= 24 ? GREEN : RED} />
                  <text x={306} y={34} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">now</text>
                </g>
              );
            })()}
          </svg>
          <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full transition-all" style={{ width: `${Math.min(100, (s.hours / 72) * 100)}%`, background: s.hours >= 24 ? GREEN : RED }} />
          </div>
          <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground"><span>0 h</span><span>24 h threshold</span><span>72 h</span></div>
          <div className="mt-3"><Verdict tone={tone} title={r.title}><Bullets items={r.why} /><div className="mt-2 font-semibold">Next</div><Bullets items={r.next} /></Verdict></div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── EDSS ladder */
function EdssIconGlyph({ kind, x, y, color }: { kind: D.EdssIcon; x: number; y: number; color: string }) {
  if (kind === 'none') return null;
  if (kind === 'death') return <text x={x} y={y + 4} fontSize={10} textAnchor="middle" fill={color}>†</text>;
  if (kind === 'bed') return <g stroke={color} strokeWidth={1.4} fill="none"><rect x={x - 7} y={y - 1} width={14} height={4} rx={1} /><circle cx={x - 4} cy={y - 4} r={2} /></g>;
  if (kind === 'chair') return <g stroke={color} strokeWidth={1.4} fill="none"><circle cx={x} cy={y + 2} r={4} /><path d={`M${x - 3} ${y - 6} v5 h6`} /><circle cx={x - 3} cy={y - 8} r={1.6} /></g>;
  const person = <g stroke={color} strokeWidth={1.4} fill="none"><circle cx={x} cy={y - 7} r={2} /><path d={`M${x} ${y - 5} v6 M${x} ${y + 1} l-3 5 M${x} ${y + 1} l3 5 M${x - 3} ${y - 2} h6`} /></g>;
  if (kind === 'walk') return person;
  if (kind === 'cane') return <g>{person}<path d={`M${x + 5} ${y - 2} v8`} stroke={color} strokeWidth={1.4} /></g>;
  return <g>{person}<path d={`M${x + 5} ${y - 2} v8 M${x - 5} ${y - 2} v8`} stroke={color} strokeWidth={1.4} /></g>;
}
function EdssSteps() {
  const [sel, setSel] = useState(6);
  const [m, setM] = useState(150);
  const [aid, setAid] = useState<D.Aid>('none');
  const est = D.edssAmbulation(m, aid);
  const n = D.EDSS.length;
  const W = 380, H = 170, pad = 14;
  const bw = (W - 2 * pad) / n;
  const pick = (step: number) => setSel(Math.max(0, D.EDSS.findIndex((e) => e.step === step)));
  const cur = D.EDSS[Math.min(n - 1, Math.max(0, sel))];
  const hue = (step: number) => Math.round(150 - step * 15);
  return (
    <Frame id="edss-steps" title="EDSS ladder" sub="Kurtzke EDSS from 0 (normal) to 10 (death due to MS). Tap a step; below 4.0 the score comes from functional systems, from 4.0 to 7.0 walking range and aids anchor it." src={['dm-edss', 'dm-edss-va']}>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="group" aria-label="EDSS steps">
          {D.EDSS.map((e, i) => {
            const h = 18 + (e.step / 10) * 110;
            const x = pad + i * bw;
            const active = i === sel;
            const isEst = e.step === est.step;
            const c = `hsl(${hue(e.step)} 65% 48%)`;
            return (
              <g key={e.step} role="button" tabIndex={0} aria-label={`EDSS ${e.step.toFixed(1)}: ${e.def}`} aria-pressed={active} style={{ cursor: 'pointer' }}
                onClick={() => setSel(i)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSel(i); } }}>
                <rect x={x + 1} y={H - 24 - h} width={bw - 2} height={h} rx={2} fill={c} opacity={active ? 1 : 0.45} stroke={isEst ? 'currentColor' : 'none'} strokeWidth={1.5} />
                <text x={x + bw / 2} y={H - 12} fontSize={6.5} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{e.step % 1 ? e.step.toFixed(1) : e.step}</text>
                <EdssIconGlyph kind={e.icon} x={x + bw / 2} y={H - 38 - h} color={c} />
              </g>
            );
          })}
          <text x={pad} y={12} fontSize={8} fill="currentColor" className="text-muted-foreground">Functional systems</text>
          <text x={pad + 7 * bw} y={12} fontSize={8} fill="currentColor" className="text-muted-foreground">Walking range and aids</text>
          <text x={pad + 15 * bw} y={12} fontSize={8} fill="currentColor" className="text-muted-foreground">Bed / chair</text>
        </svg>
      </div>
      <div className="mt-2 rounded-xl border p-3" aria-live="polite">
        <div className="text-lg font-bold" style={{ color: `hsl(${hue(cur.step)} 65% 42%)` }}>EDSS {cur.step.toFixed(1)}</div>
        <div className="text-sm">{cur.def}</div>
        {cur.step === 4 && <div className="mt-1 text-xs text-muted-foreground">Key step: last step with unlimited unaided walking ≥500 m.</div>}
        {cur.step === 6 && <div className="mt-1 text-xs text-muted-foreground">Key step: a cane appears. Trials often use EDSS 6.0 as a milestone.</div>}
        {cur.step === 7 && <div className="mt-1 text-xs text-muted-foreground">Key step: essentially wheelchair-bound.</div>}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <div className="text-sm font-semibold">Walking estimator (steps 4.0-7.0)</div>
          <Slider label="Maximum distance without rest" value={m} min={0} max={600} step={5} unit=" m" onChange={setM} />
          <Segmented label="Aid" value={aid} onChange={setAid} options={[{ v: 'none', l: 'None' }, { v: 'unilateral', l: 'One cane/crutch' }, { v: 'bilateral', l: 'Two canes / walker' }]} />
          <Button variant="outline" onClick={() => pick(est.step)}>Show this step on the ladder</Button>
        </div>
        <div className="space-y-2">
          <Stat label="Ambulation-anchored EDSS" value={est.step.toFixed(1)} tone={`hsl(${hue(est.step)} 65% 42%)`} />
          <Verdict tone="info" title="Why">{est.note}</Verdict>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Formal scoring uses the 7 functional systems and the Neurostatus scoring rules, which are licensed; this ladder shows the published step definitions only.</p>
    </Frame>
  );
}

/* ───────────── DMT grid and natalizumab PML panel */
type Tier = 'moderate' | 'oral-high' | 'high' | 'regional';
interface Dmt { id: string; name: string; tier: Tier; route: string; mech: string; risks: string; monitor: string; preg: string; src: string[] }
const DMTS: Dmt[] = [
  { id: 'ifn', name: 'Interferon beta', tier: 'moderate', route: 'Injection', mech: 'Immunomodulatory cytokine.', risks: 'Lower relative efficacy than high-efficacy agents. Worsens AQP4-NMOSD.', monitor: 'Per label.', preg: 'Discuss with the MS team when planning pregnancy.', src: ['dm-aan2018', 'dm-holmoy2021'] },
  { id: 'ga', name: 'Glatiramer acetate', tier: 'moderate', route: 'Injection', mech: 'Synthetic polypeptide immunomodulator.', risks: 'Lower relative efficacy than high-efficacy agents.', monitor: 'Per label.', preg: 'Discuss with the MS team when planning pregnancy.', src: ['dm-aan2018'] },
  { id: 'teri', name: 'Teriflunomide', tier: 'moderate', route: 'Oral', mech: 'Pyrimidine synthesis (DHODH) inhibitor; 7 or 14 mg daily.', risks: 'Boxed hepatotoxicity and embryofetal toxicity.', monitor: 'Transaminases and bilirubin within 6 months before, ALT monthly for 6 months; CBC; TB screen.', preg: 'Contraindicated; accelerated elimination (cholestyramine or activated charcoal, 11 days) to plasma <0.02 mg/L.', src: ['dm-aubagio'] },
  { id: 'dmf', name: 'Dimethyl fumarate', tier: 'moderate', route: 'Oral', mech: 'Fumarate (Nrf2 pathway); 120 mg BID x7 days, then 240 mg BID.', risks: 'Lymphopenia; PML; flushing.', monitor: 'CBC with lymphocytes before, at 6 months, then every 6-12 months; consider stopping if <0.5 x10⁹/L for >6 months.', preg: 'Discuss stopping before conception (AAN).', src: ['dm-tecfidera', 'dm-aan2018'] },
  { id: 'fingo', name: 'Fingolimod', tier: 'oral-high', route: 'Oral', mech: 'S1P receptor modulator: traps lymphocytes in lymph nodes. 0.5 mg daily; 0.25 mg if ≤40 kg (age ≥10 y).', risks: 'First-dose bradycardia and AV block; macular edema; infections, PML; liver injury; rebound after stopping. Worsens NMOSD.', monitor: 'ECG before and 6 h after first dose with hourly pulse and BP; VZV antibodies; CBC; LFTs; eye exam at 3-4 months.', preg: 'Contraception during and 2 months after stopping.', src: ['dm-gilenya', 'dm-paradigms'] },
  { id: 'sipo', name: 'Siponimod', tier: 'oral-high', route: 'Oral', mech: 'S1P1/S1P5 modulator; 2 mg daily (1 mg in CYP2C9*1/*3 or *2/*3).', risks: 'Contraindicated in CYP2C9*3/*3; bradycardia at start.', monitor: 'CYP2C9 genotype first; first-dose monitoring if HR <55, AV block, MI or heart failure.', preg: 'Discuss stopping before conception (AAN).', src: ['dm-mayzent'] },
  { id: 'clad', name: 'Cladribine tablets', tier: 'oral-high', route: 'Oral', mech: 'Purine analog; selective lymphocyte depletion. 3.5 mg/kg over 2 yearly courses.', risks: 'Boxed malignancy and teratogenicity; lymphopenia; not for CIS.', monitor: 'Lymphocytes normal before course 1 and ≥800/µL before course 2.', preg: 'Contraindicated; contraception 6 months after the last dose of each course (women), 14 weeks (men).', src: ['dm-mavenclad'] },
  { id: 'nat', name: 'Natalizumab', tier: 'high', route: 'Infusion', mech: 'Anti-α4 integrin: blocks lymphocyte entry into the CNS. 300 mg IV every 4 weeks.', risks: 'PML (JCV); rebound after stopping. Worsens NMOSD.', monitor: 'Anti-JCV antibody index every 6 months if negative; MRI every 3-6 months when PML risk is high.', preg: 'Individual decision with the MS team.', src: ['dm-tysabri', 'dm-pml-table', 'dm-holmoy2021'] },
  { id: 'ocr', name: 'Ocrelizumab', tier: 'high', route: 'Infusion or SC', mech: 'Anti-CD20 B-cell depletion. IV 300 mg x2 then 600 mg every 6 months; SC 920 mg every 6 months. RMS, PPMS, children ≥10 y and ≥25 kg.', risks: 'Infusion reactions; infections; HBV reactivation; low immunoglobulins.', monitor: 'HBV screening before; immunoglobulins; premedicate (methylprednisolone IV, or dexamethasone 20 mg for SC).', preg: 'Contraception for 6 months after the last dose.', src: ['dm-ocrevus', 'dm-zunovo', 'dm-ocr-peds'] },
  { id: 'ofa', name: 'Ofatumumab', tier: 'high', route: 'SC (self)', mech: 'Anti-CD20. 20 mg SC weeks 0, 1, 2, then monthly from week 4.', risks: 'Infections; HBV reactivation; IgM falls.', monitor: 'HBsAg and HBcAb before; immunoglobulins before, during and after.', preg: 'Contraception for ≥6 months after the last dose.', src: ['dm-kesimpta'] },
  { id: 'ubl', name: 'Ublituximab', tier: 'high', route: 'Infusion', mech: 'Anti-CD20. 150 mg IV (~4 h), 450 mg at 2 weeks (~1 h), then 450 mg every 24 weeks.', risks: 'Infusion reactions; infections; HBV reactivation.', monitor: 'HBV screening and immunoglobulins before.', preg: 'Contraception per label.', src: ['dm-briumvi'] },
  { id: 'alem', name: 'Alemtuzumab', tier: 'high', route: 'Infusion', mech: 'Anti-CD52 lymphocyte depletion. 12 mg/day IV x5 days, then x3 days at 12 months.', risks: 'Boxed secondary autoimmunity (thyroid, ITP, nephropathy), infusion reactions, stroke, malignancy. Usually after ≥2 failed DMTs. Worsens NMOSD.', monitor: 'CBC, creatinine and urinalysis monthly; TSH every 3 months; for 48 months after the last dose. REMS.', preg: 'Contraception for 4 months after a course.', src: ['dm-lemtrada', 'dm-holmoy2021'] },
  { id: 'tole', name: 'Tolebrutinib', tier: 'regional', route: 'Oral', mech: 'Brain-penetrant BTK inhibitor (B cells and microglia); 60 mg daily in HERCULES.', risks: 'Drug-induced liver injury (ALT >3x ULN 4.0% vs 1.6%).', monitor: 'Liver function before and regularly (EU label).', preg: 'Per EU label.', src: ['dm-hercules', 'dm-tole-ema', 'dm-tole-crl'] },
];
const TIERS: { id: Tier; label: string; hue: number }[] = [
  { id: 'moderate', label: 'Moderate efficacy', hue: 150 },
  { id: 'oral-high', label: 'Higher efficacy, oral', hue: 40 },
  { id: 'high', label: 'High efficacy, infusion/SC', hue: 350 },
  { id: 'regional', label: 'EU only (2026)', hue: 265 },
];
function PmlPanel() {
  const [jcv, setJcv] = useState<'neg' | 'pos'>('pos');
  const [idx, setIdx] = useState(1.8);
  const [noIdx, setNoIdx] = useState(false);
  const [prior, setPrior] = useState(false);
  const [mo, setMo] = useState(30);
  const r = D.pmlRisk(prior, noIdx ? null : idx, mo);
  const rowLabel = prior ? 'prior immunosuppressant' : noIdx ? 'no index value' : ['index ≤0.9', 'index >0.9 to 1.5', 'index >1.5'][D.jcvBand(idx)];
  return (
    <div className="mt-4 rounded-xl border p-3">
      <div className="text-sm font-semibold">Natalizumab PML risk (per 1,000 patients)</div>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Segmented label="Anti-JCV antibody" value={jcv} onChange={setJcv} options={[{ v: 'neg', l: 'Negative' }, { v: 'pos', l: 'Positive' }]} />
          {jcv === 'pos' && (
            <>
              <Toggle label="Prior immunosuppressant" on={prior} onChange={setPrior} hint="e.g. mitoxantrone, azathioprine, methotrexate, cyclophosphamide, mycophenolate" />
              {!prior && <Toggle label="Index value not available" on={noIdx} onChange={setNoIdx} />}
              {!prior && !noIdx && <Slider label="Anti-JCV antibody index" value={idx} min={0.2} max={4} step={0.1} onChange={setIdx} hint="Bands: ≤0.9, >0.9-1.5, >1.5" />}
            </>
          )}
          <Slider label="Months on natalizumab" value={mo} min={1} max={72} onChange={setMo} />
        </div>
        <div className="min-w-0" aria-live="polite">
          {jcv === 'neg' ? (
            <Verdict tone="ok" title="Lowest risk group">Anti-JCV negative: risk is lowest but not zero (new infection, false negative). Retest every 6 months.</Verdict>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Stat label={`Risk, ${D.PML_BINS[r.bin]} months`} value={`${r.per1000} / 1,000`} tone={r.per1000 >= 2 ? RED : r.per1000 >= 0.5 ? AMBER : GREEN} />
                <Stat label="Risk group" value={<span className="text-sm">{rowLabel}</span>} />
              </div>
              <Plot w={340} h={170} x={[-0.5, 5.5]} y={[0, 10]} yTicks={[0, 2, 4, 6, 8, 10]} xLabel="Months on treatment" yLabel="per 1,000" title={`PML risk by duration for ${rowLabel}`}>
                {(sx, sy) => (
                  <g>
                    {r.series.map((v, i) => (
                      <g key={D.PML_BINS[i]}>
                        <rect x={sx(i - 0.35)} y={sy(v)} width={sx(i + 0.35) - sx(i - 0.35)} height={Math.max(0, sy(0) - sy(v))} rx={2} fill={i === r.bin ? RED : 'hsl(205 60% 55% / .45)'} />
                        <text x={sx(i)} y={sy(v) - 3} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{v}</text>
                        <text x={sx(i)} y={sy(0) + 22} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{D.PML_BINS[i]}</text>
                      </g>
                    ))}
                  </g>
                )}
              </Plot>
              <div className="text-xs text-muted-foreground">AAN: discuss switching to a lower-risk DMT for JCV-positive patients, especially index &gt;0.9. Extended interval dosing (~every 6 weeks) is an EU-labelled option.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function DmtLadder() {
  const [pick, setPick] = useState('ocr');
  const d = DMTS.find((x) => x.id === pick) ?? DMTS[0];
  const tier = TIERS.find((t) => t.id === d.tier)!;
  return (
    <Frame id="dmt-ladder" title="Disease-modifying therapy grid" sub="Grouped by relative efficacy (groupings vary between guidelines). Tap a drug for mechanism, risks, monitoring and pregnancy." src={['dm-aan2018', 'dm-ocrevus', 'dm-tysabri', 'dm-gilenya', 'dm-mavenclad', 'dm-lemtrada', 'dm-tole-ema']}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {TIERS.map((t) => (
          <div key={t.id} className="rounded-xl border p-2" style={{ background: `hsl(${t.hue} 70% 50% / .07)`, borderColor: `hsl(${t.hue} 60% 50% / .4)` }}>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: `hsl(${t.hue} 60% 40%)` }}>{t.label}</div>
            <div className="flex flex-wrap gap-1.5">
              {DMTS.filter((x) => x.tier === t.id).map((x) => (
                <button key={x.id} type="button" aria-pressed={pick === x.id} onClick={() => setPick(x.id)}
                  className={cn('rounded-lg border bg-background px-2 py-1 text-left text-xs transition hover:border-primary', pick === x.id && 'ring-2 ring-primary')}>
                  <span className="font-semibold">{x.name}</span><span className="block text-[10px] text-muted-foreground">{x.route}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="fade-in mt-3 rounded-xl border p-3 text-sm" aria-live="polite" style={{ borderColor: `hsl(${tier.hue} 60% 50% / .5)` }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-base font-bold">{d.name}</span><span className="text-xs text-muted-foreground">{tier.label} · {d.route}</span></div>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          <div><dt className="text-xs font-semibold text-muted-foreground">Mechanism and dose</dt><dd>{d.mech}</dd></div>
          <div><dt className="text-xs font-semibold text-muted-foreground">Key risks</dt><dd>{d.risks}</dd></div>
          <div><dt className="text-xs font-semibold text-muted-foreground">Monitoring</dt><dd>{d.monitor}</dd></div>
          <div><dt className="text-xs font-semibold text-muted-foreground">Pregnancy</dt><dd>{d.preg}</dd></div>
        </dl>
      </div>
      <PmlPanel />
    </Frame>
  );
}

/* ═════════════════════════ Topic 2: NMOSD and MOGAD (below) */
const NMO_TOOLS = {} as Record<string, () => ReactElement>;

export const TOOLS_DEMYEL: Record<string, () => ReactElement> = {
  'mcdonald': () => <McDonaldTool />,
  'relapse-check': () => <RelapseCheck />,
  'edss-steps': () => <EdssSteps />,
  'dmt-ladder': () => <DmtLadder />,
  ...NMO_TOOLS,
};

// keep imports used while the second topic is built
void useMemo; void Sorter; void TEAL;
