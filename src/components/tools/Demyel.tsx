/* eslint-disable react-refresh/only-export-components */
import { useState, type ReactElement, type ReactNode } from 'react';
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

/* ═════════════════════════ Topic 2: NMOSD and MOGAD */

/* ───────────── IPND 2015 criteria engine with the six-region map and a vertebral segment counter */
const CORE_HUE: Record<D.Core, number> = { on: 0, myelitis: 265, aps: 30, brainstem: 150, dienceph: 190, cerebral: 220 };
interface IpState { aqp4: D.IpndInput['aqp4']; cores: D.Core[]; mriOk: D.Core[]; top: number; bottom: number; atrophy: boolean; excluded: boolean }
const IP_DEFAULT: IpState = { aqp4: 'neg', cores: ['on', 'myelitis'], mriOk: ['on'], top: 9, bottom: 13, atrophy: false, excluded: true };
const IP_PRESETS: Record<string, { l: string; s: IpState }> = {
  aps: { l: 'AQP4+ area postrema only', s: { aqp4: 'pos', cores: ['aps'], mriOk: [], top: 9, bottom: 9, atrophy: false, excluded: true } },
  sero: { l: 'Seronegative ON + LETM', s: IP_DEFAULT },
  short: { l: 'Seronegative APS + 2-segment myelitis', s: { aqp4: 'neg', cores: ['aps', 'myelitis'], mriOk: ['aps'], top: 9, bottom: 10, atrophy: false, excluded: true } },
  nobig: { l: 'Seronegative brainstem + cerebral', s: { aqp4: 'neg', cores: ['brainstem', 'cerebral'], mriOk: ['brainstem', 'cerebral'], top: 9, bottom: 9, atrophy: false, excluded: true } },
  unk: { l: 'AQP4 unknown, single ON', s: { aqp4: 'unknown', cores: ['on'], mriOk: ['on'], top: 9, bottom: 9, atrophy: false, excluded: true } },
};

function CoreMap({ cores, onTap }: { cores: D.Core[]; onTap: (c: D.Core) => void }) {
  const on = (c: D.Core) => cores.includes(c);
  const hit = (c: D.Core) => ({
    role: 'button' as const, tabIndex: 0, 'aria-pressed': on(c),
    'aria-label': `${D.CORES.find((x) => x.id === c)!.name}: ${on(c) ? 'present' : 'absent'}. Tap to toggle.`,
    onClick: () => onTap(c), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(c); } },
    style: { cursor: 'pointer' },
  });
  const fill = (c: D.Core) => `hsl(${CORE_HUE[c]} 75% 55% / ${on(c) ? 0.55 : 0.1})`;
  const stroke = (c: D.Core) => (on(c) ? `hsl(${CORE_HUE[c]} 70% 45%)` : 'currentColor');
  return (
    <svg viewBox="0 0 320 270" className="h-auto w-full" role="group" aria-label="Six CNS regions of the IPND core clinical characteristics. Tap a region to toggle it.">
      <g {...hit('cerebral')}>
        <ellipse cx={165} cy={88} rx={135} ry={74} fill={fill('cerebral')} stroke={stroke('cerebral')} strokeOpacity={0.6} className="text-muted-foreground" />
      </g>
      <path d="M120 96 Q165 62 214 92" fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={8} strokeLinecap="round" className="text-muted-foreground" pointerEvents="none" />
      <g {...hit('dienceph')}>
        <ellipse cx={168} cy={118} rx={24} ry={15} fill={fill('dienceph')} stroke={stroke('dienceph')} className="text-muted-foreground" />
      </g>
      <g {...hit('brainstem')}>
        <rect x={184} y={138} width={26} height={62} rx={11} fill={fill('brainstem')} stroke={stroke('brainstem')} className="text-muted-foreground" />
      </g>
      <ellipse cx={246} cy={176} rx={36} ry={22} fill="currentColor" opacity={0.08} className="text-muted-foreground" pointerEvents="none" />
      <g {...hit('aps')}>
        <circle cx={214} cy={196} r={9} fill={fill('aps')} stroke={stroke('aps')} strokeWidth={1.5} className="text-muted-foreground" />
      </g>
      <g {...hit('myelitis')}>
        <rect x={188} y={204} width={18} height={62} rx={7} fill={fill('myelitis')} stroke={stroke('myelitis')} className="text-muted-foreground" />
      </g>
      <g {...hit('on')}>
        <circle cx={30} cy={132} r={15} fill={fill('on')} stroke={stroke('on')} className="text-muted-foreground" />
        <path d="M45 130 L140 120" stroke={on('on') ? `hsl(${CORE_HUE.on} 70% 50%)` : 'currentColor'} strokeOpacity={on('on') ? 0.9 : 0.4} strokeWidth={9} strokeLinecap="round" className="text-muted-foreground" />
      </g>
      <g fontSize={9} fill="currentColor" className="text-muted-foreground" pointerEvents="none">
        <text x={165} y={30} textAnchor="middle">cerebral hemispheres</text>
        <text x={120} y={150} textAnchor="end">diencephalon</text>
        <text x={150} y={176} textAnchor="end">brainstem</text>
        <text x={232} y={214}>area postrema</text>
        <text x={212} y={248}>spinal cord</text>
        <text x={30} y={162} textAnchor="middle">optic nerve</text>
        <text x={248} y={178} textAnchor="middle" opacity={0.7}>cerebellum</text>
      </g>
    </svg>
  );
}

function SpineCounter({ top, bottom, onTap }: { top: number; bottom: number; onTap: (i: number) => void }) {
  const lo = Math.min(top, bottom), hi = Math.max(top, bottom);
  const n = D.segments(lo, hi);
  const letm = D.isLetm(n);
  const H = 16, y0 = 14;
  const color = letm ? RED : AMBER;
  return (
    <svg viewBox={`0 0 150 ${y0 + D.VERTEBRAE.length * H + 16}`} className="mx-auto h-auto w-full max-w-[200px]" role="group" aria-label={`Sagittal spine. Lesion from ${D.VERTEBRAE[lo]} to ${D.VERTEBRAE[hi]}: ${n} vertebral segment${n === 1 ? '' : 's'}${letm ? ', longitudinally extensive' : ''}.`}>
      <text x={75} y={9} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">tap a vertebra to set the lesion ends</text>
      {D.VERTEBRAE.map((v, i) => {
        const y = y0 + i * H;
        const inLesion = i >= lo && i <= hi;
        return (
          <g key={v} role="button" tabIndex={0} aria-label={`Vertebra ${v}${inLesion ? ', lesion level' : ''}`} style={{ cursor: 'pointer' }}
            onClick={() => onTap(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(i); } }}>
            <rect x={78} y={y + 1} width={34} height={H - 3} rx={3} fill={inLesion ? `${color}` : 'currentColor'} opacity={inLesion ? 0.35 : 0.12} className="text-muted-foreground" />
            <text x={120} y={y + H - 5} fontSize={8} fill="currentColor" className="text-muted-foreground">{v}</text>
          </g>
        );
      })}
      <rect x={58} y={y0} width={14} height={D.VERTEBRAE.length * H - 4} rx={6} fill="hsl(265 40% 60% / .18)" stroke="currentColor" strokeOpacity={0.4} className="text-muted-foreground" pointerEvents="none" />
      <rect x={59} y={y0 + lo * H + 2} width={12} height={(hi - lo + 1) * H - 4} rx={5} fill={color} opacity={0.85} pointerEvents="none" />
      <line x1={46} x2={46} y1={y0 + lo * H + 2} y2={y0 + (hi + 1) * H - 2} stroke={color} strokeWidth={1.5} pointerEvents="none" />
      <text x={40} y={y0 + ((lo + hi + 1) / 2) * H + 3} fontSize={10} fontWeight={700} textAnchor="end" fill={color} pointerEvents="none">{n}</text>
      <text x={4} y={y0 + D.VERTEBRAE.length * H + 10} fontSize={8} fill="currentColor" className="text-muted-foreground">{letm ? 'LETM: ≥3 segments' : 'short lesion: <3 segments'}</text>
    </svg>
  );
}

function IpndTool() {
  const [s, setS] = useState<IpState>(IP_DEFAULT);
  const set = (p: Partial<IpState>) => setS((o) => ({ ...o, ...p }));
  const toggleCore = (c: D.Core) => setS((o) => ({ ...o, cores: o.cores.includes(c) ? o.cores.filter((x) => x !== c) : [...o.cores, c] }));
  const toggleMri = (c: D.Core) => setS((o) => ({ ...o, mriOk: o.mriOk.includes(c) ? o.mriOk.filter((x) => x !== c) : [...o.mriOk, c] }));
  const tapVert = (i: number) => setS((o) => {
    const lo = Math.min(o.top, o.bottom), hi = Math.max(o.top, o.bottom);
    if (i < lo) return { ...o, top: i, bottom: hi };
    if (i > hi) return { ...o, top: lo, bottom: i };
    return i - lo <= hi - i ? { ...o, top: i, bottom: hi } : { ...o, top: lo, bottom: i };
  });
  const n = D.segments(s.top, s.bottom);
  const letmMet = D.isLetm(n) || s.atrophy;
  const mriMet: D.Core[] = [...s.mriOk.filter((c) => c !== 'myelitis'), ...(letmMet ? (['myelitis'] as D.Core[]) : [])];
  const r = D.ipnd({ aqp4: s.aqp4, cores: s.cores, mriMet, excluded: s.excluded });
  const strict = s.aqp4 !== 'pos';
  return (
    <Frame id="ipnd-nmosd" title="IPND 2015 NMOSD criteria" sub="Set AQP4-IgG status, tap the core characteristics on the map, and (without AQP4-IgG) check each MRI requirement. The spine counter measures myelitis length." src={['dm-ipnd2015', 'dm-clarke2021']}>
      <Chips label="Presets" items={Object.entries(IP_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setS(IP_PRESETS[v].s)} />
      <div className="mt-3">
        <Segmented label="AQP4-IgG (cell-based assay preferred)" value={s.aqp4} onChange={(v) => set({ aqp4: v })} options={[{ v: 'pos', l: 'Positive' }, { v: 'neg', l: 'Negative' }, { v: 'unknown', l: 'Unknown / unavailable' }]} />
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <CoreMap cores={s.cores} onTap={toggleCore} />
          <ul className="mt-2 space-y-1">
            {D.CORES.map((c) => {
              const present = s.cores.includes(c.id);
              const met = c.id === 'myelitis' ? letmMet : s.mriOk.includes(c.id);
              return (
                <li key={c.id} className="rounded-lg border px-2 py-1.5 text-sm" style={{ borderColor: present ? `hsl(${CORE_HUE[c.id]} 60% 50% / .6)` : undefined }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" role="switch" aria-checked={present} onClick={() => toggleCore(c.id)}
                      className={cn('rounded-md border px-2 py-0.5 text-xs font-semibold', present && 'bg-primary text-primary-foreground')}>{present ? 'Present' : 'Absent'}</button>
                    <span className="min-w-0 flex-1 font-medium">{c.name}{c.big3 && <span className="ml-1 text-xs text-muted-foreground">(one of the 3 required)</span>}</span>
                  </div>
                  {strict && present && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-muted-foreground">MRI: {c.mri}</span>
                      {c.id === 'myelitis' ? (
                        <span className={cn('rounded-md px-1.5 py-0.5 font-semibold', met ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>{met ? 'met' : 'not met'} ({n} seg)</span>
                      ) : (
                        <button type="button" role="switch" aria-checked={met} aria-label={`MRI requirement for ${c.name} met`} onClick={() => toggleMri(c.id)}
                          className={cn('rounded-md border px-1.5 py-0.5 font-semibold', met ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : '')}>{met ? 'MRI met' : 'MRI not met'}</button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">Myelitis lesion length</div>
          <SpineCounter top={s.top} bottom={s.bottom} onTap={tapVert} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Lesion" value={<span className="text-base">{D.VERTEBRAE[Math.min(s.top, s.bottom)]}-{D.VERTEBRAE[Math.max(s.top, s.bottom)]}</span>} />
            <Stat label="Segments" value={n} tone={D.isLetm(n) ? RED : AMBER} />
          </div>
          <Toggle label="Focal cord atrophy over ≥3 segments" on={s.atrophy} onChange={(v) => set({ atrophy: v })} hint="Counts for the myelitis MRI requirement after an earlier acute myelitis" />
          <Toggle label="Alternative diagnoses excluded" on={s.excluded} onChange={(v) => set({ excluded: v })} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border p-2">
          <div className="mb-1 text-sm font-semibold">{s.aqp4 === 'pos' ? 'AQP4-IgG positive pathway' : 'AQP4-IgG negative or unknown pathway'}</div>
          <ul className="space-y-0.5">
            {s.aqp4 === 'pos' ? (
              <>
                <Check on={s.cores.length >= 1}>≥1 core characteristic ({s.cores.length})</Check>
                <Check on>Positive AQP4-IgG</Check>
                <Check on={s.excluded}>Alternatives excluded</Check>
              </>
            ) : (
              <>
                <Check on={new Set(s.cores.filter((c) => mriMet.includes(c))).size >= 2}>≥2 different cores, each with MRI met ({s.cores.filter((c) => mriMet.includes(c)).length})</Check>
                <Check on={s.cores.some((c) => mriMet.includes(c) && D.CORES.find((x) => x.id === c)?.big3)}>≥1 is ON, LETM myelitis or APS</Check>
                <Check on={s.excluded}>Alternatives excluded</Check>
              </>
            )}
          </ul>
        </div>
        <div aria-live="polite"><Verdict tone={r.met ? 'ok' : 'warn'} title={r.title}>{r.rule}</Verdict></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Two attacks of the same core (e.g. two optic neuritis episodes) count once. LETM is less specific in children, where it also occurs in MS and ADEM. A progressive course over months to years argues against NMOSD.</p>
    </Frame>
  );
}

/* ───────────── MOGAD 2023 criteria engine */
type MogCore = 'none' | 'on' | 'myelitis' | 'adem' | 'cerebral' | 'brainstem' | 'cortical';
const MOG_CORES: { v: MogCore; l: string }[] = [
  { v: 'none', l: 'None' }, { v: 'on', l: 'Optic neuritis' }, { v: 'myelitis', l: 'Myelitis' }, { v: 'adem', l: 'ADEM' },
  { v: 'cerebral', l: 'Cerebral mono/polyfocal' }, { v: 'brainstem', l: 'Brainstem / cerebellar' }, { v: 'cortical', l: 'Cortical encephalitis' },
];
type FeatGroup = 'on' | 'cord' | 'brain';
const FEATS: { id: string; group: FeatGroup; l: string }[] = [
  { id: 'bil', group: 'on', l: 'Bilateral simultaneous optic neuritis' },
  { id: 'long', group: 'on', l: 'Optic nerve involvement >50% of its length' },
  { id: 'sheath', group: 'on', l: 'Perineural optic sheath enhancement' },
  { id: 'disc', group: 'on', l: 'Optic disc edema' },
  { id: 'letm', group: 'cord', l: 'Longitudinally extensive myelitis (≥3 segments)' },
  { id: 'h', group: 'cord', l: 'Central cord lesion or H-sign' },
  { id: 'conus', group: 'cord', l: 'Conus lesion' },
  { id: 'fluffy', group: 'brain', l: 'Multiple ill-defined T2 lesions in supratentorial and often infratentorial white matter' },
  { id: 'deep', group: 'brain', l: 'Deep grey matter involvement' },
  { id: 'ctx', group: 'brain', l: 'Cortical lesion, with or without lesional and overlying meningeal enhancement' },
];
const groupOf = (c: MogCore): FeatGroup | null => (c === 'none' ? null : c === 'on' ? 'on' : c === 'myelitis' ? 'cord' : 'brain');
type Assay = 'fixed' | 'live' | 'notiter' | 'csf';
const TITERS = [0, 10, 20, 40, 80, 100, 160, 320, 1000, 2560];
interface MogState { core: MogCore; assay: Assay; titer: number; liveClear: boolean; aqp4Neg: boolean; feats: string[]; msExcluded: boolean; afterTx: boolean }
const MOG_DEFAULT: MogState = { core: 'on', assay: 'fixed', titer: 40, liveClear: false, aqp4Neg: true, feats: ['bil', 'sheath'], msExcluded: true, afterTx: false };
const MOG_PRESETS: Record<string, { l: string; s: MogState }> = {
  adem: { l: 'Child, ADEM, 1:1,000', s: { ...MOG_DEFAULT, core: 'adem', titer: 1000, feats: ['fluffy', 'deep'] } },
  on: { l: 'Adult ON, 1:40 + sheath enhancement', s: MOG_DEFAULT },
  bare: { l: 'Myelitis, 1:20, no features', s: { ...MOG_DEFAULT, core: 'myelitis', titer: 20, feats: [] } },
  csf: { l: 'Serum negative, CSF positive', s: { ...MOG_DEFAULT, core: 'myelitis', assay: 'csf', feats: ['conus', 'h'] } },
  late: { l: 'Tested after PLEX, negative', s: { ...MOG_DEFAULT, core: 'on', titer: 0, afterTx: true, feats: ['disc'] } },
};

function TiterScale({ titer, assay }: { titer: number; assay: Assay }) {
  const W = 340, x0 = 20, x1 = 320;
  const lx = (t: number) => x0 + ((Math.log10(Math.max(5, t)) - Math.log10(5)) / (Math.log10(2560) - Math.log10(5))) * (x1 - x0);
  const active = assay === 'fixed';
  const cat = D.mogFixedCategory(titer);
  return (
    <svg viewBox={`0 0 ${W} 74`} className="h-auto w-full" role="img" aria-label={`Fixed cell-based assay titre scale. ${active ? `Current titre ${titer ? `1:${titer}` : 'negative'}: ${cat === 'clear' ? 'clear positive' : cat === 'low' ? 'low positive' : 'negative'}.` : 'Not used for this assay.'}`}>
      <rect x={x0} y={22} width={lx(10) - x0} height={16} fill="currentColor" opacity={0.12} className="text-muted-foreground" />
      <rect x={lx(10)} y={22} width={lx(100) - lx(10)} height={16} fill="hsl(38 92% 50% / .3)" />
      <rect x={lx(100)} y={22} width={x1 - lx(100)} height={16} fill="hsl(150 60% 40% / .3)" />
      <g fontSize={8} fill="currentColor" className="text-muted-foreground">
        <text x={(x0 + lx(10)) / 2} y={17} textAnchor="middle">negative</text>
        <text x={(lx(10) + lx(100)) / 2} y={17} textAnchor="middle">low positive: needs more</text>
        <text x={(lx(100) + x1) / 2} y={17} textAnchor="middle">clear positive</text>
        {[10, 100, 1000].map((t) => (
          <g key={t}>
            <line x1={lx(t)} x2={lx(t)} y1={20} y2={42} stroke="currentColor" strokeOpacity={0.6} />
            <text x={lx(t)} y={52} textAnchor="middle">1:{t.toLocaleString('en-US')}</text>
          </g>
        ))}
      </g>
      {active && (
        <g>
          <path d={`M${lx(titer || 5)} 44 l-5 9 h10 z`} fill={cat === 'clear' ? GREEN : cat === 'low' ? AMBER : 'currentColor'} className="text-muted-foreground" />
          <text x={lx(titer || 5)} y={68} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor">{titer ? `1:${titer.toLocaleString('en-US')}` : 'neg'}</text>
        </g>
      )}
    </svg>
  );
}

function MogadTool() {
  const [s, setS] = useState<MogState>(MOG_DEFAULT);
  const set = (p: Partial<MogState>) => setS((o) => ({ ...o, ...p }));
  const g = groupOf(s.core);
  const feats = FEATS.filter((f) => f.group === g);
  const nSup = feats.filter((f) => s.feats.includes(f.id)).length;
  const serum: D.MogSerum = s.assay === 'fixed' ? D.mogFixedCategory(s.titer) : s.assay === 'live' ? (s.liveClear ? 'clear' : 'low') : s.assay === 'notiter' ? 'notiter' : 'neg';
  const r = D.mogad({ core: s.core !== 'none', serum, csfPos: s.assay === 'csf', aqp4Neg: s.aqp4Neg, supporting: nSup, msExcluded: s.msExcluded });
  const needSupport = serum !== 'clear' && !(serum === 'neg' && s.assay !== 'csf');
  return (
    <Frame id="mogad-criteria" title="MOGAD 2023 criteria" sub="A core demyelinating event, positive MOG-IgG by cell-based assay, and exclusion of a better diagnosis. The titre decides whether supporting features are needed." src={['dm-banwell2023', 'dm-mogtable', 'dm-alani2023', 'dm-voase2024']}>
      <Chips label="Presets" items={Object.entries(MOG_PRESETS).map(([v, p]) => ({ v, l: p.l }))} onPick={(v) => setS(MOG_PRESETS[v].s)} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Segmented label="A. Core clinical demyelinating event" value={s.core} onChange={(v) => set({ core: v })} options={MOG_CORES} />
          <Segmented label="B. MOG-IgG result" value={s.assay} onChange={(v) => set({ assay: v })} options={[{ v: 'fixed', l: 'Serum, fixed CBA titre' }, { v: 'live', l: 'Serum, live CBA' }, { v: 'notiter', l: 'Serum positive, no titre' }, { v: 'csf', l: 'Serum negative, CSF positive' }]} />
          {s.assay === 'fixed' && (
            <Slider label="Fixed CBA titre" value={Math.max(0, TITERS.indexOf(s.titer))} min={0} max={TITERS.length - 1} onChange={(v) => set({ titer: TITERS[Math.max(0, Math.min(TITERS.length - 1, Math.round(v)))] })} hint={s.titer ? `1:${s.titer.toLocaleString('en-US')}` : 'negative (<1:10)'} />
          )}
          {s.assay === 'live' && <Toggle label="Above the laboratory's clear-positive cut-off" on={s.liveClear} onChange={(v) => set({ liveClear: v })} hint="Live-assay cut-offs are assay-specific (criteria appendix)" />}
          <TiterScale titer={s.titer} assay={s.assay} />
          <Toggle label="AQP4-IgG negative" on={s.aqp4Neg} onChange={(v) => set({ aqp4Neg: v })} />
          <Toggle label="C. MS and other better diagnoses excluded" on={s.msExcluded} onChange={(v) => set({ msExcluded: v })} />
          <Toggle label="Tested after steroids, IVIG or plasma exchange" on={s.afterTx} onChange={(v) => set({ afterTx: v })} />
        </div>
        <div className="min-w-0 space-y-3">
          <div className="rounded-xl border p-2">
            <div className="mb-1 text-sm font-semibold">Supporting features {g ? `(${g === 'on' ? 'optic neuritis' : g === 'cord' ? 'myelitis' : 'brain, brainstem or cerebellum'})` : ''}</div>
            {g ? (
              <div className="space-y-1">
                {feats.map((f) => {
                  const on = s.feats.includes(f.id);
                  return (
                    <button key={f.id} type="button" role="switch" aria-checked={on} onClick={() => set({ feats: on ? s.feats.filter((x) => x !== f.id) : [...s.feats, f.id] })}
                      className={cn('flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition', on && 'border-teal-500 bg-teal-500/10')}>
                      <span aria-hidden className="mt-1 inline-block h-3 w-3 shrink-0 rounded-sm border" style={{ background: on ? TEAL : 'transparent', borderColor: on ? TEAL : undefined }} />
                      <span className="min-w-0">{f.l}</span>
                    </button>
                  );
                })}
                <div className="text-xs text-muted-foreground">{serum === 'clear' ? 'Clear positive: features support but are not required.' : needSupport ? `${nSup} selected; ≥1 needed with a low-positive, untitred or CSF-only result.` : 'Negative MOG-IgG: features alone cannot make the diagnosis.'}</div>
              </div>
            ) : <div className="text-sm text-muted-foreground">Choose a core event first.</div>}
          </div>
          <ul className="space-y-0.5 rounded-xl border p-2">
            <Check on={s.core !== 'none'}>A. Core demyelinating event</Check>
            <Check on={serum !== 'neg' || s.assay === 'csf'}>B. MOG-IgG positive ({s.assay === 'fixed' ? (serum === 'clear' ? 'clear' : serum === 'low' ? 'low' : 'negative') : s.assay === 'live' ? (s.liveClear ? 'clear, live CBA' : 'low, live CBA') : s.assay === 'notiter' ? 'no titre' : 'CSF only'})</Check>
            {needSupport && <Check on={s.aqp4Neg}>AQP4-IgG negative</Check>}
            {needSupport && <Check on={nSup >= 1}>≥1 supporting feature</Check>}
            <Check on={s.msExcluded}>C. Better diagnosis excluded</Check>
          </ul>
          <div aria-live="polite">
            <Verdict tone={r.met ? 'ok' : 'warn'} title={r.title}>
              {r.rule}
              {s.afterTx && !r.met && <div className="mt-1">Treatment can lower the titre: repeat serum MOG-IgG ≥3 months later.</div>}
              {s.core === 'adem' && <div className="mt-1">ADEM is the commonest MOGAD presentation in young children.</div>}
            </Verdict>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Test serum by live cell-based assay with full-length human MOG, ideally at the event and before treatment. The 1:10 and 1:100 cut-offs apply to the fixed cell-based assay.</p>
    </Frame>
  );
}

/* ───────────── MS vs NMOSD vs MOGAD lesion comparison + sorter */
type Dz = 'ms' | 'nmo' | 'mog';
type View = 'cord' | 'optic' | 'brain';
const DZ: { id: Dz; name: string; hue: number }[] = [
  { id: 'ms', name: 'MS', hue: 205 },
  { id: 'nmo', name: 'AQP4-NMOSD', hue: 280 },
  { id: 'mog', name: 'MOGAD', hue: 30 },
];
const CAPTION: Record<View, Record<Dz, string>> = {
  cord: {
    ms: 'Short (<3 segments), peripheral: dorsal or lateral white matter.',
    nmo: 'LETM (≥3 contiguous segments), central.',
    mog: 'Long or short; grey matter only (H-sign); conus often involved.',
  },
  optic: {
    ms: 'Short segment, often intraorbital, usually unilateral.',
    nmo: 'Long (>½ the nerve), posterior, intracranial segment and chiasm; severe, often incomplete recovery.',
    mog: 'Long, anterior intraorbital, perineural sheath enhancement, disc swelling; may be bilateral; usually good recovery.',
  },
  brain: {
    ms: 'Ovoid periventricular lesions perpendicular to the ventricles, juxtacortical and infratentorial; central vein sign.',
    nmo: 'Often normal; periependymal lesions around the ventricles, diencephalon (hypothalamus) and dorsal medulla (area postrema).',
    mog: 'Multiple fluffy ill-defined lesions, deep grey matter, cerebellar peduncle, cortical lesions.',
  },
};
function DzPanel({ dz, view }: { dz: Dz; view: View }) {
  const c = `hsl(${DZ.find((d) => d.id === dz)!.hue} 75% 50%)`;
  const les = { fill: c, fillOpacity: 0.75 };
  const outline = { fill: 'none', stroke: 'currentColor', strokeOpacity: 0.5, className: 'text-muted-foreground' };
  if (view === 'cord') {
    const span = dz === 'ms' ? [70, 82] : dz === 'nmo' ? [30, 118] : [104, 152];
    return (
      <svg viewBox="0 0 140 170" className="h-auto w-full" role="img" aria-label={`${dz} spinal cord pattern: ${CAPTION.cord[dz]}`}>
        <path d="M24 8 V138 Q24 158 31 164 Q38 158 38 138 V8" {...outline} />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={44} x2={52} y1={14 + i * 15} y2={14 + i * 15} stroke="currentColor" strokeOpacity={0.35} className="text-muted-foreground" />)}
        <rect x={dz === 'ms' ? 31 : 27} y={span[0]} width={dz === 'ms' ? 6 : 8} height={span[1] - span[0]} rx={3} {...les} />
        <text x={31} y={168} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{dz === 'mog' ? 'conus' : ''}</text>
        <g transform="translate(96 62)">
          <circle r={30} {...outline} />
          <path d="M-14 -16 Q-6 -2 -14 16 M14 -16 Q6 -2 14 16 M-10 0 H10" stroke="currentColor" strokeOpacity={0.45} strokeWidth={5} fill="none" strokeLinecap="round" className="text-muted-foreground" />
          {dz === 'ms' && <path d="M-6 30 L0 14 L8 29 Z" {...les} />}
          {dz === 'nmo' && <ellipse rx={20} ry={19} {...les} fillOpacity={0.55} />}
          {dz === 'mog' && <path d="M-14 -16 Q-6 -2 -14 16 M14 -16 Q6 -2 14 16 M-10 0 H10" stroke={c} strokeWidth={6} fill="none" strokeLinecap="round" />}
          <text y={44} fontSize={7} textAnchor="middle" fill="currentColor" className="text-muted-foreground">axial; dorsal down</text>
        </g>
      </svg>
    );
  }
  if (view === 'optic') {
    const seg = dz === 'ms' ? [52, 74] : dz === 'nmo' ? [74, 128] : [26, 82];
    return (
      <svg viewBox="0 0 140 120" className="h-auto w-full" role="img" aria-label={`${dz} optic nerve pattern: ${CAPTION.optic[dz]}`}>
        <circle cx={14} cy={60} r={12} {...outline} />
        {dz === 'mog' && <path d="M25 53 Q31 60 25 67" stroke={c} strokeWidth={3} fill="none" />}
        <line x1={26} x2={110} y1={60} y2={60} stroke="currentColor" strokeOpacity={0.35} strokeWidth={6} className="text-muted-foreground" />
        <line x1={82} x2={82} y1={46} y2={74} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="2 2" className="text-muted-foreground" />
        <path d="M110 60 L128 46 M110 60 L128 74" stroke="currentColor" strokeOpacity={0.35} strokeWidth={5} className="text-muted-foreground" />
        <line x1={seg[0]} x2={Math.min(seg[1], 110)} y1={60} y2={60} stroke={c} strokeWidth={6} strokeLinecap="round" />
        {dz === 'nmo' && <path d="M110 60 L122 51 M110 60 L122 69" stroke={c} strokeWidth={5} />}
        {dz === 'mog' && <g stroke={c} strokeWidth={1.5} strokeDasharray="3 2"><line x1={seg[0]} x2={seg[1]} y1={53} y2={53} /><line x1={seg[0]} x2={seg[1]} y1={67} y2={67} /></g>}
        <g fontSize={7} fill="currentColor" className="text-muted-foreground">
          <text x={50} y={40} textAnchor="middle">intraorbital</text>
          <text x={96} y={40} textAnchor="middle">canal/cranial</text>
          <text x={118} y={90} textAnchor="middle">chiasm</text>
          <text x={14} y={86} textAnchor="middle">eye</text>
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 140 120" className="h-auto w-full" role="img" aria-label={`${dz} brain pattern: ${CAPTION.brain[dz]}`}>
      <ellipse cx={66} cy={50} rx={58} ry={40} {...outline} />
      <path d="M40 54 Q66 30 94 52" stroke="currentColor" strokeOpacity={0.35} strokeWidth={6} fill="none" strokeLinecap="round" className="text-muted-foreground" />
      <rect x={76} y={84} width={11} height={32} rx={5} {...outline} />
      <ellipse cx={106} cy={92} rx={20} ry={13} {...outline} />
      {dz === 'ms' && (
        <g>
          {[[48, 40, -40], [62, 33, -15], [78, 35, 20], [90, 44, 45]].map(([x, y, a], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${a})`}><ellipse rx={2.6} ry={6} {...les} /><line y1={-6} y2={6} stroke="currentColor" strokeWidth={0.8} className="text-muted-foreground" /></g>
          ))}
          <circle cx={22} cy={36} r={3} {...les} />
          <circle cx={81} cy={96} r={3} {...les} />
        </g>
      )}
      {dz === 'nmo' && (
        <g>
          <ellipse cx={70} cy={66} rx={6} ry={4} {...les} />
          <path d="M42 56 Q66 36 92 54" stroke={c} strokeWidth={2} fill="none" strokeOpacity={0.8} />
          <circle cx={86} cy={106} r={3.5} {...les} />
          <text x={98} y={116} fontSize={7} fill="currentColor" className="text-muted-foreground">area postrema</text>
        </g>
      )}
      {dz === 'mog' && (
        <g>
          <ellipse cx={40} cy={42} rx={13} ry={9} {...les} fillOpacity={0.45} />
          <ellipse cx={70} cy={64} rx={8} ry={6} {...les} fillOpacity={0.5} />
          <ellipse cx={96} cy={86} rx={8} ry={5} {...les} fillOpacity={0.5} />
          <path d="M14 46 Q16 26 30 16" stroke={c} strokeWidth={3} fill="none" strokeOpacity={0.7} />
        </g>
      )}
    </svg>
  );
}
const CMP_ROWS: { l: string; v: Record<Dz, string> }[] = [
  { l: 'CSF oligoclonal bands', v: { ms: '>85%, persistent', nmo: '<15%, transient', mog: '<15%, transient' } },
  { l: 'CSF >50 cells/µL', v: { ms: 'Rare', nmo: '13-35%', mog: '~19%' } },
  { l: 'Sex ratio (F:M)', v: { ms: '~3:1', nmo: '~9:1', mog: 'Near equal' } },
  { l: 'Mean onset', v: { ms: '~32 y', nmo: '~40 y', mog: 'Children and adults; ADEM in young children' } },
  { l: 'Disability', v: { ms: 'Relapses plus progression (PIRA)', nmo: 'Attack-related, often incomplete recovery', mog: 'Attack-related, usually good recovery' } },
];
const SORT_B = DZ.map((d) => ({ id: d.id, label: d.name, hue: d.hue }));
const SORT_ITEMS = [
  { text: 'Two weeks of intractable hiccups and vomiting, normal endoscopy', bucket: 'nmo', why: 'Area postrema syndrome is a core characteristic of NMOSD (dorsal medulla lesion).' },
  { text: 'Bilateral optic neuritis with swollen discs and perineural sheath enhancement', bucket: 'mog', why: 'All three are MOGAD supporting features for optic neuritis.' },
  { text: 'Oligoclonal bands present in CSF on repeat testing', bucket: 'ms', why: 'Persistent OCB occur in >85% of MS and <15% of NMOSD or MOGAD, where they are transient.' },
  { text: 'Cord lesion confined to grey matter (H-sign) with conus involvement', bucket: 'mog', why: 'Central cord lesion or H-sign and conus lesions are MOGAD supporting features.' },
  { text: 'Short dorsal-column cord lesion spanning less than one segment', bucket: 'ms', why: 'MS cord lesions are short and peripheral.' },
  { text: 'Long optic nerve lesion reaching the chiasm with poor recovery', bucket: 'nmo', why: 'NMOSD optic neuritis is long, posterior and chiasmal, with often incomplete recovery.' },
  { text: 'Encephalopathy with large fluffy lesions in a 5-year-old', bucket: 'mog', why: 'ADEM is the commonest MOGAD presentation in young children.' },
  { text: 'Most white-matter lesions show a central vein', bucket: 'ms', why: 'The central vein sign supports MS (select-6 in the 2024 McDonald criteria).' },
  { text: 'Severe attack weeks after starting fingolimod or interferon beta', bucket: 'nmo', why: 'These MS drugs have been linked to severe NMOSD exacerbations.' },
  { text: 'Female-to-male ratio about 9:1 with onset near 40 y', bucket: 'nmo', why: 'AQP4-NMOSD has a strong female predominance and later onset than MS.' },
  { text: 'Slow worsening of gait over 2 years without relapses', bucket: 'ms', why: 'Relapse-independent progression is typical of MS; a progressive course is very uncommon in NMOSD and MOGAD.' },
  { text: 'Ovoid periventricular lesions perpendicular to the ventricles', bucket: 'ms', why: 'Periventricular lesions perpendicular to the ventricles are typical of MS.' },
];
function MsNmoMog() {
  const [view, setView] = useState<View>('cord');
  return (
    <div className="space-y-4">
      <Frame id="ms-nmo-mog" title="MS vs NMOSD vs MOGAD" sub="The same structure in the three diseases. Switch between spinal cord, optic nerve and brain; the table compares CSF, sex, age and recovery." src={['dm-alani2023', 'dm-fadda2022', 'dm-ipnd2015', 'dm-mogtable', 'dm-samara2025']}>
        <Segmented label="Structure" value={view} onChange={setView} options={[{ v: 'cord', l: 'Spinal cord' }, { v: 'optic', l: 'Optic nerve' }, { v: 'brain', l: 'Brain (sagittal)' }]} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {DZ.map((d) => (
            <figure key={d.id} className="min-w-0 rounded-xl border p-2" style={{ borderColor: `hsl(${d.hue} 60% 50% / .5)` }}>
              <figcaption className="mb-1 text-sm font-bold" style={{ color: `hsl(${d.hue} 60% 42%)` }}>{d.name}</figcaption>
              <DzPanel dz={d.id} view={view} />
              <p className="mt-1 text-xs" aria-live="polite">{CAPTION[view][d.id]}</p>
            </figure>
          ))}
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead><tr className="border-b"><th className="py-1 pr-2" scope="col">Feature</th>{DZ.map((d) => <th key={d.id} scope="col" className="py-1 pr-2" style={{ color: `hsl(${d.hue} 60% 42%)` }}>{d.name}</th>)}</tr></thead>
            <tbody>{CMP_ROWS.map((r) => <tr key={r.l} className="border-b last:border-0"><th scope="row" className="py-1 pr-2 font-medium">{r.l}</th>{DZ.map((d) => <td key={d.id} className="py-1 pr-2">{r.v[d.id]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </Frame>
      <Sorter id="ms-nmo-mog" title="Sort the clue: MS, NMOSD or MOGAD?" sub="One best fit for each clue." src={['dm-alani2023', 'dm-fadda2022', 'dm-holmoy2021', 'dm-ipnd2015', 'dm-samara2025']} buckets={SORT_B} items={SORT_ITEMS} />
    </div>
  );
}

export const TOOLS_DEMYEL: Record<string, () => ReactElement> = {
  'mcdonald': () => <McDonaldTool />,
  'relapse-check': () => <RelapseCheck />,
  'edss-steps': () => <EdssSteps />,
  'dmt-ladder': () => <DmtLadder />,
  'ipnd-nmosd': () => <IpndTool />,
  'mogad-criteria': () => <MogadTool />,
  'ms-nmo-mog': () => <MsNmoMog />,
};
