/* eslint-disable react-refresh/only-export-components */
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { cn } from '@/lib/utils';
import * as L from '@/lib/clinical/local';

/* ───────────────────────── shared bits */
const RED = 'hsl(0 72% 52%)';
const ORANGE = 'hsl(28 90% 52%)';
const BLUE = 'hsl(212 80% 52%)';
const TEAL = 'hsl(175 70% 38%)';
const PURPLE = 'hsl(275 65% 58%)';
const AMBER = 'hsl(42 92% 48%)';
const GREEN = 'hsl(145 60% 40%)';
const GRAY = 'hsl(220 10% 55%)';

const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Chips<K extends string>({ items, onPick, label, active }: { items: { v: K; l: string }[]; onPick: (v: K) => void; label: string; active?: K | null }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} aria-pressed={active === p.v}
          className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5', active === p.v && 'border-primary bg-primary/10')}>
          {p.l}
        </button>
      ))}
    </div>
  );
}

/** A tappable finding with an on/off state. */
function Pick({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('w-full rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className="font-medium">{label}</span>
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </button>
  );
}

function Legend({ items }: { items: { c: string; l: string; hatch?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.l} className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: i.hatch ? `repeating-linear-gradient(45deg, ${i.c} 0 2px, transparent 2px 4px)` : i.c, border: `1px solid ${i.c}` }} />
          {i.l}
        </span>
      ))}
    </div>
  );
}

/* ───────────── Body figure (front view; the patient's right is on the viewer's left) */
type Mark = 'umn' | 'lmn' | 'sens' | 'pain' | 'vib' | 'ataxia' | 'move' | 'fatigue' | 'cn';
const MARK_STYLE: Record<Mark, { c: string; hatch?: boolean; l: string }> = {
  umn: { c: RED, l: 'Weakness, upper motor neuron' },
  lmn: { c: ORANGE, l: 'Weakness, lower motor neuron' },
  sens: { c: BLUE, hatch: true, l: 'All sensation lost' },
  pain: { c: PURPLE, hatch: true, l: 'Pain and temperature lost' },
  vib: { c: TEAL, hatch: true, l: 'Position and vibration lost' },
  ataxia: { c: AMBER, hatch: true, l: 'Ataxia' },
  move: { c: GREEN, l: 'Movement disorder' },
  fatigue: { c: 'hsl(330 70% 55%)', l: 'Fatigable weakness' },
  cn: { c: 'hsl(190 80% 42%)', l: 'Cranial nerve deficit' },
};
type BodyRegion = 'face' | L.Region;
const RPTS: Record<BodyRegion, [number, number][]> = {
  face: [],
  neck: [[53, 31], [60, 31], [60, 38], [53, 38]],
  chestU: [[40, 38], [60, 38], [60, 70], [41, 70]],
  chestL: [[41, 70], [60, 70], [60, 95], [42, 95]],
  abd: [[42, 95], [60, 95], [60, 118], [42, 120]],
  saddle: [[53, 117], [60, 117], [60, 130]],
  armU: [[40, 40], [33, 42], [25, 78], [32, 80]],
  armF: [[25, 78], [32, 80], [25, 114], [18, 112]],
  hand: [[18, 112], [25, 114], [23, 128], [14, 126]],
  thigh: [[43, 120], [59, 121], [57, 168], [45, 168]],
  leg: [[45, 168], [57, 168], [55, 203], [47, 203]],
  foot: [[47, 203], [55, 203], [55, 211], [39, 211]],
};
const BODY_REGIONS = Object.keys(RPTS) as BodyRegion[];
const mirror = (p: [number, number][]): [number, number][] => p.map(([x, y]) => [120 - x, y]);
const poly = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(' ');
const facePath = (side: 'R' | 'L') => (side === 'R' ? 'M60,5 A13,13 0 0,0 60,31 Z' : 'M60,5 A13,13 0 0,1 60,31 Z');
type BodyMarks = Partial<Record<`${BodyRegion}_${'R' | 'L'}`, Mark[]>>;

function Body({ marks, title, className }: { marks: BodyMarks; title: string; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const shape = (r: BodyRegion, side: 'R' | 'L', props: Record<string, string | number>) =>
    r === 'face' ? <path d={facePath(side)} {...props} /> : <polygon points={poly(side === 'R' ? RPTS[r] : mirror(RPTS[r]))} {...props} />;
  return (
    <svg viewBox="0 0 120 222" className={cn('h-auto w-full', className)} role="img" aria-label={title}>
      <title>{title}</title>
      <defs>
        {(Object.keys(MARK_STYLE) as Mark[]).filter((m) => MARK_STYLE[m].hatch).map((m) => (
          <pattern key={m} id={`${uid}-${m}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" fill={MARK_STYLE[m].c} fillOpacity={0.12} />
            <line x1="0" y1="0" x2="0" y2="4" stroke={MARK_STYLE[m].c} strokeWidth="2" />
          </pattern>
        ))}
      </defs>
      {(['R', 'L'] as const).flatMap((side) => BODY_REGIONS.map((r) => {
        const ms = marks[`${r}_${side}`] ?? [];
        return (
          <g key={`${r}${side}`}>
            {shape(r, side, { fill: 'currentColor', className: 'text-muted-foreground', fillOpacity: 0.13, stroke: 'currentColor', strokeOpacity: 0.35, strokeWidth: 0.6 })}
            {ms.map((m) => <g key={m}>{shape(r, side, { fill: MARK_STYLE[m].hatch ? `url(#${uid}-${m})` : MARK_STYLE[m].c, fillOpacity: MARK_STYLE[m].hatch ? 1 : 0.6 })}</g>)}
          </g>
        );
      }))}
      <line x1={60} y1={4} x2={60} y2={214} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.25} strokeDasharray="2 2" />
      <text x={6} y={12} fontSize={9} fontWeight={700} fill="currentColor">R</text>
      <text x={108} y={12} fontSize={9} fontWeight={700} fill="currentColor">L</text>
    </svg>
  );
}
const add = (m: BodyMarks, regions: BodyRegion[], side: 'R' | 'L' | 'both', mark: Mark) => {
  const sides: ('R' | 'L')[] = side === 'both' ? ['R', 'L'] : [side];
  for (const s of sides) for (const r of regions) {
    const k = `${r}_${s}` as const;
    if (!(m[k] ?? []).includes(mark)) m[k] = [...(m[k] ?? []), mark];
  }
  return m;
};
const ARM: BodyRegion[] = ['armU', 'armF', 'hand'];
const LEG: BodyRegion[] = ['thigh', 'leg', 'foot'];
const TRUNK: BodyRegion[] = ['chestU', 'chestL', 'abd'];

/* ═════════════════════════ Topic 1: lesion localization */

/* ───────────── 1. Lesion localizer (showpiece) */
interface LevelPattern { marks: (s: 'R' | 'L', c: 'R' | 'L') => BodyMarks; weakness: string; sensory: string; reflexes: string; extras: string[]; why: string; bilateral?: boolean; example: string }
const LEVEL_PATTERNS: Record<L.LevelId, LevelPattern> = {
  cortex: {
    marks: (_s, c) => add(add({}, ['face', ...ARM], c, 'umn'), ['face', ...ARM], c, 'sens'),
    weakness: 'Contralateral face and arm more than leg (MCA); leg more than arm with ACA', sensory: 'Contralateral cortical sensory loss: astereognosis, agraphesthesia, extinction', reflexes: 'Contralateral brisk reflexes and extensor plantar (after the acute phase)',
    extras: ['Dominant (usually left): aphasia', 'Non-dominant (usually right): neglect, anosognosia', 'Contralateral homonymous field defect if the radiations are involved', 'Eyes deviate toward the lesion; seizures point here'],
    why: 'The motor strip is laid out like a map: face and hand laterally (MCA), leg medially (ACA). Cortical lesions add "cortical" signs no lower lesion can produce.', example: 'MCA stroke, tumour, abscess',
  },
  capsule: {
    marks: (_s, c) => add({}, ['face', ...ARM, ...TRUNK, ...LEG], c, 'umn'),
    weakness: 'Contralateral face, arm and leg equally (dense hemiparesis)', sensory: 'Normal in a pure motor lacune; hemisensory loss if the thalamus is also hit', reflexes: 'Contralateral hyperreflexia and extensor plantar',
    extras: ['No aphasia, neglect or field cut', 'Lacunar syndromes: pure motor, ataxic hemiparesis, dysarthria-clumsy hand, sensorimotor'],
    why: 'All corticospinal and corticobulbar fibres for half the body pass through a few millimetres of the posterior limb, so a small lesion paralyses face, arm and leg equally.', example: 'Lacunar infarct (lenticulostriate arteries)',
  },
  thalamus: {
    marks: (_s, c) => add({}, ['face', 'neck', ...ARM, ...TRUNK, ...LEG], c, 'sens'),
    weakness: 'Little or none (mild if the adjacent capsule is involved)', sensory: 'Contralateral loss of ALL modalities over face, arm, trunk and leg, splitting the midline', reflexes: 'Usually normal',
    extras: ['Later: central post-stroke pain (Dejerine-Roussy)', 'Paramedian thalamic infarct: drowsiness, vertical gaze palsy, amnesia'],
    why: 'VPL relays the body and VPM the face; every ascending sensory modality synapses here before the cortex.', example: 'Thalamic lacune, hemorrhage',
  },
  bg: {
    marks: (_s, c) => add({}, [...ARM, ...LEG], c, 'move'),
    weakness: 'None', sensory: 'Normal', reflexes: 'Normal',
    extras: ['Contralateral parkinsonism (rest tremor, rigidity, bradykinesia) or chorea', 'Subthalamic nucleus lesion: contralateral hemiballismus'],
    why: 'Basal ganglia loops modulate the motor cortex of the same hemisphere, which drives the opposite body.', example: 'Parkinson disease, Huntington disease, small vessel stroke',
  },
  cerebellum: {
    marks: (s) => add({}, [...ARM, ...LEG], s, 'ataxia'),
    weakness: 'None', sensory: 'Normal', reflexes: 'Normal or pendular; hypotonia',
    extras: ['Ipsilateral dysmetria, intention tremor, dysdiadochokinesia', 'Midline (vermis): truncal and gait ataxia with normal limb tests', 'Nystagmus, scanning dysarthria'],
    why: 'The cerebellar output crosses in the midbrain and the corticospinal tract crosses again in the medulla: double crossing makes cerebellar signs ipsilateral.', example: 'Cerebellar stroke or hemorrhage, MS, alcohol (vermis)',
  },
  midbrain: {
    marks: (s, c) => add(add({}, ['face', ...ARM, ...TRUNK, ...LEG], c, 'umn'), ['face'], s, 'cn'),
    weakness: 'Contralateral hemiparesis (cerebral peduncle)', sensory: 'Usually spared in Weber syndrome', reflexes: 'Contralateral hyperreflexia',
    extras: ['Ipsilateral CN III palsy: ptosis, eye down and out, dilated pupil (Weber)', 'Dorsal midbrain (Parinaud): upgaze palsy, light-near dissociation, convergence-retraction nystagmus'],
    why: 'The CN III fascicle runs through the cerebral peduncle, so one lesion hits an ipsilateral cranial nerve and the not-yet-crossed corticospinal tract.', example: 'Paramedian midbrain infarct (PCA perforators)',
  },
  pons: {
    marks: (s, c) => add(add({}, [...ARM, ...TRUNK, ...LEG], c, 'umn'), ['face'], s, 'lmn'),
    weakness: 'Contralateral arm and leg', sensory: 'Usually spared (ventral lesion)', reflexes: 'Contralateral hyperreflexia',
    extras: ['Ipsilateral LMN facial palsy and/or lateral rectus palsy (Millard-Gubler)', 'Bilateral ventral pons: locked-in syndrome (vertical eye movements kept)', 'INO, one-and-a-half syndrome (dorsal pons)'],
    why: 'CN VI and VII nuclei sit in the pons beside the descending corticospinal fibres, giving the classic crossed syndrome.', example: 'Basilar branch infarct, MS',
  },
  medulla: {
    marks: (s, c) => add(add(add({}, ['face'], s, 'pain'), ['neck', ...ARM, ...TRUNK, ...LEG], c, 'pain'), [...ARM, ...LEG], s, 'ataxia'),
    weakness: 'None in lateral medullary syndrome (medial medullary: contralateral hemiparesis + ipsilateral tongue)', sensory: 'Ipsilateral face and contralateral body loss of pain and temperature', reflexes: 'Normal',
    extras: ['Ipsilateral Horner syndrome', 'Dysphagia and hoarseness (nucleus ambiguus)', 'Vertigo, nystagmus, ipsilateral limb ataxia', 'Hiccups'],
    why: 'In the lateral medulla the spinal trigeminal nucleus (ipsilateral face) lies next to the already crossed spinothalamic tract (contralateral body).', example: 'Vertebral or PICA occlusion; vertebral dissection in the young',
  },
  cord: {
    bilateral: true,
    marks: () => add(add(add({}, ['armU'], 'both', 'lmn'), ['armF', 'hand', ...TRUNK, ...LEG, 'saddle'], 'both', 'umn'), ['armF', 'hand', ...TRUNK, ...LEG, 'saddle'], 'both', 'sens'),
    weakness: 'Bilateral below the level (here a C5 lesion), LMN at the level', sensory: 'Sensory level: all modalities lost below it', reflexes: 'Hyperreflexia and extensor plantars below; reduced reflex at the level (biceps here)',
    extras: ['Bladder and bowel dysfunction', 'Acute: spinal shock (flaccid, areflexic) for days to weeks', 'Neurogenic shock with injuries above about T6'],
    why: 'Every long tract crosses the lesion, so both sides lose function below it, while the anterior horn cells at that segment give LMN signs at the level.', example: 'Trauma, epidural metastasis or abscess, transverse myelitis',
  },
  horn: {
    marks: (s) => add({}, ['armF', 'hand'], s, 'lmn'),
    weakness: 'Asymmetric, focal, LMN: often starts in one hand or foot', sensory: 'Normal', reflexes: 'Reduced in weak segments (in ALS: brisk reflexes in wasted limbs = UMN + LMN)',
    extras: ['Fasciculations and atrophy', 'Bulbar fasciculations of the tongue', 'Children: spinal muscular atrophy (SMN1); poliomyelitis or acute flaccid myelitis'],
    why: 'Only the motor neuron is lost; every sensory pathway is intact.', example: 'ALS, SMA, poliomyelitis, acute flaccid myelitis',
  },
  root: {
    marks: (s) => add(add({}, ['leg'], s, 'lmn'), ['leg', 'foot'], s, 'sens'),
    weakness: 'Myotomal (here L5: big-toe extension, dorsiflexion, foot inversion, hip abduction)', sensory: 'Dermatomal (L5: lateral leg and dorsum of foot)', reflexes: 'The reflex of that root falls (L5 has no reliable one)',
    extras: ['Radiating pain made worse by stretch (straight-leg raise) or neck movement (Spurling)', 'Back or neck pain'],
    why: 'A root carries one dermatome, one myotome and one reflex arc; a single root lesion matches all three.', example: 'Disc herniation, foraminal stenosis, zoster',
  },
  plexus: {
    marks: (s) => add(add({}, [...ARM], s, 'lmn'), [...ARM], s, 'sens'),
    weakness: 'One limb, beyond a single root or nerve', sensory: 'Patchy, matching several nerves', reflexes: 'Reduced in the limb',
    extras: ['Neuralgic amyotrophy: severe shoulder pain, then weakness', 'Birth brachial plexus injury: Erb (C5-C6) waiter tip; Klumpke (C8-T1) with Horner', 'Radiation plexopathy, tumour (Pancoast)'],
    why: 'Roots mix in the plexus, so deficits cross both dermatomal and peripheral-nerve boundaries but stay in one limb.', example: 'Neuralgic amyotrophy, trauma, tumour',
  },
  nerve: {
    bilateral: true,
    marks: () => add(add({}, ['foot', 'leg'], 'both', 'lmn'), ['foot', 'leg', 'hand'], 'both', 'sens'),
    weakness: 'Distal, symmetric (toe and ankle first)', sensory: 'Stocking-glove loss, length-dependent', reflexes: 'Ankle jerks lost first',
    extras: ['Mononeuropathy: one nerve territory (carpal tunnel, fibular nerve at the fibular head)', 'Demyelinating (GBS, CIDP): proximal and distal weakness with global areflexia'],
    why: 'Axonal polyneuropathies fail first at the ends of the longest axons, so feet before hands.', example: 'Diabetes, alcohol, B12, chemotherapy, GBS',
  },
  nmj: {
    bilateral: true,
    marks: () => add({}, ['face', 'neck', 'armU', 'thigh'], 'both', 'fatigue'),
    weakness: 'Fatigable: ptosis, diplopia, bulbar, neck and proximal limbs', sensory: 'Normal', reflexes: 'Normal (myasthenia); reduced but increase after exercise (Lambert-Eaton)',
    extras: ['Worse at the end of the day, better with rest', 'Pupils normal in myasthenia (dilated, poorly reactive in botulism)', 'Infant botulism: constipation, weak cry, poor feeding, descending weakness'],
    why: 'Transmission fails with repeated firing; nerves and muscles themselves are normal.', example: 'Myasthenia gravis, Lambert-Eaton, botulism',
  },
  muscle: {
    bilateral: true,
    marks: () => add({}, ['neck', 'armU', 'thigh'], 'both', 'lmn'),
    weakness: 'Proximal, symmetric (rising from a chair, combing hair), neck flexors', sensory: 'Normal', reflexes: 'Normal until weakness is severe',
    extras: ['Raised CK in necrotizing and inflammatory myopathies and dystrophies', 'Gowers sign in a boy: Duchenne muscular dystrophy', 'Myalgia, dark urine: rhabdomyolysis'],
    why: 'Large proximal muscles carry the most load and fail first; there is no sensory pathway in muscle.', example: 'Inflammatory myopathy, statin myopathy, Duchenne dystrophy',
  },
};
const TIER_HUE: Record<string, number> = { brain: 265, stem: 215, cord: 175, pns: 35 };
const FINDING_PRESETS: Record<string, { name: string; ids: string[] }> = {
  mca: { name: 'Right face-arm weakness + aphasia', ids: ['faceArm', 'aphasia', 'umnSigns'] },
  lacune: { name: 'Pure motor hemiparesis', ids: ['faceArmLegEqual', 'umnSigns', 'noSens'] },
  weber: { name: 'Ptosis + opposite hemiparesis', ids: ['crossed', 'cn3', 'umnSigns'] },
  wallenberg: { name: 'Hoarse, ataxic, crossed pain loss', ids: ['crossed', 'bulbar', 'ataxiaIpsi'] },
  cord: { name: 'Back pain, legs weak, sensory level', ids: ['sensLevel', 'bilatLegsUmn', 'umnSigns'] },
  mg: { name: 'Droopy lids by evening', ids: ['fatigable', 'noSens'] },
  l5: { name: 'Sciatica with foot drop', ids: ['dermatomal', 'lmnSigns'] },
  pn: { name: 'Burning feet, lost ankle jerks', ids: ['stocking', 'lmnSigns'] },
};

function Ladder({ selected, onSelect, scores }: { selected: L.LevelId | null; onSelect: (id: L.LevelId) => void; scores?: Record<string, number> }) {
  const rowH = 24, top = 8;
  const max = scores ? Math.max(1, ...Object.values(scores)) : 1;
  return (
    <svg viewBox={`0 0 240 ${top + L.LEVELS.length * rowH + 6}`} className="h-auto w-full" role="group" aria-label="Neuraxis levels">
      {/* schematic neuraxis on the left */}
      <ellipse cx={22} cy={top + rowH * 2.5} rx={16} ry={rowH * 2.6} fill={`hsl(${TIER_HUE.brain} 60% 55% / .15)`} stroke={`hsl(${TIER_HUE.brain} 60% 55%)`} />
      <rect x={16} y={top + rowH * 5} width={12} height={rowH * 3} rx={5} fill={`hsl(${TIER_HUE.stem} 60% 55% / .2)`} stroke={`hsl(${TIER_HUE.stem} 60% 55%)`} />
      <rect x={19} y={top + rowH * 8} width={6} height={rowH * 2} rx={3} fill={`hsl(${TIER_HUE.cord} 60% 45% / .2)`} stroke={`hsl(${TIER_HUE.cord} 60% 45%)`} />
      <path d={`M22,${top + rowH * 10} L22,${top + rowH * 14.6} L36,${top + rowH * 14.6}`} fill="none" stroke={`hsl(${TIER_HUE.pns} 80% 50%)`} strokeWidth={2} />
      {L.LEVELS.map((lv, i) => {
        const y = top + i * rowH;
        const on = selected === lv.id;
        const sc = scores?.[lv.id] ?? 0;
        const hue = TIER_HUE[lv.tier];
        return (
          <g key={lv.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${lv.name}${scores ? `, score ${sc}` : ''}`}
            onClick={() => onSelect(lv.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(lv.id); } }}
            className="cursor-pointer focus:outline-none">
            <rect x={44} y={y + 1} width={192} height={rowH - 3} rx={6} fill={on ? `hsl(${hue} 70% 50% / .25)` : `hsl(${hue} 60% 50% / .07)`} stroke={on ? `hsl(${hue} 70% 45%)` : 'transparent'} strokeWidth={1.5} />
            {scores && sc > 0 && <rect x={150} y={y + 5} width={(80 * sc) / max} height={rowH - 11} rx={3} fill={`hsl(${hue} 70% 50% / .55)`} />}
            {scores && sc < 0 && <rect x={150} y={y + 9} width={Math.min(80, 8 * -sc)} height={rowH - 19} rx={2} fill={GRAY} fillOpacity={0.4} />}
            <text x={52} y={y + rowH / 2 + 3} fontSize={10.5} fontWeight={on ? 700 : 500} fill="currentColor">{lv.short}</text>
            {scores && <text x={232} y={y + rowH / 2 + 3} fontSize={9} textAnchor="end" fill="currentColor" className="tabular-nums">{sc}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function LocalizerTool() {
  const [mode, setMode] = useState<'level' | 'findings'>('level');
  const [lvl, setLvl] = useState<L.LevelId>('cortex');
  const [side, setSide] = useState<'R' | 'L'>('L');
  const [picked, setPicked] = useState<string[]>(FINDING_PRESETS.mca.ids);
  const pat = LEVEL_PATTERNS[lvl];
  const contra = side === 'R' ? 'L' : 'R';
  const marks = pat.marks(side, contra);
  const ranked = useMemo(() => L.rankLevels(picked), [picked]);
  const scores = Object.fromEntries(ranked.map((r) => [r.id, r.score]));
  const top = ranked.filter((r) => r.score > 0).slice(0, 3);
  const F = Object.fromEntries(L.FINDINGS.map((f) => [f.id, f]));
  const name = (id: L.LevelId) => L.LEVELS.find((l) => l.id === id)!.name;
  const sideWord = (s: 'R' | 'L') => (s === 'R' ? 'right' : 'left');
  return (
    <Frame id="lesion-localizer" title="Lesion localizer: the neuraxis ladder" sub="Ask 'where is the lesion?' before 'what is it?'. Tap a level to see its signature, or tick findings to rank the levels." src={['lc-isncsci2019', 'lc-lees2019', 'lc-kattah2009']}>
      <Segmented label="Mode" value={mode} onChange={setMode} options={[{ v: 'level', l: 'Level → pattern' }, { v: 'findings', l: 'Findings → level' }]} />
      {mode === 'level' ? (
        <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="min-w-0">
            <Ladder selected={lvl} onSelect={setLvl} />
            <div className="mt-2">
              {pat.bilateral ? <p className="text-xs text-muted-foreground">This level is shown as a bilateral (or diffuse) process.</p>
                : <Segmented label="Side of the lesion" value={side} onChange={setSide} options={[{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }]} />}
            </div>
          </div>
          <div className="min-w-0">
            <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-3">
              <Body marks={marks} title={`Deficits from a ${pat.bilateral ? '' : `${sideWord(side)} `}${name(lvl)} lesion`} />
              <div className="space-y-2 text-sm" aria-live="polite">
                <div className="font-semibold">{pat.bilateral ? name(lvl) : `${name(lvl)}, ${sideWord(side)}`}</div>
                <div><span className="text-xs font-semibold uppercase text-muted-foreground">Weakness</span><div>{pat.weakness}</div></div>
                <div><span className="text-xs font-semibold uppercase text-muted-foreground">Sensation</span><div>{pat.sensory}</div></div>
                <div><span className="text-xs font-semibold uppercase text-muted-foreground">Reflexes</span><div>{pat.reflexes}</div></div>
              </div>
            </div>
            <Legend items={[...new Set(Object.values(marks).flat())].map((m) => ({ c: MARK_STYLE[m as Mark].c, l: MARK_STYLE[m as Mark].l, hatch: MARK_STYLE[m as Mark].hatch }))} />
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">{pat.extras.map((e) => <li key={e}>{e}</li>)}</ul>
            <div className="mt-2 rounded-xl bg-muted/60 p-2.5 text-sm"><b>Why: </b>{pat.why} <span className="text-muted-foreground">Typical causes: {pat.example}.</span></div>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <Chips label="Patients" onPick={(k) => setPicked(FINDING_PRESETS[k].ids)} items={Object.entries(FINDING_PRESETS).map(([v, p]) => ({ v, l: p.name }))} />
          <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {L.FINDINGS.map((f) => (
                <Pick key={f.id} label={f.label} on={picked.includes(f.id)} onChange={(v) => setPicked(v ? [...picked, f.id] : picked.filter((x) => x !== f.id))} />
              ))}
            </div>
            <div className="min-w-0">
              <Ladder selected={top[0]?.id ?? null} onSelect={(id) => { setLvl(id); setMode('level'); }} scores={scores} />
              <p className="text-xs text-muted-foreground">Bars: weighted support from your findings; grey stubs count against. Tap a level to open its pattern.</p>
            </div>
          </div>
          <div aria-live="polite">
            {picked.length === 0 ? <Verdict tone="info" title="Tick at least one finding" /> : top.length === 0 ? <Verdict tone="warn" title="No level fits these findings" >Check for two lesions or a diffuse process (metabolic, toxic, functional).</Verdict> : (
              <div className="space-y-2">
                {top.map((r, i) => (
                  <Verdict key={r.id} tone={i === 0 ? 'ok' : 'info'} title={`${i + 1}. ${name(r.id)} (score ${r.score})`}>
                    <ul className="list-disc pl-5">
                      {r.plus.map((p) => <li key={p}><b>{F[p].label}:</b> {F[p].why}</li>)}
                      {r.minus.map((p) => <li key={p} className="opacity-80">Against: {F[p].label.toLowerCase()}.</li>)}
                    </ul>
                  </Verdict>
                ))}
                <p className="text-xs text-muted-foreground">If no single level explains every finding, consider more than one lesion (MS, metastases, vasculitis) or a diffuse process. Weights are a teaching heuristic, not a validated score.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ───────────── 2. UMN vs LMN sorter */
function UmnLmnTool() {
  return (
    <Sorter id="umn-lmn" title="UMN or LMN?" sub="Sort each sign. ALS is the disease that shows both." src={['lc-lees2019', 'lc-isncsci2019']}
      buckets={[{ id: 'umn', label: 'Upper motor neuron', hue: 0, hint: 'Cortex → cord' }, { id: 'lmn', label: 'Lower motor neuron', hue: 30, hint: 'Anterior horn → nerve' }, { id: 'both', label: 'Either', hue: 220, hint: 'Not discriminating' }]}
      items={[
        { text: 'Spastic catch that gives way (clasp-knife)', bucket: 'umn', why: 'Velocity-dependent spasticity comes from loss of descending inhibition of the stretch reflex.' },
        { text: 'Fasciculations', bucket: 'lmn', why: 'Spontaneous firing of a motor unit from an irritable or dying lower motor neuron.' },
        { text: 'Extensor plantar (Babinski)', bucket: 'umn', why: 'Consistent great-toe dorsiflexion is a corticospinal tract sign.' },
        { text: 'Marked early wasting', bucket: 'lmn', why: 'Muscle loses its trophic nerve supply; UMN lesions cause only late disuse atrophy.' },
        { text: 'Weakness', bucket: 'both', why: 'Both cause weakness; its distribution and the other signs decide the level.' },
        { text: 'Hoffmann sign (thumb flexes when the middle fingernail is flicked)', bucket: 'umn', why: 'A finger-flexor stretch reflex released by a corticospinal lesion above C5-C6.' },
        { text: 'Absent reflexes with flaccid tone', bucket: 'lmn', why: 'The reflex arc is broken (or the cord is in spinal shock).' },
        { text: 'Pyramidal pattern: arm extensors and leg flexors weakest', bucket: 'umn', why: 'Corticospinal weakness affects antigravity-opposing muscles most: arm extensors, leg flexors.' },
        { text: 'Sustained ankle clonus', bucket: 'umn', why: 'Clonus is the only reflex finding that is always abnormal: grade 4 on the NINDS scale.' },
        { text: 'Weakness in one myotome', bucket: 'lmn', why: 'A myotome is the territory of one root (LMN).' },
        { text: 'Pronator drift', bucket: 'umn', why: 'Subtle corticospinal weakness: the arm pronates and drifts down with eyes closed.' },
        { text: 'Dysarthria', bucket: 'both', why: 'Spastic (pseudobulbar, UMN) or flaccid (bulbar, LMN) dysarthria both occur.' },
      ]}
    />
  );
}

/* ───────────── 3. Aphasia classifier with a lateral brain figure */
const APHASIA: Record<L.AphasiaId, { name: string; site: string; areas: string[]; sample: string; also: string }> = {
  broca: { name: 'Broca (expressive)', site: 'Left inferior frontal gyrus (frontal operculum), superior MCA division', areas: ['broca'], sample: '"Walk… dog… park."', also: 'Right face-arm weakness common; frustrated because insight is kept.' },
  wernicke: { name: 'Wernicke (receptive)', site: 'Left posterior superior temporal gyrus, inferior MCA division', areas: ['wernicke'], sample: '"The pilfer sat on the larbeny and spoke the morning tree."', also: 'Often no weakness; may be mistaken for confusion or psychosis; poor insight.' },
  conduction: { name: 'Conduction', site: 'Left supramarginal gyrus / arcuate fasciculus region', areas: ['arcuate'], sample: 'Fluent, understands, but "no ifs, ands or buts" comes out garbled.', also: 'Phonemic paraphasias with repeated self-correction.' },
  global: { name: 'Global', site: 'Large left perisylvian lesion (whole MCA)', areas: ['broca', 'wernicke', 'arcuate'], sample: 'Almost no speech, does not follow commands.', also: 'Usually dense right hemiparesis: proximal MCA or ICA occlusion.' },
  tcm: { name: 'Transcortical motor', site: 'Left frontal, anterior or superior to Broca area (ACA-MCA watershed or ACA)', areas: ['tcm'], sample: 'Little spontaneous speech, but repeats a long sentence perfectly.', also: 'Repetition preserved because the perisylvian loop is intact.' },
  tcs: { name: 'Transcortical sensory', site: 'Left temporo-parieto-occipital junction (MCA-PCA watershed)', areas: ['tcs'], sample: 'Fluent, echoes your question, does not understand it.', also: 'Echolalia; comprehension poor, repetition good.' },
  mixed: { name: 'Mixed transcortical (isolation of the speech area)', site: 'Both watershed zones, sparing the perisylvian loop', areas: ['tcm', 'tcs'], sample: 'Repeats words back, says little else, understands little.', also: 'Hypoperfusion or carbon monoxide injury of the border zones.' },
  anomic: { name: 'Anomic', site: 'Anywhere in the language network (often angular gyrus or temporal); also recovery stage of other aphasias', areas: ['anomic'], sample: '"You know, the thing you write with…"', also: 'Least localizing; also early Alzheimer disease.' },
  none: { name: 'No aphasia on these tests', site: 'Check reading, writing and naming of low-frequency items', areas: [], sample: 'Normal fluency, comprehension, repetition and naming.', also: 'Dysarthria is a motor speech disorder, not aphasia.' },
};
const AREAS: Record<string, ReactNode> = {
  broca: <ellipse cx={92} cy={102} rx={20} ry={14} />,
  wernicke: <ellipse cx={192} cy={118} rx={24} ry={13} />,
  arcuate: <path d="M100,92 C130,70 175,72 192,104" strokeWidth={10} fill="none" />,
  tcm: <ellipse cx={86} cy={64} rx={22} ry={14} />,
  tcs: <ellipse cx={222} cy={88} rx={22} ry={15} />,
  anomic: <ellipse cx={208} cy={98} rx={14} ry={10} />,
};
function BrainLateral({ active }: { active: string[] }) {
  return (
    <svg viewBox="0 0 300 190" className="h-auto w-full" role="img" aria-label={`Left hemisphere, lateral view; highlighted: ${active.join(', ') || 'none'}`}>
      <path d="M40,110 C30,60 80,20 150,18 C225,16 275,55 270,105 C268,135 245,150 220,150 C205,165 170,168 150,160 C125,170 95,160 85,140 C60,140 45,130 40,110 Z" fill="currentColor" className="text-muted-foreground" fillOpacity={0.1} stroke="currentColor" strokeOpacity={0.5} />
      <path d="M78,120 C110,112 150,110 215,104" fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />
      <path d="M150,20 C146,50 140,80 132,110" fill="none" stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 3" />
      <text x={60} y={40} fontSize={10} fill="currentColor" opacity={0.7}>Frontal</text>
      <text x={200} y={45} fontSize={10} fill="currentColor" opacity={0.7}>Parietal</text>
      <text x={150} y={150} fontSize={10} fill="currentColor" opacity={0.7}>Temporal</text>
      <text x={250} y={125} fontSize={10} fill="currentColor" opacity={0.7}>Occ.</text>
      <text x={133} y={32} fontSize={8} fill="currentColor" opacity={0.6}>central sulcus</text>
      <text x={160} y={102} fontSize={8} fill="currentColor" opacity={0.6}>Sylvian fissure</text>
      {Object.entries(AREAS).map(([k, el]) => (
        <g key={k} fill={active.includes(k) ? RED : 'transparent'} fillOpacity={0.5} stroke={active.includes(k) ? RED : GRAY} strokeOpacity={active.includes(k) ? 0.9 : 0.35} strokeDasharray={active.includes(k) ? undefined : '3 3'}>{el}</g>
      ))}
      <text x={20} y={180} fontSize={9} fill="currentColor" opacity={0.7}>Front ←</text>
    </svg>
  );
}
function AphasiaTool() {
  const [fl, setFl] = useState(false);
  const [co, setCo] = useState(true);
  const [re, setRe] = useState(false);
  const [na, setNa] = useState(false);
  const id = L.classifyAphasia(fl, co, re, na);
  const a = APHASIA[id];
  const presets: Record<string, [boolean, boolean, boolean, boolean]> = { broca: [false, true, false, false], wernicke: [true, false, false, false], conduction: [true, true, false, false], tcm: [false, true, true, false], anomic: [true, true, true, false] };
  return (
    <Frame id="aphasia-classifier" title="Aphasia classifier" sub="Four bedside tests: fluency, comprehension, repetition, naming. Repetition separates perisylvian from transcortical aphasias." src={['lc-msd-aphasia']}>
      <Chips label="Patients" onPick={(k) => { const p = presets[k]; setFl(p[0]); setCo(p[1]); setRe(p[2]); setNa(p[3]); }} items={[{ v: 'broca', l: 'Halting speech after left MCA stroke' }, { v: 'wernicke', l: 'Fluent nonsense' }, { v: 'conduction', l: 'Cannot repeat' }, { v: 'tcm', l: 'Repeats, little speech' }, { v: 'anomic', l: 'Word-finding only' }]} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Toggle label="Fluent speech" hint="Normal phrase length (>4 words), prosody and effort" on={fl} onChange={setFl} />
        <Toggle label="Comprehension intact" hint="Follows 1-, 2- and 3-step commands; yes/no questions" on={co} onChange={setCo} />
        <Toggle label="Repetition intact" hint={'"No ifs, ands or buts"'} on={re} onChange={setRe} />
        <Toggle label="Naming intact" hint="Common and low-frequency objects (watch band, buckle)" on={na} onChange={setNa} />
      </div>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <BrainLateral active={a.areas} />
        <div aria-live="polite" className="space-y-2">
          <Verdict tone={id === 'none' ? 'ok' : 'warn'} title={a.name}>
            <div><b>Lesion:</b> {a.site}</div>
            <div className="mt-1"><b>Sounds like:</b> {a.sample}</div>
            <div className="mt-1">{a.also}</div>
          </Verdict>
          <p className="text-xs text-muted-foreground">Naming is impaired in nearly every aphasia, so it only defines anomic aphasia when the other three are normal. Aphasia localizes to the dominant hemisphere: left in over 90% of right-handers and most left-handers.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 4. Homunculus and vascular territories */
function stripPoint(t: number, r = 110): [number, number] {
  // medial wall (t 0-0.14) then convexity arc to the Sylvian fissure
  if (t <= 0.14) return [150, 128 - (t / 0.14) * 88 * (r / 110)];
  const u = (t - 0.14) / 0.86;
  const th = (-90 - 90 * u) * (Math.PI / 180);
  return [150 + r * Math.cos(th), 150 + r * Math.sin(th)];
}
function stripPath(a: number, b: number, r = 110) {
  const n = 24;
  return Array.from({ length: n + 1 }, (_, i) => stripPoint(a + ((b - a) * i) / n, r)).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}
const FONT: Record<string, number> = { genital: 7, foot: 9, leg: 9, hip: 8, shoulder: 8, arm: 9, hand: 13, face: 13, mouth: 11 };
function HomunculusTool() {
  const [center, setCenter] = useState(0.15);
  const [width, setWidth] = useState(0.3);
  const [part, setPart] = useState<string | null>(null);
  const hits = L.stripHits(center, width);
  const terr = [...new Set(hits.map((h) => h.territory))];
  const lo = Math.max(0, center - width / 2), hi = Math.min(1, center + width / 2);
  const sel = L.STRIP.find((p) => p.id === part);
  return (
    <Frame id="homunculus" title="Motor homunculus and vascular territory" sub="Coronal cut through the left precentral gyrus. Leg and foot lie on the medial surface (ACA); arm, hand and face over the convexity (MCA)." src={['lc-msd-aphasia', 'lc-lees2019']}>
      <Chips label="Strokes" onPick={(k) => { if (k === 'aca') { setCenter(0.15); setWidth(0.3); } else if (k === 'mcaSup') { setCenter(0.62); setWidth(0.42); } else { setCenter(0.33); setWidth(0.12); } }} items={[{ v: 'aca', l: 'ACA occlusion' }, { v: 'mcaSup', l: 'MCA superior division' }, { v: 'ws', l: 'ACA-MCA watershed' }]} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <svg viewBox="0 -14 200 214" className="h-auto w-full" role="img" aria-label="Coronal motor strip with body map">
          <path d="M150,24 C80,24 28,80 28,150 C28,182 60,196 100,196 L150,196 Z" fill="currentColor" className="text-muted-foreground" fillOpacity={0.08} stroke="currentColor" strokeOpacity={0.4} />
          <line x1={150} y1={20} x2={150} y2={196} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="3 3" />
          <text x={153} y={190} fontSize={8} fill="currentColor" opacity={0.6}>midline</text>
          <path d={stripPath(0, 0.32)} stroke={BLUE} strokeOpacity={0.35} strokeWidth={10} fill="none" />
          <path d={stripPath(0.32, 1)} stroke={ORANGE} strokeOpacity={0.35} strokeWidth={10} fill="none" />
          <path d={stripPath(lo, hi)} stroke={RED} strokeOpacity={0.75} strokeWidth={10} fill="none" />
          {L.STRIP.map((p, i) => {
            const [x, y] = stripPoint((p.from + p.to) / 2, i % 2 ? 146 : 128);
            const mx = p.from < 0.14 ? 172 : x;
            const my = p.from < 0.14 ? stripPoint((p.from + p.to) / 2)[1] : y;
            const on = part === p.id || hits.some((h) => h.id === p.id);
            return (
              <text key={p.id} x={mx} y={my} fontSize={FONT[p.id]} textAnchor="middle" fontWeight={on ? 700 : 400} fill={on ? RED : 'currentColor'} role="button" tabIndex={0}
                onClick={() => setPart(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') setPart(p.id); }} className="cursor-pointer">
                {p.name.split(',')[0].split(' and ')[0]}
              </text>
            );
          })}
          <text x={60} y={60} fontSize={8} fill={ORANGE}>MCA</text>
          <text x={156} y={70} fontSize={8} fill={BLUE}>ACA</text>
        </svg>
        <div className="space-y-2">
          <Slider label="Lesion centre (midline → Sylvian)" value={center} min={0} max={1} step={0.01} onChange={setCenter} />
          <Slider label="Lesion size" value={width} min={0.04} max={0.6} step={0.01} onChange={setWidth} />
          <div aria-live="polite">
            <Verdict tone="warn" title={`Right-sided weakness of: ${hits.map((h) => h.name.toLowerCase()).join('; ') || 'nothing'}`}>
              Territory: {terr.join(' + ') || '–'}. {terr.length === 1 && terr[0] === 'ACA' ? 'Leg > arm, face spared; also abulia and urinary incontinence if the medial frontal lobe is involved.' : terr.length === 1 ? 'Face and arm > leg; add aphasia (dominant side) or neglect (non-dominant).' : 'Straddles the ACA-MCA border: proximal arm and leg ("man in a barrel" when bilateral watershed).'}
            </Verdict>
          </div>
          {sel && <div className="rounded-xl bg-muted/60 p-2.5 text-sm"><b>{sel.name}:</b> {sel.territory} territory. A lesion here weakens the opposite {sel.name.toLowerCase()}.</div>}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 5. Reflex hammer */
function ReflexTool() {
  const [rid, setRid] = useState('patellar');
  const [gr, setGr] = useState(2);
  const [grL, setGrL] = useState(2);
  const [plR, setPlR] = useState<'flexor' | 'extensor' | 'mute'>('flexor');
  const [plL, setPlL] = useState<'flexor' | 'extensor' | 'mute'>('flexor');
  const [tap, setTap] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const r = L.REFLEXES.find((x) => x.id === rid)!;
  const pR = L.reflexPattern(gr, plR, grL);
  const pL = L.reflexPattern(grL, plL, gr);
  const word = ['Within normal', 'Lower motor neuron pattern', 'Upper motor neuron pattern'];
  const tone: Tone[] = ['ok', 'warn', 'stop'];
  const swing = (g: number) => [2, 10, 22, 34, 46][g];
  const doTap = () => { setTap(true); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setTap(false), 450); };
  const presets: Record<string, [number, number, 'flexor' | 'extensor', 'flexor' | 'extensor']> = { normal: [2, 2, 'flexor', 'flexor'], stroke: [2, 4, 'flexor', 'extensor'], s1: [2, 0, 'flexor', 'flexor'], anxious: [3, 3, 'flexor', 'flexor'] };
  return (
    <Frame id="reflex-hammer" title="Reflex hammer" sub="Pick a reflex, set each side on the NINDS 0-4 scale and the plantar response. Asymmetry matters more than the absolute grade." src={['lc-ninds1993', 'lc-mjms2021', 'lc-lees2019', 'lc-statpearls-clonus']}>
      <Segmented label="Reflex" value={rid} onChange={setRid} options={L.REFLEXES.map((x) => ({ v: x.id, l: x.name.split(' ')[0] }))} />
      <Chips label="Patients" onPick={(k) => { const p = presets[k]; setGr(p[0]); setGrL(p[1]); setPlR(p[2]); setPlL(p[3]); }} items={[{ v: 'normal', l: 'Healthy' }, { v: 'stroke', l: 'Left hemiparesis (right stroke)' }, { v: 's1', l: 'Left S1 radiculopathy' }, { v: 'anxious', l: 'Brisk but symmetric' }]} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div>
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <div className="font-semibold">{r.name}</div>
            <div>Root: <b>{r.root}</b> · Nerve: {r.nerve}</div>
            <div className="text-muted-foreground">{r.how}</div>
          </div>
          <svg viewBox="0 0 200 120" className="mt-2 h-auto w-full" role="img" aria-label="Knee jerk schematic: amplitude grows with the grade">
            <rect x={20} y={30} width={90} height={18} rx={9} fill="currentColor" className="text-muted-foreground" fillOpacity={0.3} />
            <circle cx={112} cy={39} r={10} fill="currentColor" className="text-muted-foreground" fillOpacity={0.45} />
            <g style={{ transformOrigin: '112px 39px', transform: `rotate(${tap ? -swing(gr) : 0}deg)`, transition: 'transform 0.18s ease-out' }}>
              <rect x={104} y={39} width={16} height={70} rx={8} fill={BLUE} fillOpacity={0.5} />
            </g>
            <g style={{ transform: tap ? 'rotate(-20deg)' : 'rotate(0deg)', transformOrigin: '170px 20px', transition: 'transform 0.12s' }}>
              <line x1={170} y1={20} x2={130} y2={52} stroke="currentColor" strokeWidth={3} />
              <rect x={122} y={46} width={18} height={10} rx={3} fill={RED} />
            </g>
            <text x={10} y={115} fontSize={9} fill="currentColor" opacity={0.7}>Right side, grade {gr}{gr === 4 ? ': beats of clonus' : ''}</text>
          </svg>
          <Button variant="outline" onClick={doTap}>Tap the tendon</Button>
        </div>
        <div className="space-y-2">
          <Slider label="Right grade (NINDS)" value={gr} min={0} max={4} onChange={setGr} hint={L.NINDS[gr]} />
          <Segmented label="Right plantar" value={plR} onChange={setPlR} options={[{ v: 'flexor', l: 'Flexor ↓' }, { v: 'extensor', l: 'Extensor ↑' }, { v: 'mute', l: 'No response' }]} />
          <Slider label="Left grade (NINDS)" value={grL} min={0} max={4} onChange={setGrL} hint={L.NINDS[grL]} />
          <Segmented label="Left plantar" value={plL} onChange={setPlL} options={[{ v: 'flexor', l: 'Flexor ↓' }, { v: 'extensor', l: 'Extensor ↑' }, { v: 'mute', l: 'No response' }]} />
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Verdict tone={tone[pR]} title={`Right: ${word[pR]}`}>{pR === 2 ? 'Brisk reflex, clonus or extensor plantar: corticospinal lesion above this segment.' : pR === 1 ? `Reduced reflex: check the ${r.root} root, the ${r.nerve.toLowerCase()} nerve, or a neuropathy.` : 'Grades 2-3 are normal when symmetric.'}</Verdict>
        <Verdict tone={tone[pL]} title={`Left: ${word[pL]}`}>{pL === 2 ? 'Brisk reflex, clonus or extensor plantar: corticospinal lesion above this segment.' : pL === 1 ? `Reduced reflex: check the ${r.root} root, the ${r.nerve.toLowerCase()} nerve, or a neuropathy.` : 'Grades 2-3 are normal when symmetric.'}</Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">NINDS scale (Hallett 1993): 0 absent, 1 small (trace or with reinforcement), 2 lower half of normal, 3 upper half of normal, 4 enhanced including clonus. Before calling a reflex absent, reinforce it (Jendrassik: clench teeth or pull hooked hands apart). A mute plantar response does not localize.</p>
    </Frame>
  );
}

/* ═════════════════════════ Topic 2: spinal cord and roots */

/* ───────────── 6. Cord cross-section (showpiece) */
type TractShape = { t: L.Tract; d: string; hue: number };
const mirrorPath = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_m, x, y) => `${300 - Number(x)},${y}`);
const R_SHAPES: { key: 'fg' | 'fc' | 'lcstArm' | 'lcstLeg' | 'stt' | 'ah'; d: string; hue: number }[] = [
  { key: 'fg', d: 'M150,16 L150,90 L137,78 L133,17 Z', hue: 175 },
  { key: 'fc', d: 'M133,17 L137,78 L122,70 L108,22 Z', hue: 160 },
  { key: 'lcstArm', d: 'M98,74 L78,68 L72,112 L95,112 Z', hue: 0 },
  { key: 'lcstLeg', d: 'M78,68 L42,62 L22,100 L30,116 L72,112 Z', hue: 350 },
  { key: 'stt', d: 'M28,124 L72,120 L86,166 L62,170 Z', hue: 275 },
  { key: 'ah', d: 'M122,118 L96,124 L88,158 L112,168 L134,140 Z', hue: 28 },
];
const SHAPES: TractShape[] = [
  ...R_SHAPES.map((s) => ({ t: `${s.key}R` as L.Tract, d: s.d, hue: s.hue })),
  ...R_SHAPES.map((s) => ({ t: `${s.key}L` as L.Tract, d: mirrorPath(s.d), hue: s.hue })),
];
const LEVEL_OPTS = [{ v: '5', l: 'C5' }, { v: '6', l: 'C6' }, { v: '8', l: 'C8' }, { v: '14', l: 'T6' }, { v: '18', l: 'T10' }, { v: '21', l: 'L1' }];
function CordSection({ lesion, toggle }: { lesion: L.Tract[]; toggle: (t: L.Tract) => void }) {
  const on = (t: L.Tract) => lesion.includes(t);
  const kd = (t: L.Tract) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(t); } };
  return (
    <svg viewBox="0 0 300 210" className="h-auto w-full" role="group" aria-label="Spinal cord cross-section; tap a tract to add or remove it from the lesion">
      <ellipse cx={150} cy={105} rx={135} ry={90} fill="currentColor" className="text-muted-foreground" fillOpacity={0.08} stroke="currentColor" strokeOpacity={0.5} />
      {/* grey matter: dorsal horns, intermediate zone */}
      <path d="M150,92 L137,80 L122,70 L104,26 L96,28 L110,76 L122,96 L122,118 L150,124 L178,118 L178,96 L190,76 L204,28 L196,26 L178,70 L163,80 Z" fill="currentColor" className="text-muted-foreground" fillOpacity={0.22} />
      <line x1={150} y1={15} x2={150} y2={90} stroke="currentColor" strokeOpacity={0.35} />
      <path d="M146,195 L150,176 L154,195" fill="none" stroke="currentColor" strokeOpacity={0.4} />
      {SHAPES.map((s) => (
        <path key={s.t} d={s.d} role="button" tabIndex={0} aria-pressed={on(s.t)} aria-label={L.TRACT_INFO[s.t].name}
          onClick={() => toggle(s.t)} onKeyDown={kd(s.t)} className="cursor-pointer focus:outline-none"
          fill={`hsl(${s.hue} 70% 50%)`} fillOpacity={on(s.t) ? 0.8 : 0.18} stroke={`hsl(${s.hue} 70% 40%)`} strokeWidth={on(s.t) ? 2 : 0.8}>
          <title>{L.TRACT_INFO[s.t].name}</title>
        </path>
      ))}
      <ellipse cx={150} cy={112} rx={17} ry={11} role="button" tabIndex={0} aria-pressed={on('central')} aria-label={L.TRACT_INFO.central.name}
        onClick={() => toggle('central')} onKeyDown={kd('central')} className="cursor-pointer focus:outline-none"
        fill={BLUE} fillOpacity={on('central') ? 0.8 : 0.18} stroke={BLUE} strokeWidth={on('central') ? 2 : 0.8}>
        <title>{L.TRACT_INFO.central.name}</title>
      </ellipse>
      <circle cx={150} cy={108} r={2.5} fill="currentColor" />
      <text x={150} y={10} fontSize={9} textAnchor="middle" fill="currentColor" opacity={0.7}>Dorsal</text>
      <text x={150} y={208} fontSize={9} textAnchor="middle" fill="currentColor" opacity={0.7}>Ventral</text>
      <text x={4} y={20} fontSize={11} fontWeight={700} fill="currentColor">R</text>
      <text x={288} y={20} fontSize={11} fontWeight={700} fill="currentColor">L</text>
    </svg>
  );
}
function cordMarks(m: L.CordMap, ch: L.Channel[], mark: Mark): BodyMarks {
  const out: BodyMarks = {};
  for (const c of ch) for (const side of ['R', 'L'] as const) for (const [r, v] of Object.entries(m[c][side])) if (v) add(out, [r as L.Region], side, c === 'motorLmn' ? 'lmn' : mark);
  return out;
}
function CordTool() {
  const [lesion, setLesion] = useState<L.Tract[]>(L.CORD_PRESETS.brownR.tracts);
  const [level, setLevel] = useState(14);
  const [preset, setPreset] = useState<string | null>('brownR');
  const toggle = (t: L.Tract) => { setPreset(null); setLesion(lesion.includes(t) ? lesion.filter((x) => x !== t) : [...lesion, t]); };
  const m = L.cordDeficits(lesion, level);
  const motor = cordMarks(m, ['motorUmn', 'motorLmn'], 'umn');
  const vib = cordMarks(m, ['dcml'], 'vib');
  const pain = cordMarks(m, ['pain'], 'pain');
  const p = preset ? L.CORD_PRESETS[preset] : null;
  return (
    <Frame id="cord-section" title="Spinal cord cross-section" sub="Pick a syndrome or tap tracts to build a lesion; choose the segment. Three body maps show what is lost and on which side." src={['lc-isncsci2019', 'lc-krassioukov2021']}>
      <Chips label="Syndromes" active={preset} onPick={(k) => { setPreset(k); setLesion(L.CORD_PRESETS[k].tracts); setLevel(L.CORD_PRESETS[k].level); }} items={Object.entries(L.CORD_PRESETS).map(([v, x]) => ({ v, l: x.name }))} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <CordSection lesion={lesion} toggle={toggle} />
          <Segmented label="Segment of the lesion" value={String(level)} onChange={(v) => setLevel(Number(v))} options={LEVEL_OPTS} />
          <Legend items={[{ c: 'hsl(175 70% 50%)', l: 'Dorsal columns' }, { c: 'hsl(0 70% 50%)', l: 'Lateral corticospinal (arm medial, leg lateral)' }, { c: 'hsl(275 70% 50%)', l: 'Spinothalamic' }, { c: 'hsl(28 70% 50%)', l: 'Anterior horn' }, { c: BLUE, l: 'Commissure' }]} />
        </div>
        <div className="min-w-0">
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
            <div><Body marks={motor} title="Motor deficit" />Power</div>
            <div><Body marks={vib} title="Position and vibration deficit" />Position / vibration</div>
            <div><Body marks={pain} title="Pain and temperature deficit" />Pain / temperature</div>
          </div>
          <Legend items={[{ c: RED, l: 'UMN weakness' }, { c: ORANGE, l: 'LMN at level' }, { c: TEAL, l: 'Dorsal column loss', hatch: true }, { c: PURPLE, l: 'Spinothalamic loss', hatch: true }]} />
        </div>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {p && <Verdict tone="info" title={`${p.name} at ${L.segName(level)}`}>{p.summary}</Verdict>}
        {lesion.length === 0 ? <p className="text-sm text-muted-foreground">No tract selected: tap the cross-section.</p> : (
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {L.TRACTS.filter((t) => lesion.includes(t)).map((t) => <li key={t}><b>{L.TRACT_INFO[t].name}:</b> {L.TRACT_INFO[t].carries}</li>)}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">The arm-medial / leg-lateral layout of the corticospinal tract is classic teaching; recent work suggests central cord syndrome reflects loss of large hand-control axons rather than strict lamination. ISNCSCI describes these syndromes but does not use them to classify injuries.</p>
      </div>
    </Frame>
  );
}

/* ───────────── 7. Dermatome map with ISNCSCI key sensory points */
type DPt = { root: string; x: number; y: number; view: 'front' | 'back' };
const DPTS_R: DPt[] = [
  { root: 'C3', x: 58, y: 50, view: 'front' }, { root: 'C4', x: 47, y: 52, view: 'front' }, { root: 'C5', x: 30, y: 100, view: 'front' },
  { root: 'C6', x: 12, y: 160, view: 'front' }, { root: 'C7', x: 19, y: 176, view: 'front' }, { root: 'C8', x: 27, y: 173, view: 'front' },
  { root: 'T1', x: 40, y: 101, view: 'front' }, { root: 'T2', x: 46, y: 64, view: 'front' }, { root: 'T3', x: 55, y: 70, view: 'front' },
  { root: 'T4', x: 56, y: 78, view: 'front' }, { root: 'T5', x: 57, y: 86, view: 'front' }, { root: 'T6', x: 57, y: 94, view: 'front' },
  { root: 'T7', x: 57, y: 102, view: 'front' }, { root: 'T8', x: 57, y: 110, view: 'front' }, { root: 'T9', x: 57, y: 118, view: 'front' },
  { root: 'T10', x: 57, y: 126, view: 'front' }, { root: 'T11', x: 57, y: 134, view: 'front' }, { root: 'T12', x: 57, y: 146, view: 'front' },
  { root: 'L1', x: 58, y: 156, view: 'front' }, { root: 'L2', x: 61, y: 176, view: 'front' }, { root: 'L3', x: 64, y: 216, view: 'front' },
  { root: 'L4', x: 63, y: 268, view: 'front' }, { root: 'L5', x: 53, y: 282, view: 'front' },
  { root: 'C2', x: 64, y: 18, view: 'back' }, { root: 'S1', x: 46, y: 278, view: 'back' }, { root: 'S2', x: 54, y: 214, view: 'back' },
  { root: 'S3', x: 60, y: 154, view: 'back' }, { root: 'S4-5', x: 68, y: 158, view: 'back' },
];
function Silhouette() {
  const R = 'M70,6 C79,6 86,13 86,22 C86,31 79,38 70,38 C61,38 54,31 54,22 C54,13 61,6 70,6 Z M63,38 L77,38 L77,46 L63,46 Z M46,46 L94,46 L91,150 L49,150 Z M46,48 L40,52 L22,150 L30,152 Z M22,150 L30,152 L30,178 L14,176 L10,158 Z M110,152 L118,150 L130,158 L126,176 L110,178 Z M94,48 L100,52 L118,150 L110,152 Z M49,150 L69,152 L66,272 L56,272 Z M71,152 L91,150 L84,272 L74,272 Z M56,272 L66,272 L66,288 L44,288 Z M74,272 L84,272 L96,288 L74,288 Z';
  return <path d={R} fill="currentColor" className="text-muted-foreground" fillOpacity={0.14} stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.6} />;
}
const QUIZ_ORDER = ['C6', 'T10', 'L4', 'C8', 'T4', 'S1', 'C5', 'L5', 'T12', 'C7', 'L3', 'S2', 'T1', 'C4', 'L2', 'S4-5', 'C3', 'T6', 'S3', 'C2'];
function DermatomeTool() {
  const [mode, setMode] = useState<'explore' | 'quiz'>('explore');
  const [sel, setSel] = useState<string>('C6');
  const [q, setQ] = useState(0);
  const [score, setScore] = useState({ right: 0, tries: 0 });
  const [fb, setFb] = useState<string | null>(null);
  const target = QUIZ_ORDER[q % QUIZ_ORDER.length];
  const pts = DPTS_R.flatMap((p) => [{ ...p, side: 'R' as const, x: p.view === 'front' ? p.x : 140 - p.x }, { ...p, side: 'L' as const, x: p.view === 'front' ? 140 - p.x : p.x }]);
  const tapRoot = (root: string) => {
    if (mode === 'explore') { setSel(root); return; }
    const ok = root === target;
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), tries: s.tries + 1 }));
    setFb(ok ? `Right: ${root} = ${L.KEY_SENSORY[root]}.` : `That was ${root}. ${target} is: ${L.KEY_SENSORY[target]}.`);
    if (ok) setQ(q + 1);
  };
  const figure = (view: 'front' | 'back') => (
    <svg viewBox="0 0 140 296" className="h-auto w-full" role="group" aria-label={`${view} view with key sensory points`}>
      <Silhouette />
      {view === 'front' && Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={48} x2={92} y1={64 + i * 8} y2={64 + i * 8} stroke="currentColor" strokeOpacity={0.12} />
      ))}
      {pts.filter((p) => p.view === view).map((p) => {
        const active = mode === 'explore' && sel === p.root;
        return (
          <g key={`${p.root}${p.side}${view}`} role="button" tabIndex={0} aria-label={`Key point ${mode === 'quiz' ? '' : p.root}`}
            onClick={() => tapRoot(p.root)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapRoot(p.root); } }} className="cursor-pointer">
            <circle cx={p.x} cy={p.y} r={active ? 5 : 3.6} fill={active ? RED : BLUE} fillOpacity={active ? 0.95 : 0.7} stroke="white" strokeWidth={0.8} />
            {mode === 'explore' && p.side === 'R' && <text x={p.x + (view === 'front' ? -5 : 5)} y={p.y + 2.5} fontSize={6} textAnchor={view === 'front' ? 'end' : 'start'} fill="currentColor">{p.root}</text>}
          </g>
        );
      })}
      <text x={70} y={294} fontSize={8} textAnchor="middle" fill="currentColor" opacity={0.7}>{view === 'front' ? 'Front (R on left)' : 'Back (R on right)'}</text>
    </svg>
  );
  return (
    <Frame id="dermatome-map" title="Dermatomes and ISNCSCI key sensory points" sub="Each dot is a key sensory point tested for light touch and pin prick (0 absent, 1 altered, 2 normal, compared with the cheek)." src={['lc-isncsci2019']}>
      <Segmented label="Mode" value={mode} onChange={(v) => { setMode(v); setFb(null); }} options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz' }]} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-2 gap-2">{figure('front')}{figure('back')}</div>
        <div className="space-y-2" aria-live="polite">
          {mode === 'explore' ? (
            <>
              <Verdict tone="info" title={`${sel}: ${L.KEY_SENSORY[sel] ?? ''}`}>
                {sel === 'C6' && 'Thumb = C6; middle finger = C7; little finger = C8.'}
                {sel === 'T4' && 'Nipple line = T4. A T4 sensory level points to a cord lesion at or above T4 (the lesion is often higher).'}
                {sel === 'T10' && 'Umbilicus = T10. Beevor sign (umbilicus moves up on a sit-up) points to weak lower abdominal muscles around T10.'}
                {sel === 'L4' && 'Medial malleolus = L4; dorsum of foot = L5; lateral heel = S1.'}
                {sel === 'S4-5' && 'Perianal sensation, deep anal pressure and voluntary anal contraction decide complete vs incomplete injury.'}
                {!['C6', 'T4', 'T10', 'L4', 'S4-5'].includes(sel) && 'Tap another dot. Points are placed by bony landmarks so examiners agree.'}
              </Verdict>
              <ul className="text-xs text-muted-foreground">
                <li>28 dermatomes per side (C2 to S4-5); C1 has no dermatome.</li>
                <li>Neighbouring dermatomes overlap, so one root lesion gives a smaller patch of numbness than the map suggests.</li>
              </ul>
            </>
          ) : (
            <>
              <div className="rounded-xl border-2 border-dashed p-3 text-center"><div className="text-xs text-muted-foreground">Tap the key point for</div><div className="text-2xl font-bold">{target}</div></div>
              <div className="flex gap-2"><Stat label="Right" value={score.right} /><Stat label="Tries" value={score.tries} /></div>
              {fb && <Verdict tone={fb.startsWith('Right') ? 'ok' : 'warn'} title={fb} />}
              <Button variant="outline" onClick={() => { setQ(0); setScore({ right: 0, tries: 0 }); setFb(null); }}>Restart</Button>
            </>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 8. Root finder */
const W_OPTS = { upper: [['deltoid', 'Shoulder abduction'], ['wrist-ext', 'Wrist extension'], ['triceps', 'Elbow extension'], ['finger-flex', 'Finger flexion'], ['intrinsics', 'Finger abduction']], lower: [['hip-flex', 'Hip flexion'], ['knee-ext', 'Knee extension'], ['dorsiflex', 'Ankle dorsiflexion'], ['toe-ext', 'Big-toe extension'], ['plantar', 'Plantar flexion']] } as const;
const R_OPTS = { upper: [['biceps', 'Biceps'], ['br', 'Brachioradialis'], ['triceps', 'Triceps']], lower: [['patellar', 'Patellar'], ['achilles', 'Achilles']] } as const;
const S_OPTS = { upper: [['lat-arm', 'Lateral upper arm'], ['thumb', 'Thumb'], ['middle', 'Middle finger'], ['little', 'Little finger'], ['med-forearm', 'Medial forearm']], lower: [['ant-thigh', 'Anterior thigh'], ['med-knee', 'Medial knee'], ['med-malleolus', 'Medial malleolus'], ['dorsum-foot', 'Dorsum of foot'], ['lat-foot', 'Lateral foot / heel']] } as const;
function RootTool() {
  const [limb, setLimb] = useState<'upper' | 'lower'>('upper');
  const [w, setW] = useState<string>('wrist-ext');
  const [rf, setRf] = useState<string>('br');
  const [s, setS] = useState<string>('thumb');
  const ranked = L.rootScores({ weak: w || undefined, reflex: rf || undefined, sens: s || undefined });
  const best = ranked[0];
  const row = L.ROOTS.find((r) => r.root === best.root)!;
  const opt = (list: readonly (readonly [string, string])[]) => [{ v: '', l: 'Normal' }, ...list.map(([v, l]) => ({ v, l }))];
  const switchLimb = (v: 'upper' | 'lower') => { setLimb(v); if (v === 'upper') { setW('wrist-ext'); setRf('br'); setS('thumb'); } else { setW('toe-ext'); setRf(''); setS('dorsum-foot'); } };
  const presets: Record<string, ['upper' | 'lower', string, string, string]> = { c7: ['upper', 'triceps', 'triceps', 'middle'], c5: ['upper', 'deltoid', 'biceps', 'lat-arm'], l5: ['lower', 'toe-ext', '', 'dorsum-foot'], s1: ['lower', 'plantar', 'achilles', 'lat-foot'], l4: ['lower', 'knee-ext', 'patellar', 'med-malleolus'] };
  return (
    <Frame id="root-finder" title="Root finder" sub="Combine one weak movement, one reflex and one numb area. Each exact match scores 2; the neighbouring root scores 1 because territories overlap." src={['lc-iyer2016', 'lc-statpearls-lsr', 'lc-msd-lsr', 'lc-isncsci2019']}>
      <Chips label="Patients" onPick={(k) => { const p = presets[k]; setLimb(p[0]); setW(p[1]); setRf(p[2]); setS(p[3]); }} items={[{ v: 'c7', l: 'Neck pain into middle finger' }, { v: 'c5', l: 'Weak shoulder, lateral arm numb' }, { v: 'l5', l: 'Foot drop with sciatica' }, { v: 's1', l: 'Calf pain, lost ankle jerk' }, { v: 'l4', l: 'Knee buckles, medial shin numb' }]} />
      <div className="mt-3"><Segmented label="Limb" value={limb} onChange={switchLimb} options={[{ v: 'upper', l: 'Arm (C5-T1)' }, { v: 'lower', l: 'Leg (L2-S1)' }]} /></div>
      <div className="mt-2 grid gap-2 md:grid-cols-3">
        <Segmented label="Weak movement" value={w} onChange={setW} options={opt(W_OPTS[limb])} />
        <Segmented label="Reduced reflex" value={rf} onChange={setRf} options={opt(R_OPTS[limb])} />
        <Segmented label="Numb area" value={s} onChange={setS} options={opt(S_OPTS[limb])} />
      </div>
      <div className="mt-3 min-w-0 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs text-muted-foreground"><tr><th className="p-1.5">Root</th><th className="p-1.5">Weakness</th><th className="p-1.5">Reflex</th><th className="p-1.5">Sensory</th><th className="p-1.5">Usual disc</th><th className="p-1.5">Score</th></tr></thead>
          <tbody>
            {L.ROOTS.filter((r) => (limb === 'upper' ? ['C5', 'C6', 'C7', 'C8', 'T1'] : ['L2', 'L3', 'L4', 'L5', 'S1']).includes(r.root)).map((r) => {
              const sc = ranked.find((x) => x.root === r.root)?.score ?? 0;
              const top = sc > 0 && sc === best.score;
              return (
                <tr key={r.root} className={cn('border-t', top && 'bg-primary/10 font-medium')}>
                  <td className="p-1.5 font-bold">{r.root}</td><td className="p-1.5">{r.weak}</td><td className="p-1.5">{r.reflex}</td><td className="p-1.5">{r.sens}</td><td className="p-1.5">{r.disc}</td><td className="p-1.5 tabular-nums">{sc}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2" aria-live="polite">
        {best.score === 0 ? <Verdict tone="info" title="Pick at least one abnormal finding" /> : (
          <Verdict tone="ok" title={`Most likely root: ${best.root}${ranked[1].score === best.score ? ` (tie with ${ranked[1].root})` : ''}`}>
            {row.root.startsWith('C') ? `Cervical roots exit ABOVE the vertebra of the same number, so a ${row.disc.split(' ')[0]} disc compresses ${row.root}.` : `Lumbar roots exit BELOW their vertebra; a paracentral ${row.disc.split(' ')[0]} disc compresses the traversing ${row.root} root, while a far-lateral disc at the same level hits the exiting root above it.`}
            {row.root === 'L5' && ' L5 radiculopathy weakens foot inversion and hip abduction; a fibular (peroneal) nerve palsy at the knee spares them.'}
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ───────────── 9. ASIA Impairment Scale grader */
const NLI_OPTS = ['C4', 'C5', 'C6', 'C7', 'C8', 'T1', 'T4', 'T6', 'T10', 'T12', 'L1', 'L2', 'L3', 'L4', 'L5'];
const AIS_PRESETS: Record<string, { name: string; nli: string; vac: boolean; dap: boolean; lt: boolean; pp: boolean; r: Record<string, number>; l: Record<string, number>; nonKey?: boolean }> = {
  a: { name: 'Fall, T6, nothing sacral', nli: 'T6', vac: false, dap: false, lt: false, pp: false, r: {}, l: {} },
  b: { name: 'Feels perianal touch only', nli: 'T6', vac: false, dap: false, lt: true, pp: false, r: {}, l: {} },
  c: { name: 'Anal squeeze, weak legs', nli: 'T10', vac: true, dap: true, lt: true, pp: true, r: { L2: 3, L3: 2, L4: 1, L5: 1, S1: 1 }, l: { L2: 2, L3: 2, L4: 1, L5: 0, S1: 0 } },
  d: { name: 'Walks with a frame', nli: 'C5', vac: true, dap: true, lt: true, pp: true, r: { C6: 3, C7: 3, C8: 2, T1: 2, L2: 4, L3: 4, L4: 4, L5: 3, S1: 4 }, l: { C6: 3, C7: 2, C8: 2, T1: 2, L2: 4, L3: 4, L4: 3, L5: 3, S1: 3 } },
};
function AsiaTool() {
  const [nli, setNli] = useState('T6');
  const [vac, setVac] = useState(false);
  const [dap, setDap] = useState(false);
  const [lt, setLt] = useState(true);
  const [pp, setPp] = useState(false);
  const [nonKey, setNonKey] = useState(false);
  const [allNormal, setAllNormal] = useState(false);
  const [right, setRight] = useState<Record<string, number>>({});
  const [left, setLeft] = useState<Record<string, number>>({});
  const nliIdx = L.segIndex(nli);
  const full = (side: Record<string, number>) => Object.fromEntries(L.KEY_MUSCLES.map((m) => [m.seg, m.idx <= nliIdx ? 5 : side[m.seg] ?? 0]));
  const res = L.aisGrade({ nli: nliIdx, vac, dap, lt45: lt, pp45: pp, right: full(right), left: full(left), nonKeyBelow: nonKey, allNormal });
  const below = L.KEY_MUSCLES.filter((m) => m.idx > nliIdx);
  const toneOf: Record<L.Ais, Tone> = { A: 'stop', B: 'warn', C: 'warn', D: 'info', E: 'ok' };
  const load = (k: string) => { const p = AIS_PRESETS[k]; setNli(p.nli); setVac(p.vac); setDap(p.dap); setLt(p.lt); setPp(p.pp); setRight(p.r); setLeft(p.l); setNonKey(!!p.nonKey); setAllNormal(false); };
  const sel = (side: 'R' | 'L', seg: string) => {
    const v = (side === 'R' ? right : left)[seg] ?? 0;
    const set = (n: number) => (side === 'R' ? setRight({ ...right, [seg]: n }) : setLeft({ ...left, [seg]: n }));
    return (
      <select aria-label={`${side === 'R' ? 'Right' : 'Left'} ${seg} grade`} value={v} onChange={(e) => set(Number(e.target.value))} className="w-14 rounded-lg border bg-background px-1 py-1 text-sm tabular-nums">
        {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    );
  };
  return (
    <Frame id="asia-grader" title="ASIA Impairment Scale (ISNCSCI 2019)" sub="Set the neurological level, the sacral exam and the key muscles below the level. The grader shows which rule decides A-E. (Simplified: motor level = NLI on both sides.)" src={['lc-isncsci2019', 'lc-kirshblum2022']}>
      <Chips label="Patients" onPick={load} items={Object.entries(AIS_PRESETS).map(([v, p]) => ({ v, l: p.name }))} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <label className="block text-sm font-medium">Neurological level of injury
            <select value={nli} onChange={(e) => setNli(e.target.value)} className="ml-2 rounded-lg border bg-background px-2 py-1 text-sm">{NLI_OPTS.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Sacral sparing (S4-5)</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Pick label="Voluntary anal contraction" on={vac} onChange={setVac} />
            <Pick label="Deep anal pressure" on={dap} onChange={setDap} />
            <Pick label="S4-5 light touch" on={lt} onChange={setLt} />
            <Pick label="S4-5 pin prick" on={pp} onChange={setPp} />
          </div>
          <Toggle label="Non-key muscle working >3 levels below the motor level" hint="e.g. hip adductors, toe flexors" on={nonKey} onChange={setNonKey} />
          <Toggle label="Everything normal now (had deficits before)" on={allNormal} onChange={setAllNormal} />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Key muscles below {nli} (0-5)</div>
          {below.length === 0 ? <p className="text-sm text-muted-foreground">None below this level.</p> : (
            <div className="mt-1 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground"><tr><th className="p-1 text-left">Root · function</th><th className="p-1">R</th><th className="p-1">L</th></tr></thead>
                <tbody>{below.map((m) => <tr key={m.seg} className="border-t"><td className="p-1"><b>{m.seg}</b> {m.fn}</td><td className="p-1 text-center">{sel('R', m.seg)}</td><td className="p-1 text-center">{sel('L', m.seg)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start" aria-live="polite">
        <div className="flex gap-2">
          <Stat label="AIS" value={res.grade} tone={res.grade === 'A' ? RED : res.grade === 'E' ? GREEN : AMBER} />
          <Stat label="Key fns ≥3 below NLI" value={`${res.strong}/${res.below}`} />
        </div>
        <Verdict tone={toneOf[res.grade]} title={`AIS ${res.grade}: ${{ A: 'complete', B: 'sensory incomplete', C: 'motor incomplete, < half ≥3', D: 'motor incomplete, ≥ half ≥3', E: 'normal' }[res.grade]}`}>{res.rule}</Verdict>
      </div>
      {res.below > 0 && (
        <svg viewBox="0 0 300 30" className="mt-2 h-auto w-full" role="img" aria-label={`${res.strong} of ${res.below} key muscle functions grade 3 or more; D needs at least half`}>
          {Array.from({ length: res.below }, (_, i) => <rect key={i} x={4 + (i * 292) / res.below} y={8} width={292 / res.below - 3} height={14} rx={3} fill={i < res.strong ? GREEN : GRAY} fillOpacity={i < res.strong ? 0.7 : 0.25} />)}
          <line x1={4 + 146} x2={4 + 146} y1={2} y2={28} stroke={AMBER} strokeWidth={2} strokeDasharray="3 2" />
          <text x={152} y={7} fontSize={7} fill={AMBER}>half</text>
        </svg>
      )}
      <p className="mt-2 text-xs text-muted-foreground">A complete injury means no sacral sparing at all. Motor incomplete needs voluntary anal contraction, or sacral sensory sparing plus motor function more than 3 levels below the motor level (key or non-key muscles). Use the official ASIA worksheet and an ISNCSCI calculator for real classification.</p>
    </Frame>
  );
}

/* ═════════════════════════ Topic 3: cranial nerves, eyes and pupils */

/* ───────────── 10. Eye movement simulator (showpiece) */
/** Two eyes as seen by the examiner: the patient's right eye on the viewer's left. */
function Eyes({ R, L: Le, ptosis, mydriasis, nyst, big, label }: { R: L.EyePos; L: L.EyePos; ptosis: L.Side | null; mydriasis: L.Side | null; nyst?: L.Side | null; big?: boolean; label: string }) {
  const amp = 11;
  const reduce = useMemo(prefersReduced, []);
  const eye = (side: L.Side, cx: number, p: L.EyePos) => {
    const dx = -p.x * amp, dy = -p.y * amp * 0.8;
    const pr = mydriasis === side ? 4.6 : 2.6;
    return (
      <g key={side}>
        <ellipse cx={cx} cy={30} rx={20} ry={12} fill="white" stroke="currentColor" strokeOpacity={0.5} />
        <g style={{ transform: `translate(${dx}px, ${dy}px)`, transition: reduce ? undefined : 'transform 0.45s ease-in-out' }}>
          <g>
            <circle cx={cx} cy={30} r={7.5} fill="hsl(200 45% 42%)" />
            <circle cx={cx} cy={30} r={pr} fill="black" />
            {nyst === side && !reduce && <animateTransform attributeName="transform" type="translate" values={`0 0; ${side === 'R' ? -3 : 3} 0; 0 0`} keyTimes="0;0.15;1" dur="0.5s" repeatCount="indefinite" />}
          </g>
        </g>
        {ptosis === side && <path d={`M${cx - 21},30 Q${cx},14 ${cx + 21},30 L${cx + 21},16 L${cx - 21},16 Z`} fill="hsl(25 35% 62%)" />}
        <path d={`M${cx - 21},30 Q${cx},16 ${cx + 21},30`} fill="none" stroke="currentColor" strokeOpacity={0.6} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 120 56" className={cn('h-auto w-full', big ? '' : 'pointer-events-none')} role="img" aria-label={label}>
      <rect x={0} y={4} width={120} height={50} rx={14} fill="hsl(28 45% 72%)" fillOpacity={0.35} />
      {eye('R', 32, R)}
      {eye('L', 88, Le)}
      {big && <><text x={32} y={52} fontSize={6} textAnchor="middle" fill="currentColor">patient's R</text><text x={88} y={52} fontSize={6} textAnchor="middle" fill="currentColor">patient's L</text></>}
    </svg>
  );
}
const GAZES: [number, number][] = [[1, 1], [0, 1], [-1, 1], [1, 0], [0, 0], [-1, 0], [1, -1], [0, -1], [-1, -1]];
const gazeName = ([x, y]: [number, number]) => `${y > 0 ? 'up' : y < 0 ? 'down' : ''}${x && y ? ' and ' : ''}${x > 0 ? "to the patient's right" : x < 0 ? "to the patient's left" : ''}` || 'primary position';
function EomTool() {
  const [palsy, setPalsy] = useState<L.Palsy>('cn6');
  const [side, setSide] = useState<L.Side>('R');
  const [pupil, setPupil] = useState(true);
  const [gi, setGi] = useState(3);
  const [tour, setTour] = useState(false);
  useEffect(() => { if (prefersReduced()) setTour(false); }, []);
  useEffect(() => {
    if (!tour) return;
    const id = window.setInterval(() => { if (!document.hidden) setGi((g) => (g + 1) % 9); }, 1400);
    return () => window.clearInterval(id);
  }, [tour]);
  const g = GAZES[gi];
  const pos = L.eyePositions(palsy, side, g[0], g[1], pupil);
  const info = L.EOM_INFO[palsy];
  const sideWord = side === 'R' ? 'right' : 'left';
  const towardSide = side === 'R' ? g[0] < 0 : g[0] > 0;
  const nyst: L.Side | null = palsy === 'ino' && towardSide ? (side === 'R' ? 'L' : 'R') : palsy === 'oneHalf' && towardSide ? (side === 'R' ? 'L' : 'R') : null;
  const showSide = palsy !== 'normal';
  return (
    <Frame id="eom-simulator" title="Eye movement simulator" sub="You face the patient: the patient's right eye is on your left. Tap any of the nine gaze positions or run the tour." src={['lc-eyewiki-ino', 'lc-tamhankar2013', 'lc-alhamami2026', 'lc-kattah2009']}>
      <Chips label="Lesion" active={palsy} onPick={setPalsy} items={[{ v: 'cn3', l: 'CN III complete' }, { v: 'cn3p', l: 'CN III partial' }, { v: 'cn4', l: 'CN IV' }, { v: 'cn6', l: 'CN VI' }, { v: 'ino', l: 'INO' }, { v: 'oneHalf', l: 'One-and-a-half' }, { v: 'gaze', l: 'Gaze palsy' }, { v: 'skew', l: 'Skew' }, { v: 'normal', l: 'Normal' }]} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {showSide && <Segmented label="Side of the lesion" value={side} onChange={setSide} options={[{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }]} />}
        {(palsy === 'cn3' || palsy === 'cn3p') && <Toggle label="Pupil involved (dilated)" hint="Compressive lesions hit the superficial pupillomotor fibres" on={pupil} onChange={setPupil} />}
      </div>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="rounded-xl border p-2">
            <Eyes {...pos} nyst={nyst} big label={`Eyes looking ${gazeName(g)}`} />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span aria-live="polite">Looking {gazeName(g)}</span>
              <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setTour(!tour)} aria-label={tour ? 'Pause the tour' : 'Run the gaze tour'}>{tour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{tour ? 'Pause' : 'Tour'}</Button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1" role="group" aria-label="Nine gaze positions">
            {GAZES.map((gz, i) => {
              const p = L.eyePositions(palsy, side, gz[0], gz[1], pupil);
              return (
                <button key={`${gz[0]}${gz[1]}`} type="button" onClick={() => { setTour(false); setGi(i); }} aria-label={`Look ${gazeName(gz)}`}
                  className={cn('rounded-lg border p-0.5 transition hover:border-primary', gi === i && 'border-primary bg-primary/10')}>
                  <Eyes {...p} label={`Looking ${gazeName(gz)}`} />
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-2 text-sm" aria-live="polite">
          <div className="text-base font-semibold">{info.name}{showSide ? `, ${sideWord}` : ''}</div>
          <div><span className="text-xs font-semibold uppercase text-muted-foreground">Where</span><div>{info.where}</div></div>
          <div><span className="text-xs font-semibold uppercase text-muted-foreground">Diplopia</span><div>{info.diplopia}</div></div>
          <div><span className="text-xs font-semibold uppercase text-muted-foreground">Head posture</span><div>{info.head}</div></div>
          <div className="rounded-xl bg-muted/60 p-2.5">{info.note}</div>
          {(palsy === 'cn3' || palsy === 'cn3p') && (
            <Verdict tone={pupil ? 'stop' : 'warn'} title={pupil ? 'Pupil involved: emergency CTA or MRA' : 'Pupil spared: still image'}>
              {pupil ? 'Think posterior communicating artery aneurysm (or uncal herniation if drowsy).' : 'Ischemic (diabetic) palsies usually spare the pupil, but pupil status cannot exclude a dangerous cause. In adults 50 y or older with isolated ocular motor palsies, 16.5% had a non-microvascular cause on early MRI (Tamhankar 2013).'}
            </Verdict>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 11. Visual pathway and field defects */
const VF_MARK: Record<string, [number, number]> = {
  onL: [112, 66], onR: [188, 66], junction: [170, 96], chiasm: [150, 108], tractR: [184, 140], meyerR: [248, 208], parietalR: [196, 226], occR: [176, 296], poleR: [158, 314],
};
function FieldMap({ d, eye }: { d: L.FieldDefect; eye: string }) {
  const r = 46, c = 52;
  const q: Record<L.Q, string> = {
    LU: `M${c},${c} L${c - r},${c} A${r},${r} 0 0,1 ${c},${c - r} Z`, RU: `M${c},${c} L${c},${c - r} A${r},${r} 0 0,1 ${c + r},${c} Z`,
    LL: `M${c},${c} L${c},${c + r} A${r},${r} 0 0,1 ${c - r},${c} Z`, RL: `M${c},${c} L${c + r},${c} A${r},${r} 0 0,1 ${c},${c + r} Z`,
  };
  const quads = d.all ? (['LU', 'LL', 'RU', 'RL'] as L.Q[]) : d.quads;
  return (
    <svg viewBox="0 0 104 116" className="h-auto w-full" role="img" aria-label={`${eye} eye visual field${quads.length || d.central ? ' with defect' : ', full'}`}>
      <circle cx={c} cy={c} r={r} fill="currentColor" className="text-muted-foreground" fillOpacity={0.06} stroke="currentColor" strokeOpacity={0.5} />
      {quads.map((k) => <path key={k} d={q[k]} fill="currentColor" fillOpacity={d.partial ? 0.45 : 0.82} />)}
      {d.macularSparing && <circle cx={c} cy={c} r={9} style={{ fill: 'hsl(var(--card))' }} />}
      {d.central && <circle cx={c} cy={c} r={11} fill="currentColor" fillOpacity={0.82} />}
      <line x1={c - r} x2={c + r} y1={c} y2={c} stroke="currentColor" strokeOpacity={0.2} />
      <line x1={c} x2={c} y1={c - r} y2={c + r} stroke="currentColor" strokeOpacity={0.2} />
      <text x={c} y={112} fontSize={9} textAnchor="middle" fill="currentColor">{eye} eye</text>
    </svg>
  );
}
function VisualFieldTool() {
  const [site, setSite] = useState('chiasm');
  const s = L.VF_SITES.find((v) => v.id === site)!;
  const lineCls = 'text-muted-foreground';
  return (
    <Frame id="visual-fields" title="Visual pathway and field defects" sub="Seen from above, as in textbook diagrams: the patient's left on the left. Tap a numbered lesion; the field maps show what each eye loses (fields as the patient sees them)." src={['lc-trobe-vf']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <svg viewBox="0 0 300 330" className="h-auto w-full" role="group" aria-label="Visual pathway from the eyes to the occipital cortex">
          <g fill="none" stroke="currentColor" className={lineCls} strokeWidth={2.5}>
            <circle cx={95} cy={32} r={20} /><circle cx={205} cy={32} r={20} />
            <path d="M95,52 L150,108 L205,52" /><path d="M150,108 L95,168 M150,108 L205,168" />
            <path d="M95,168 C40,190 60,250 118,302" /><path d="M95,168 C110,210 112,250 126,300" />
            <path d="M205,168 C260,190 240,250 182,302" /><path d="M205,168 C190,210 188,250 174,300" />
          </g>
          <ellipse cx={95} cy={168} rx={10} ry={7} fill="currentColor" className={lineCls} fillOpacity={0.4} />
          <ellipse cx={205} cy={168} rx={10} ry={7} fill="currentColor" className={lineCls} fillOpacity={0.4} />
          <path d="M100,300 Q125,322 145,302" fill="none" stroke={PURPLE} strokeWidth={6} strokeOpacity={0.5} />
          <path d="M155,302 Q175,322 200,300" fill="none" stroke={PURPLE} strokeWidth={6} strokeOpacity={0.5} />
          <text x={95} y={10} fontSize={9} textAnchor="middle" fill="currentColor">Left eye</text>
          <text x={205} y={10} fontSize={9} textAnchor="middle" fill="currentColor">Right eye</text>
          <text x={150} y={126} fontSize={8} textAnchor="middle" fill="currentColor" opacity={0.7}>chiasm</text>
          <text x={70} y={160} fontSize={8} textAnchor="end" fill="currentColor" opacity={0.7}>LGN</text>
          <text x={20} y={240} fontSize={8} fill="currentColor" opacity={0.7}>Meyer loop</text>
          <text x={150} y={328} fontSize={8} textAnchor="middle" fill="currentColor" opacity={0.7}>occipital cortex</text>
          {L.VF_SITES.map((v, i) => {
            const [x, y] = VF_MARK[v.id];
            const on = v.id === site;
            return (
              <g key={v.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`Lesion ${i + 1}: ${v.name}`} onClick={() => setSite(v.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSite(v.id); } }} className="cursor-pointer">
                <circle cx={x} cy={y} r={9} style={{ fill: on ? RED : 'hsl(var(--card))' }} stroke={RED} strokeWidth={2} />
                <text x={x} y={y + 3.5} fontSize={9} fontWeight={700} textAnchor="middle" fill={on ? 'white' : RED}>{i + 1}</text>
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 space-y-2">
          <div className="grid grid-cols-2 gap-2"><FieldMap d={s.left} eye="Left" /><FieldMap d={s.right} eye="Right" /></div>
          <div aria-live="polite">
            <Verdict tone="warn" title={s.field}>
              <div><b>Site:</b> {s.name}</div>
              <div className="mt-1">{s.why}</div>
              <div className="mt-1 text-muted-foreground">Causes: {s.cause}</div>
            </Verdict>
          </div>
          <p className="text-xs text-muted-foreground">Rule of thumb: in front of the chiasm = one eye; at the chiasm = bitemporal; behind it = homonymous, more congruous the further back. An optic tract lesion also gives a relative afferent pupillary defect in the eye with the temporal field loss.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 12. Pupil lab */
function PupilPair({ r, l, label, lit }: { r: number; l: number; label: string; lit?: L.Side | null }) {
  const px = (mm: number) => Math.max(1.5, mm * 1.6);
  return (
    <svg viewBox="0 0 120 44" className="h-auto w-full" role="img" aria-label={label}>
      {([['R', 32, r], ['L', 88, l]] as [L.Side, number, number][]).map(([s, cx, mm]) => (
        <g key={s}>
          <ellipse cx={cx} cy={22} rx={20} ry={13} fill="white" stroke="currentColor" strokeOpacity={0.5} />
          <circle cx={cx} cy={22} r={11} fill="hsl(30 45% 40%)" />
          <circle cx={cx} cy={22} r={px(mm)} fill="black" style={{ transition: 'r 0.35s ease-out' }} />
          {lit === s && <circle cx={cx} cy={22} r={18} fill={AMBER} fillOpacity={0.25} />}
          <text x={cx} y={42} fontSize={6.5} textAnchor="middle" fill="currentColor">{s === 'R' ? 'R' : 'L'} {mm.toFixed(1)} mm</text>
        </g>
      ))}
    </svg>
  );
}
const COND_LABEL: Record<L.PupilCond, string> = { normal: 'Normal', physio: 'Physiologic anisocoria', horner: 'Horner syndrome', cn3: 'CN III palsy (pupil involved)', adie: 'Adie tonic pupil', pharm: 'Pharmacologic mydriasis' };
const HORNER_TEST: Record<string, { name: string; result: (o: 1 | 2 | 3) => string; note: string }> = {
  apra: { name: 'Apraclonidine 0.5% or 1%', result: () => 'Horner pupil DILATES and the lid lifts: reversal of anisocoria (denervation supersensitivity of alpha-1 receptors).', note: 'Most used confirmatory test; can be falsely negative in the first days (positive reported from 48 h). FDA 2025: serious CNS and respiratory depression in infants given apraclonidine drops (21 reports, 3 intubated); avoid or monitor closely in infants.' },
  coc: { name: 'Cocaine 4-10%', result: () => 'Horner pupil fails to dilate; post-cocaine anisocoria >0.8 mm confirms Horner (odds ratio 1050:1).', note: 'Confirms but does not localize; controlled substance, rarely stocked.' },
  hydroxy: { name: 'Hydroxyamphetamine 1%', result: (o) => (o === 3 ? 'Third-order (postganglionic) lesion: the pupil does NOT dilate (no stored noradrenaline to release).' : 'First- or second-order lesion: the pupil DILATES normally.'), note: 'Localizes, does not diagnose; wait at least 24-48 h after cocaine or apraclonidine; supply limited (hospital pharmacy request).' },
};
function PupilTool() {
  const [rapd, setRapd] = useState<'none' | L.Side>('L');
  const [sev, setSev] = useState(0.6);
  const [lit, setLit] = useState<L.Side | null>('R');
  const [swing, setSwing] = useState(false);
  const [cond, setCond] = useState<L.PupilCond>('horner');
  const [aff, setAff] = useState<L.Side>('R');
  const [test, setTest] = useState('apra');
  const [order, setOrder] = useState<1 | 2 | 3>(3);
  useEffect(() => {
    if (!swing) return;
    const id = window.setInterval(() => { if (!document.hidden) setLit((x) => (x === 'R' ? 'L' : 'R')); }, 1600);
    return () => window.clearInterval(id);
  }, [swing]);
  useEffect(() => { if (prefersReduced()) setSwing(false); }, []);
  const afferent = (s: L.Side) => (rapd === s ? 1 - sev : 1);
  const size = lit ? L.litPupil(afferent(lit)) : 6.5;
  const ps = L.pupilSizes(cond);
  const an = L.anisocoria(cond);
  const bigger = an.light > an.dark ? 'light' : an.dark > an.light ? 'dark' : 'same';
  const pr = (light: boolean) => (aff === 'R' ? { r: light ? ps.affLight : ps.affDark, l: light ? ps.othLight : ps.othDark } : { r: light ? ps.othLight : ps.othDark, l: light ? ps.affLight : ps.affDark });
  const ht = HORNER_TEST[test];
  return (
    <Frame id="pupil-lab" title="Pupil lab" sub="Swinging flashlight for a relative afferent pupillary defect, anisocoria in light vs dark, and drop tests for Horner syndrome." src={['lc-davagnanam2013', 'lc-eyewiki-aniso', 'lc-nguyen2020', 'lc-gish2025', 'lc-trobe-aniso']}>
      <div className="text-sm font-semibold">1. Swinging flashlight test</div>
      <div className="mt-1 grid min-w-0 gap-3 md:grid-cols-2">
        <div>
          <PupilPair r={size} l={size} lit={lit} label={`Light in the ${lit === 'R' ? 'right' : 'left'} eye; both pupils ${size.toFixed(1)} mm`} />
          <div className="mt-1 flex flex-wrap gap-2">
            <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => { setSwing(false); setLit('R'); }}>Light → right eye</Button>
            <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => { setSwing(false); setLit('L'); }}>Light → left eye</Button>
            <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setSwing(!swing)} aria-label={swing ? 'Pause swinging' : 'Swing the light'}>{swing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{swing ? 'Pause' : 'Swing'}</Button>
          </div>
        </div>
        <div className="space-y-2">
          <Segmented label="Afferent defect (optic nerve)" value={rapd} onChange={setRapd} options={[{ v: 'none', l: 'None' }, { v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }]} />
          {rapd !== 'none' && <Slider label="Severity" value={sev} min={0.1} max={1} step={0.1} onChange={setSev} hint="Fraction of afferent input lost" />}
          <div aria-live="polite">
            <Verdict tone={rapd === 'none' ? 'ok' : 'warn'} title={rapd === 'none' ? 'No RAPD: both pupils constrict equally from either side' : `${rapd === 'R' ? 'Right' : 'Left'} RAPD (Marcus Gunn pupil)`}>
              {rapd === 'none' ? 'Pupils are equal at all times because the light reflex is consensual.' : `When the light swings to the ${rapd === 'R' ? 'right' : 'left'} eye, both pupils dilate: that eye sends less signal. Pupils stay EQUAL in size throughout; an RAPD never causes anisocoria. Causes: optic neuritis, ischemic optic neuropathy, compression, large retinal detachment; not cataract or refractive error.`}
            </Verdict>
          </div>
        </div>
      </div>
      <div className="mt-4 text-sm font-semibold">2. Anisocoria: light vs dark</div>
      <div className="mt-1 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Segmented label="Condition" value={cond} onChange={setCond} options={(Object.keys(COND_LABEL) as L.PupilCond[]).filter((k) => k !== 'normal').map((v) => ({ v, l: COND_LABEL[v].split(' (')[0] }))} />
          <Segmented label="Affected side" value={aff} onChange={setAff} options={[{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }]} />
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div><PupilPair {...pr(true)} label="Bright light" />Bright light</div>
            <div className="rounded-lg bg-black/80 text-white"><PupilPair {...pr(false)} label="Dark" />Dark</div>
          </div>
        </div>
        <div>
          <Plot w={300} h={150} x={[0, 3]} y={[0, 5]} yTicks={[0, 1, 2, 3, 4, 5]} yLabel="Anisocoria (mm)" title="Anisocoria in light and dark">
            {(sx, sy) => (
              <g>
                <rect x={sx(0.4)} y={sy(an.light)} width={sx(1.2) - sx(0.4)} height={sy(0) - sy(an.light)} fill={AMBER} fillOpacity={0.75} />
                <rect x={sx(1.8)} y={sy(an.dark)} width={sx(2.6) - sx(1.8)} height={sy(0) - sy(an.dark)} fill={BLUE} fillOpacity={0.75} />
                <text x={sx(0.8)} y={sy(0) + 12} fontSize={10} textAnchor="middle" fill="currentColor">Light</text>
                <text x={sx(2.2)} y={sy(0) + 12} fontSize={10} textAnchor="middle" fill="currentColor">Dark</text>
                <line x1={sx(0)} x2={sx(3)} y1={sy(1)} y2={sy(1)} stroke={GRAY} strokeDasharray="3 3" />
                <text x={sx(2.95)} y={sy(1) - 3} fontSize={8} textAnchor="end" fill={GRAY}>1 mm</text>
              </g>
            )}
          </Plot>
          <div aria-live="polite">
            <Verdict tone="info" title={`${COND_LABEL[cond]}: anisocoria ${bigger === 'same' ? 'equal in light and dark' : `greater in ${bigger}`}`}>
              {bigger === 'dark' ? 'Greater in the dark = the SMALL pupil is abnormal (poor dilation: sympathetic). Horner: ptosis + miosis ± anhidrosis; dilation lag in the first 5 s of darkness.' : bigger === 'light' ? 'Greater in bright light = the LARGE pupil is abnormal (poor constriction: parasympathetic). CN III: with ptosis and ophthalmoplegia. Adie: slow segmental constriction, light-near dissociation, constricts to dilute pilocarpine 0.1-0.125%. Pharmacologic: no constriction even to 1% pilocarpine.' : 'Physiologic anisocoria: ≤1 mm, the same in light and dark, in up to 20% of people.'}
            </Verdict>
          </div>
        </div>
      </div>
      <div className="mt-4 text-sm font-semibold">3. Horner syndrome: drops</div>
      <div className="mt-1 grid gap-2 md:grid-cols-2">
        <div className="space-y-2">
          <Segmented label="Test" value={test} onChange={setTest} options={Object.entries(HORNER_TEST).map(([v, t]) => ({ v, l: t.name.split(' ')[0] }))} />
          {test === 'hydroxy' && <Segmented label="Lesion order" value={String(order)} onChange={(v) => setOrder(Number(v) as 1 | 2 | 3)} options={[{ v: '1', l: '1st (central)' }, { v: '2', l: '2nd (preganglionic)' }, { v: '3', l: '3rd (postganglionic)' }]} />}
          <p className="text-xs text-muted-foreground">Pathway: hypothalamus → cord C8-T2 (1st) → sympathetic chain over the lung apex to the superior cervical ganglion at C2-3 (2nd) → along the internal carotid through the cavernous sinus (3rd).</p>
        </div>
        <div aria-live="polite">
          <Verdict tone="info" title={ht.name}><div>{ht.result(order)}</div><div className="mt-1 text-xs opacity-90">{ht.note}</div></Verdict>
          <Verdict tone="stop" title="Painful acute Horner = carotid dissection until proven otherwise">CT angiography the same day. In a child, a new Horner syndrome needs a search for neuroblastoma; congenital Horner shows iris heterochromia.</Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 13. Facial palsy: UMN vs LMN */
function Face({ side, read, action }: { side: L.Side; read: L.FaceRead; action: 'rest' | 'brow' | 'close' | 'smile' }) {
  // viewer's left = patient's right
  const weakR = read.side !== 'none' && ((read.side === 'ipsi' && side === 'R') || (read.side === 'contra' && side === 'L'));
  const weakL = read.side !== 'none' && !weakR;
  const part = (w: boolean, k: 'forehead' | 'eye' | 'mouth') => w && read[k];
  const brow = (cx: number, weak: boolean) => {
    const up = action === 'brow' && !weak ? -6 : 0;
    const droop = weak && part(true, 'forehead') ? 3 : 0;
    return <path d={`M${cx - 14},${44 + up + droop} Q${cx},${36 + up + droop} ${cx + 14},${44 + up + droop}`} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />;
  };
  const wrinkles = (cx: number, weak: boolean) => (action === 'brow' && !(weak && read.forehead)) ? [0, 1, 2].map((i) => <path key={i} d={`M${cx - 12},${30 - i * 5} Q${cx},${27 - i * 5} ${cx + 12},${30 - i * 5}`} fill="none" stroke="currentColor" strokeOpacity={0.4} />) : null;
  const eye = (cx: number, weak: boolean) => {
    const closed = action === 'close' && !(weak && read.eye);
    return closed ? <path d={`M${cx - 11},58 Q${cx},63 ${cx + 11},58`} fill="none" stroke="currentColor" strokeWidth={2} /> : (
      <g><ellipse cx={cx} cy={58} rx={11} ry={action === 'close' ? 5 : 6} fill="white" stroke="currentColor" strokeOpacity={0.6} /><circle cx={cx} cy={action === 'close' ? 54 : 58} r={4} fill="hsl(200 45% 40%)" /></g>
    );
  };
  const mouthY = (weak: boolean) => (weak && read.mouth ? 104 : action === 'smile' ? 92 : 98);
  return (
    <svg viewBox="0 0 120 130" className="h-auto w-full" role="img" aria-label={`Face, ${action}; weak side ${weakR ? "patient's right" : weakL ? "patient's left" : 'none'}`}>
      <ellipse cx={60} cy={65} rx={46} ry={58} fill="hsl(28 45% 72%)" fillOpacity={0.45} stroke="currentColor" strokeOpacity={0.4} />
      {wrinkles(38, weakR)}{wrinkles(82, weakL)}
      {brow(38, weakR)}{brow(82, weakL)}
      {eye(38, weakR)}{eye(82, weakL)}
      <path d="M60,62 L56,84 L64,84" fill="none" stroke="currentColor" strokeOpacity={0.5} />
      {!(weakR && read.mouth) && <path d="M44,80 Q40,90 44,98" fill="none" stroke="currentColor" strokeOpacity={0.4} />}
      {!(weakL && read.mouth) && <path d="M76,80 Q80,90 76,98" fill="none" stroke="currentColor" strokeOpacity={0.4} />}
      <path d={`M40,${mouthY(weakR)} Q60,${action === 'smile' ? 106 : 102} 80,${mouthY(weakL)}`} fill="none" stroke="hsl(0 50% 45%)" strokeWidth={3} strokeLinecap="round" />
      <text x={8} y={10} fontSize={8} fontWeight={700} fill="currentColor">R</text>
      <text x={106} y={10} fontSize={8} fontWeight={700} fill="currentColor">L</text>
    </svg>
  );
}
const FACE_OPTS: { v: L.FaceLesion; l: string }[] = [{ v: 'umn', l: 'Cortex / corticobulbar (UMN)' }, { v: 'pons', l: 'Pons (nucleus)' }, { v: 'cpa', l: 'Cerebellopontine angle' }, { v: 'canal', l: 'Facial canal (Bell)' }, { v: 'stylo', l: 'Stylomastoid / parotid' }];
function FaceTool() {
  const [lesion, setLesion] = useState<L.FaceLesion>('canal');
  const [side, setSide] = useState<L.Side>('R');
  const [action, setAction] = useState<'rest' | 'brow' | 'close' | 'smile'>('brow');
  const read = L.facePattern(lesion);
  const faceSide = read.side === 'contra' ? (side === 'R' ? 'left' : 'right') : side === 'R' ? 'right' : 'left';
  return (
    <Frame id="face-palsy" title="Facial palsy: UMN or LMN?" sub="The upper face gets cortical input from both hemispheres, the lower face only from the opposite one. Choose a lesion site and ask the patient to move." src={['lc-aan2012', 'lc-aaohns2013', 'lc-engstrom2008', 'lc-babl2022', 'lc-sullivan2007']}>
      <Segmented label="Lesion site" value={lesion} onChange={setLesion} options={FACE_OPTS} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Segmented label="Side of the lesion" value={side} onChange={setSide} options={[{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }]} />
        <Segmented label="Ask the patient to" value={action} onChange={setAction} options={[{ v: 'rest', l: 'Rest' }, { v: 'brow', l: 'Raise brows' }, { v: 'close', l: 'Close eyes' }, { v: 'smile', l: 'Smile' }]} />
      </div>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Face side={side} read={read} action={action} />
        <div className="space-y-2" aria-live="polite">
          <Verdict tone={read.forehead ? 'warn' : 'info'} title={read.forehead ? `LMN palsy: whole ${faceSide} face weak (same side as the lesion)` : `UMN palsy: lower ${faceSide} face weak, forehead spared (opposite side)`}>
            <ul className="list-disc pl-5">{read.extras.map((e) => <li key={e}>{e}</li>)}</ul>
            {read.forehead && action === 'close' && <div className="mt-1">Eye closure fails and the eyeball rolls up (Bell phenomenon): protect the cornea.</div>}
          </Verdict>
          {lesion === 'canal' && (
            <div className="rounded-xl bg-muted/60 p-2.5 text-sm">
              <b>Bell palsy treatment.</b> Oral steroids within 72 h for age 16 years and older (AAO-HNS 2013, strong; AAN 2012, Level A, reaffirmed 2026), for example prednisolone 60 mg daily for 5 days then reduced by 10 mg daily (10 days in all). Antivirals alone: no. Antiviral added to steroid: an option, benefit at most modest. Tape or patch the eye and lubricate. Children: a placebo-controlled trial (ages 6 months to &lt;18 y) found no benefit of prednisolone at 1 month (49% vs 57% recovered, underpowered); most recover anyway. Refer if new neurologic signs, eye symptoms, or incomplete recovery at 3 months.
            </div>
          )}
          <p className="text-xs text-muted-foreground">Vesicles in the ear canal or on the palate with an LMN palsy: Ramsay Hunt syndrome (varicella zoster), with worse recovery. Bilateral LMN palsy: think Lyme disease, GBS, sarcoidosis, HIV.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── 14. HINTS exam */
function HintsTool() {
  const [hit, setHit] = useState<L.Hit>('corrective');
  const [nyst, setNyst] = useState<L.Nyst>('fixed');
  const [skew, setSkew] = useState(false);
  const [hear, setHear] = useState(false);
  const r = L.hints(hit, nyst, skew, hear);
  const presets: Record<string, [L.Hit, L.Nyst, boolean, boolean]> = { neuritis: ['corrective', 'fixed', false, false], cereb: ['normal', 'changing', false, false], skew: ['corrective', 'fixed', true, false], aica: ['corrective', 'fixed', false, true], none: ['normal', 'none', false, false] };
  return (
    <Frame id="hints-exam" title="HINTS exam for acute vestibular syndrome" sub="For continuous vertigo lasting hours to days WITH nystagmus. Any one dangerous sign makes it central: INFARCT = Impulse Normal, Fast-phase Alternating, Refixation on Cover Test." src={['lc-kattah2009', 'lc-grace3']}>
      <Chips label="Patients" onPick={(k) => { const p = presets[k]; setHit(p[0]); setNyst(p[1]); setSkew(p[2]); setHear(p[3]); }} items={[{ v: 'neuritis', l: 'Vestibular neuritis' }, { v: 'cereb', l: 'Cerebellar stroke' }, { v: 'skew', l: 'Pontine stroke with skew' }, { v: 'aica', l: 'New deafness' }, { v: 'none', l: 'No nystagmus' }]} />
      <div className="mt-3 grid gap-2 md:grid-cols-3">
        <Segmented label="H: head impulse" value={hit} onChange={setHit} options={[{ v: 'corrective', l: 'Corrective saccade' }, { v: 'normal', l: 'Normal' }]} />
        <Segmented label="N: nystagmus" value={nyst} onChange={setNyst} options={[{ v: 'none', l: 'None' }, { v: 'fixed', l: 'Direction-fixed horiz.' }, { v: 'changing', l: 'Direction-changing' }, { v: 'vertical', l: 'Vertical/torsional' }]} />
        <Segmented label="TS: test of skew" value={skew ? 'y' : 'n'} onChange={(v) => setSkew(v === 'y')} options={[{ v: 'n', l: 'No refixation' }, { v: 'y', l: 'Vertical refixation' }]} />
      </div>
      <div className="mt-2"><Toggle label="New unilateral hearing loss (HINTS-plus)" on={hear} onChange={setHear} /></div>
      <div className="mt-3 grid gap-3 md:grid-cols-2" aria-live="polite">
        <Verdict tone={r.verdict === 'central' ? 'stop' : r.verdict === 'peripheral' ? 'ok' : 'info'} title={r.verdict === 'central' ? 'CENTRAL pattern: stroke until proven otherwise' : r.verdict === 'peripheral' ? 'PERIPHERAL pattern (benign HINTS)' : 'HINTS does not apply'}>
          <ul className="list-disc pl-5">{r.fired.map((f) => <li key={f}>{f}</li>)}</ul>
          <div className="mt-1">{r.next}</div>
        </Verdict>
        <div className="space-y-1 text-sm">
          <div className="grid grid-cols-3 gap-2"><Stat label="Sensitivity (2009)" value="100%" /><Stat label="Specificity" value="96%" /><Stat label="Early DWI false −" value="12%" /></div>
          <p className="text-xs text-muted-foreground">Kattah 2009: 101 high-risk patients (76 central, 25 peripheral), examined by neuro-otology-trained clinicians. Typical neurologic signs were absent in about half of strokes. GRACE-3 (SAEM 2023): use HINTS only if trained, only with nystagmus; do not use CT; MRI to confirm central or equivocal results; HINTS done by untrained emergency clinicians is inaccurate and is not the standard of care.</p>
          <p className="text-xs text-muted-foreground">Paradox to remember: an ABNORMAL head impulse is reassuring (peripheral nerve lesion); a NORMAL one in a patient with acute vertigo and nystagmus is dangerous.</p>
        </div>
      </div>
    </Frame>
  );
}

export const TOOLS_LOCAL: Record<string, () => ReactElement> = {
  'lesion-localizer': () => <LocalizerTool />,
  'umn-lmn': () => <UmnLmnTool />,
  'aphasia-classifier': () => <AphasiaTool />,
  'homunculus': () => <HomunculusTool />,
  'reflex-hammer': () => <ReflexTool />,
  'cord-section': () => <CordTool />,
  'dermatome-map': () => <DermatomeTool />,
  'root-finder': () => <RootTool />,
  'asia-grader': () => <AsiaTool />,
  'eom-simulator': () => <EomTool />,
  'visual-fields': () => <VisualFieldTool />,
  'pupil-lab': () => <PupilTool />,
  'face-palsy': () => <FaceTool />,
  'hints-exam': () => <HintsTool />,
};
