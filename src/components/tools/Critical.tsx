/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as C from '@/lib/clinical/critical';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';

function Chips<K extends string>({ items, onPick, label, active }: { items: { v: K; l: string }[]; onPick: (v: K) => void; label: string; active?: K }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)}
          className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5', active === p.v && 'border-primary bg-primary/10')}>
          {p.l}
        </button>
      ))}
    </div>
  );
}

/** A tappable item that shows its points or tag. */
function Item({ label, pts, on, onChange, hint }: { label: string; pts?: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className="min-w-0">{label}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
      {pts !== undefined && <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{pts}</span>}
    </button>
  );
}

/** One criterion line that lights up when met. */
function Crit({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={cn('flex items-start gap-2 rounded-lg px-2 py-1 text-xs transition', ok ? 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-200' : 'text-muted-foreground')}>
      <span aria-hidden className={cn('mt-0.5 inline-block h-3 w-3 shrink-0 rounded-full border', ok ? 'border-emerald-600 bg-emerald-500' : 'border-muted-foreground/50')} />
      <span><span className="sr-only">{ok ? 'met: ' : 'not met: '}</span>{children}</span>
    </li>
  );
}

function Step({ tone, title, children }: { tone: Tone; title: string; children?: ReactNode }) {
  const cls: Record<Tone, string> = {
    ok: 'border-emerald-500/50 bg-emerald-500/10', warn: 'border-amber-500/50 bg-amber-500/10', stop: 'border-rose-500/50 bg-rose-500/10', info: 'border-sky-500/50 bg-sky-500/10',
  };
  return (
    <div className={cn('min-w-0 rounded-xl border p-2 text-sm', cls[tone])}>
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-0.5 text-xs opacity-90">{children}</div>}
    </div>
  );
}

const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animation clock (s): rAF loop that stops on unmount, pauses while hidden, starts paused under reduced motion. */
function useClock(period: number, speed: number) {
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const [t, setT] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (now: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) {
        const d = Math.min(0.1, (now - last.current) / 1000) * speed;
        setT((x) => (period > 0 ? (x + d) % period : 0));
      }
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing, period, speed]);
  const safeT = Number.isFinite(t) ? Math.min(Math.max(0, t), Math.max(0, period - 1e-6)) : 0;
  return { t: safeT, playing, setPlaying };
}

function PlayButton({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  return (
    <Button variant="outline" onClick={onToggle} aria-label={playing ? 'Pause animation' : 'Play animation'}>
      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? 'Pause' : 'Play'}
    </Button>
  );
}

/* ═════════════════════════ HEADACHE */

/* ───────────── ICHD-3 classifier */
type IchdState = Omit<C.IchdIn, 'auraSymptoms' | 'auraChars'> & { aura: boolean[]; chars: boolean[] };
const AURA_SYM = ['Visual', 'Sensory', 'Speech or language', 'Motor', 'Brainstem', 'Retinal'];
const AURA_CHARS = ['Spreads gradually over >=5 min', 'Two or more symptoms in succession', 'Each symptom lasts 5-60 min', 'At least one unilateral', 'At least one positive (sparkles, tingling)', 'Headache within 60 min'];
const ICHD_BASE: IchdState = {
  attacks: 8, durationH: 12, age: 28, unilateral: true, pulsating: true, intensity: 'moderate', aggravated: true,
  nausea: true, photo: true, phono: true, orbital: false, autonomic: false, restless: false, perDay: 0.2,
  aura: [false, false, false, false, false, false], chars: [false, false, false, false, false, false],
};
const ICHD_PRESETS: Record<string, IchdState> = {
  mwoa: ICHD_BASE,
  child: { ...ICHD_BASE, age: 9, durationH: 3, unilateral: false, attacks: 6 },
  aura: { ...ICHD_BASE, attacks: 3, aura: [true, true, false, false, false, false], chars: [true, true, true, true, true, true] },
  cluster: { ...ICHD_BASE, attacks: 20, durationH: 0.75, intensity: 'severe', pulsating: false, aggravated: false, nausea: false, photo: false, phono: false, orbital: true, autonomic: true, restless: true, perDay: 2 },
  tth: { ...ICHD_BASE, attacks: 14, durationH: 6, unilateral: false, pulsating: false, intensity: 'mild', aggravated: false, nausea: false, photo: true, phono: false },
};

function IchdTool() {
  const [s, setS] = useState<IchdState>(ICHD_PRESETS.mwoa);
  const set = <K extends keyof IchdState>(k: K, v: IchdState[K]) => setS((p) => ({ ...p, [k]: v }));
  const r = C.ichd({ ...s, auraSymptoms: s.aura.filter(Boolean).length, auraChars: s.chars.filter(Boolean).length });
  const minH = s.age < 18 ? 2 : 4;
  const dx: { tone: Tone; title: string; body: string } = r.isCluster
    ? { tone: 'warn', title: 'Cluster headache (ICHD-3 3.1)', body: 'Short severe orbital attacks with autonomic signs or restlessness. Abort with high-flow oxygen or SC sumatriptan; start verapamil prevention with a baseline ECG.' }
    : r.isMwa && r.isMwoa
      ? { tone: 'info', title: 'Migraine with aura and without aura', body: 'Both sets of criteria are met: code both types when attacks of each kind occur.' }
      : r.isMwa
        ? { tone: 'info', title: 'Migraine with aura (ICHD-3 1.2)', body: 'Two or more attacks with fully reversible aura meeting at least 3 of the 6 characteristics. Motor aura means hemiplegic migraine: avoid triptans.' }
        : r.isMwoa
          ? { tone: 'info', title: 'Migraine without aura (ICHD-3 1.1)', body: `At least 5 attacks of ${minH}-72 h with ${r.pain} of 4 pain features and the associated features.` }
          : r.isTth
            ? { tone: 'ok', title: 'Tension-type headache (ICHD-3 2.x)', body: 'Bilateral, pressing, mild-moderate, no nausea and at most one of photophobia or phonophobia. Frequency (days a month) sets infrequent, frequent or chronic.' }
            : { tone: 'stop', title: 'No ICHD-3 primary diagnosis fits', body: 'Look at the unmet criteria below. A pattern that fits nothing is also a reason to screen for secondary causes with SNNOOP10.' };
  return (
    <Frame id="ichd-classifier" title="ICHD-3 headache classifier" sub="Enter the attack pattern. Each criterion lights up as it is met; the verdict names the diagnosis and the rule that fired." src={['cc-ichd3']}>
      <Chips label="Patients" onPick={(k) => setS(ICHD_PRESETS[k])} items={[{ v: 'mwoa', l: 'Adult migraine' }, { v: 'child', l: 'Child, 9 y' }, { v: 'aura', l: 'Visual + sensory aura' }, { v: 'cluster', l: 'Night-time eye pain' }, { v: 'tth', l: 'Band-like pressure' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Attacks so far" value={s.attacks} min={1} max={30} onChange={(v) => set('attacks', v)} />
        <Slider label="Untreated duration" value={s.durationH} min={0.25} max={168} step={0.25} unit=" h" onChange={(v) => set('durationH', v)} hint={`${Math.round(s.durationH * 60)} min`} />
        <Slider label="Age" value={s.age} min={4} max={90} unit=" y" onChange={(v) => set('age', v)} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Segmented label="Pain intensity" value={s.intensity} onChange={(v) => set('intensity', v)} options={[{ v: 'mild', l: 'Mild' }, { v: 'moderate', l: 'Moderate' }, { v: 'severe', l: 'Severe' }]} />
        <Slider label="Attacks per day at most" value={s.perDay} min={0.1} max={10} step={0.1} onChange={(v) => set('perDay', v)} hint="0.5 = one every other day" />
      </div>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        <Item label="One-sided" on={s.unilateral} onChange={(v) => set('unilateral', v)} />
        <Item label="Pulsating" on={s.pulsating} onChange={(v) => set('pulsating', v)} />
        <Item label="Worse with or avoids routine activity" on={s.aggravated} onChange={(v) => set('aggravated', v)} />
        <Item label="Nausea or vomiting" on={s.nausea} onChange={(v) => set('nausea', v)} />
        <Item label="Photophobia" on={s.photo} onChange={(v) => set('photo', v)} />
        <Item label="Phonophobia" on={s.phono} onChange={(v) => set('phono', v)} />
        <Item label="Orbital, supraorbital or temporal" on={s.orbital} onChange={(v) => set('orbital', v)} />
        <Item label="Ipsilateral autonomic signs" hint="tearing, red eye, rhinorrhea, ptosis, miosis, sweating" on={s.autonomic} onChange={(v) => set('autonomic', v)} />
        <Item label="Restless or agitated during attacks" on={s.restless} onChange={(v) => set('restless', v)} />
      </div>
      <details className="mt-3 rounded-xl border p-2">
        <summary className="cursor-pointer text-sm font-medium">Aura ({s.aura.filter(Boolean).length} symptoms, {s.chars.filter(Boolean).length} of 6 characteristics)</summary>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          {AURA_SYM.map((l, i) => <Item key={l} label={l} on={s.aura[i]} onChange={(v) => set('aura', s.aura.map((x, j) => (j === i ? v : x)))} />)}
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {AURA_CHARS.map((l, i) => <Item key={l} label={l} on={s.chars[i]} onChange={(v) => set('chars', s.chars.map((x, j) => (j === i ? v : x)))} />)}
        </div>
      </details>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Migraine without aura</div><ul className="space-y-0.5">
          <Crit ok={r.mwoa.A}>A: 5 or more attacks ({s.attacks})</Crit><Crit ok={r.mwoa.B}>B: {minH}-72 h{s.age < 18 ? ' (under 18)' : ''}</Crit><Crit ok={r.mwoa.C}>C: 2 or more of 4 pain features ({r.pain})</Crit><Crit ok={r.mwoa.D}>D: nausea, or photo- plus phonophobia</Crit></ul></div>
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Migraine with aura</div><ul className="space-y-0.5">
          <Crit ok={r.mwa.A}>A: 2 or more attacks</Crit><Crit ok={r.mwa.B}>B: at least 1 reversible aura symptom</Crit><Crit ok={r.mwa.C}>C: 3 or more of 6 characteristics</Crit></ul></div>
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Tension-type</div><ul className="space-y-0.5">
          <Crit ok={r.tth.A}>A: 10 or more episodes</Crit><Crit ok={r.tth.B}>B: 30 min to 7 days</Crit><Crit ok={r.tth.C}>C: 2 of bilateral, pressing, mild-moderate, not aggravated ({r.tthC})</Crit><Crit ok={r.tth.D}>D: no nausea; at most one of photo/phono</Crit></ul></div>
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Cluster</div><ul className="space-y-0.5">
          <Crit ok={r.cluster.A}>A: 5 or more attacks</Crit><Crit ok={r.cluster.B}>B: severe unilateral orbital, 15-180 min</Crit><Crit ok={r.cluster.C}>C: autonomic signs or restlessness</Crit><Crit ok={r.cluster.D}>D: every other day to 8/day</Crit></ul></div>
      </div>
      <div className="mt-3"><Verdict tone={dx.tone} title={dx.title}>{dx.body}</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Every ICHD-3 diagnosis also needs "not better accounted for by another ICHD-3 diagnosis": a secondary cause must be considered first.</p>
    </Frame>
  );
}

/* ───────────── SNNOOP10 red flags */
const FLAGS: { k: string; letter: string; label: string; causes: string; urgent: boolean }[] = [
  { k: 'sys', letter: 'S', label: 'Systemic symptoms, including fever', causes: 'meningitis, encephalitis, brain abscess, vasculitis', urgent: true },
  { k: 'neo', letter: 'N', label: 'Neoplasm history', causes: 'brain metastasis (lung, breast, melanoma)', urgent: false },
  { k: 'def', letter: 'N', label: 'Neurologic deficit or decreased consciousness', causes: 'stroke, intracranial hemorrhage, mass; aura is a diagnosis of exclusion', urgent: true },
  { k: 'sud', letter: 'O', label: 'Onset sudden (peak <1 min, thunderclap)', causes: 'subarachnoid hemorrhage first; RCVS, cerebral venous thrombosis, intracranial hypotension', urgent: true },
  { k: 'old', letter: 'O', label: 'Older age: onset after 65 years', causes: 'giant cell arteritis, stroke', urgent: false },
  { k: 'pat', letter: 'P', label: 'Pattern change or recent new headache', causes: 'cerebral venous thrombosis, tumor', urgent: false },
  { k: 'pos', letter: 'P', label: 'Positional headache', causes: 'intracranial hypotension from a CSF leak', urgent: false },
  { k: 'pre', letter: 'P', label: 'Precipitated by sneezing, coughing or exercise', causes: 'Chiari I malformation, posterior fossa lesion', urgent: false },
  { k: 'pap', letter: 'P', label: 'Papilledema', causes: 'mass, hydrocephalus, venous thrombosis, intracranial hypertension', urgent: true },
  { k: 'prg', letter: 'P', label: 'Progressive or atypical presentation', causes: 'cerebral venous thrombosis, other structural causes', urgent: false },
  { k: 'pgy', letter: 'P', label: 'Pregnancy or puerperium', causes: 'preeclampsia, pituitary apoplexy, venous stroke', urgent: true },
  { k: 'eye', letter: 'P', label: 'Painful eye with autonomic features', causes: 'posterior fossa, pituitary or cavernous sinus lesion; glaucoma in the differential', urgent: false },
  { k: 'tra', letter: 'P', label: 'Post-traumatic onset', causes: 'traumatic intracranial bleed (red flag when acute)', urgent: true },
  { k: 'imm', letter: 'P', label: 'Pathology of the immune system (HIV, immunosuppression)', causes: 'toxoplasmosis, primary CNS lymphoma, PML, opportunistic infection', urgent: false },
  { k: 'pk', letter: 'P', label: 'Painkiller overuse or new drug at onset', causes: 'medication-overuse headache, drug-induced headache', urgent: false },
];
const FLAG_PRESETS: Record<string, Record<string, boolean>> = { thunder: { sud: true }, gca: { old: true, pat: true }, pp: { pgy: true, pat: true }, moh: { pk: true }, none: {} };
function RedFlagsTool() {
  const [on, setOn] = useState<Record<string, boolean>>(FLAG_PRESETS.thunder);
  const fired = FLAGS.filter((f) => on[f.k]);
  const urgent = fired.filter((f) => f.urgent);
  const onlyPk = fired.length > 0 && fired.every((f) => f.k === 'pk');
  return (
    <Frame id="red-flags" title="SNNOOP10 red-flag screen" sub="Tick what the history and exam show. Each flag names the secondary causes it points to and how fast to act." src={['cc-snnoop10']}>
      <Chips label="Patients" onPick={(k) => setOn(FLAG_PRESETS[k])}
        items={[{ v: 'thunder', l: 'Peak in 30 s at the gym' }, { v: 'gca', l: '72 y, new temporal pain' }, { v: 'pp', l: 'Day 5 postpartum' }, { v: 'moh', l: 'Daily analgesics' }, { v: 'none', l: 'Clear' }]} />
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {FLAGS.map((f) => <Item key={f.k} label={f.label} pts={f.letter} on={!!on[f.k]} onChange={(v) => setOn({ ...on, [f.k]: v })} />)}
      </div>
      <div className="mt-3" aria-live="polite">
        {fired.length === 0 ? (
          <Verdict tone="ok" title="No SNNOOP10 flag">Secondary headache is unlikely: classify the primary headache with ICHD-3 and treat. Re-screen if the pattern changes.</Verdict>
        ) : onlyPk ? (
          <Verdict tone="warn" title="Medication overuse is the likely driver">Count treatment days per drug class against the MOH thresholds; reduce the overused drug and start prevention.</Verdict>
        ) : (
          <Verdict tone={urgent.length ? 'stop' : 'warn'} title={urgent.length ? 'Urgent evaluation today' : 'Investigate before calling it primary'}>
            <ul className="mt-1 space-y-1">
              {fired.map((f) => <li key={f.k}><b>{f.label}:</b> {f.causes}.</li>)}
            </ul>
            {on.sud && <p className="mt-1">Thunderclap headache is treated as subarachnoid hemorrhage until proven otherwise; a normal exam does not exclude it.</p>}
          </Verdict>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Red flags prompt testing or observation; orange flags are alarming only together with other flags. The list has not been validated prospectively.</p>
    </Frame>
  );
}

/* ───────────── Acute treatment ladder and preventive picker */
type Setting = 'home' | 'ed' | 'child' | 'preg' | 'cluster';
function LadderTool() {
  const [setting, setSetting] = useState<Setting>('home');
  const [vasc, setVasc] = useState(false);
  const [cyp, setCyp] = useState(false);
  const [drive, setDrive] = useState(false);
  const [wt, setWt] = useState(30);
  const [age, setAge] = useState(10);
  const [days, setDays] = useState(6);
  const [childbearing, setChildbearing] = useState(true);
  const ibuRaw = Math.round(wt * 10);
  const ibu = Math.min(ibuRaw, 400);
  const steps: { tone: Tone; title: string; body: string }[] = [];
  if (setting === 'home') {
    steps.push({ tone: 'ok', title: '1. Mild to moderate attack', body: 'NSAID or acetaminophen, taken early.' });
    steps.push(vasc
      ? { tone: 'stop', title: '2. Triptan barred', body: 'Coronary disease, stroke or TIA, uncontrolled hypertension or hemiplegic/basilar migraine contraindicate triptans.' }
      : { tone: 'info', title: '2. Moderate to severe: triptan', body: 'For example sumatriptan 6 mg SC (repeat once after >=1 h, max 12 mg/24 h). No ergot or other triptan within 24 h; no MAO-A inhibitor within 2 weeks.' });
    steps.push(cyp
      ? { tone: 'warn', title: '3. Ubrogepant barred; rimegepant possible', body: 'Strong CYP3A4 inhibitors (ketoconazole, itraconazole, clarithromycin) contraindicate ubrogepant. Rimegepant ODT 75 mg, max 75 mg/24 h.' }
      : { tone: 'info', title: '3. Gepant', body: 'Ubrogepant 50 or 100 mg, repeat after 2 h, max 200 mg/24 h; or rimegepant ODT 75 mg, max 75 mg/24 h. Not vasoconstrictors.' });
    steps.push(drive
      ? { tone: 'warn', title: '4. Lasmiditan: poor fit', body: 'No driving or machinery for at least 8 h after each dose.' }
      : { tone: 'info', title: '4. Lasmiditan', body: '50, 100 or 200 mg, one dose per 24 h; 5-HT1F agonist; Schedule V; no driving for 8 h.' });
  } else if (setting === 'ed') {
    steps.push({ tone: 'ok', title: 'Must offer (Level A)', body: 'Prochlorperazine IV; greater occipital nerve block.' });
    steps.push({ tone: 'info', title: 'Should offer (Level B)', body: `Metoclopramide IV, ketorolac IV, dexketoprofen IV, supraorbital nerve block${vasc ? '; sumatriptan SC is barred by vascular disease' : ', sumatriptan SC'}.` });
    steps.push({ tone: 'info', title: 'May offer (Level C)', body: 'Chlorpromazine IV, dexamethasone IV, valproate IV.' });
    steps.push({ tone: 'stop', title: 'Do not offer', body: 'Hydromorphone IV (Level A must not); paracetamol IV (should not).' });
  } else if (setting === 'child') {
    steps.push({ tone: 'ok', title: '1. Ibuprofen 10 mg/kg', body: `${wt} kg -> ${ibu} mg${ibuRaw > 400 ? ' (capped here at a 400 mg single dose)' : ''}. Acetaminophen also works. Treat early.` });
    steps.push(age >= 12
      ? { tone: 'info', title: '2. Triptan, 12-17 y', body: 'Approved: rizatriptan, almotriptan, zolmitriptan nasal spray, sumatriptan/naproxen.' }
      : age >= 6
        ? { tone: 'info', title: '2. Triptan, 6-11 y', body: 'Rizatriptan is the only triptan approved from age 6.' }
        : { tone: 'warn', title: '2. Under 6 years', body: 'No triptan is FDA-approved; rely on ibuprofen or acetaminophen and specialist advice.' });
    steps.push({ tone: 'stop', title: 'Avoid', body: 'Opioids (no evidence). Gepants, lasmiditan, atogepant and CGRP antibodies are labeled for adults only.' });
  } else if (setting === 'preg') {
    steps.push({ tone: 'warn', title: 'Re-screen first', body: 'Pregnancy and puerperium are SNNOOP10 flags: preeclampsia, pituitary apoplexy, venous stroke.' });
    steps.push({ tone: 'stop', title: 'Valproate contraindicated', body: 'Contraindicated for migraine prevention in pregnancy (boxed warning: neural tube defects, malformations, lower IQ).' });
    steps.push({ tone: 'info', title: 'Newer drugs', body: 'Gepant, lasmiditan and CGRP antibody labels carry no pregnancy indication; choose acute and preventive drugs with obstetric input.' });
  } else {
    steps.push({ tone: 'ok', title: 'Abort the attack', body: `Oxygen 100% by non-rebreather at 12-15 L/min for 15-20 min${vasc ? '' : '; or sumatriptan 6 mg SC; or zolmitriptan 5-10 mg nasal'}.` });
    if (vasc) steps.push({ tone: 'stop', title: 'Triptans barred', body: 'Vascular disease: rely on oxygen.' });
    steps.push({ tone: 'info', title: 'Bridge', body: 'Suboccipital steroid injection, or prednisone 50-80 mg/day tapered over 10-12 days, while prevention starts.' });
    steps.push({ tone: 'info', title: 'Prevent', body: 'Verapamil >=240 mg/day with a baseline ECG; lithium if verapamil fails. Galcanezumab 300 mg at cluster onset then monthly (episodic cluster).' });
  }
  return (
    <Frame id="migraine-ladder" title="Acute treatment ladder and preventive picker" sub="Pick the setting and the barriers. The ladder lists the next step with doses and why each option is in or out." src={['cc-ahs-ed2025', 'cc-sumatriptan', 'cc-ubrogepant', 'cc-rimegepant', 'cc-lasmiditan', 'cc-aan-peds2019', 'cc-afp-cluster2022']}>
      <Segmented label="Setting" value={setting} onChange={setSetting} options={[{ v: 'home', l: 'Adult, home' }, { v: 'ed', l: 'Adult, ED' }, { v: 'child', l: 'Child' }, { v: 'preg', l: 'Pregnant' }, { v: 'cluster', l: 'Cluster' }]} />
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Toggle label="Vascular disease" hint="CAD, stroke/TIA, uncontrolled BP, hemiplegic migraine" on={vasc} onChange={setVasc} />
        <Toggle label="Strong CYP3A4 inhibitor" on={cyp} onChange={setCyp} />
        <Toggle label="Must drive within 8 h" on={drive} onChange={setDrive} />
      </div>
      {setting === 'child' && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Slider label="Weight" value={wt} min={10} max={80} unit=" kg" onChange={setWt} />
          <Slider label="Age" value={age} min={3} max={17} unit=" y" onChange={setAge} />
        </div>
      )}
      <ol className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        {steps.map((s) => <li key={s.title}><Step tone={s.tone} title={s.title}>{s.body}</Step></li>)}
      </ol>
      <div className="mt-4 rounded-xl border p-3">
        <div className="text-sm font-semibold">Preventive picker</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Slider label="Migraine days per month" value={days} min={0} max={30} onChange={setDays} />
          <Toggle label="Could become pregnant" on={childbearing} onChange={setChildbearing} />
        </div>
        <div className="mt-2 text-sm" aria-live="polite">
          {setting === 'cluster' ? (
            <p>Cluster prevention is verapamil, lithium or galcanezumab, not migraine preventives.</p>
          ) : days < 4 ? (
            <p className="text-muted-foreground">Few attacks: prevention is optional unless attacks are disabling or acute drugs fail or are overused.</p>
          ) : (
            <ul className="space-y-1">
              {setting !== 'child' && <li><b>CGRP-targeting, first-line option (AHS 2024):</b> atogepant 10/30/60 mg daily{days >= 15 ? ' (60 mg for chronic migraine)' : ''}; rimegepant 75 mg every other day (labeled for episodic migraine); galcanezumab 240 mg load then 120 mg monthly.</li>}
              <li><b>Older first-line drugs</b> remain options; choose by comorbidity.</li>
              {childbearing && setting !== 'child' && <li className="text-rose-700 dark:text-rose-300"><b>Valproate:</b> contraindicated for migraine prevention in pregnancy or without effective contraception.</li>}
              {setting === 'child' && <li>CGRP-targeting drugs are not labeled for children.</li>}
            </ul>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────── Headache calendar */
type Paint = 'headache' | 'migrainous' | 'triptan' | 'simple' | 'opioid' | 'erase';
const EMPTY_DAY: C.DayMark = { headache: false, migrainous: false, triptan: false, simple: false, opioid: false };
const makeMonth = (hd: number[], mig: number[], trip: number[], simple: number[], opi: number[]): C.DayMark[] =>
  Array.from({ length: 30 }, (_, i) => ({ headache: hd.includes(i) || mig.includes(i), migrainous: mig.includes(i), triptan: trip.includes(i), simple: simple.includes(i), opioid: opi.includes(i) }));
const every = (start: number, step: number, n: number) => Array.from({ length: n }, (_, i) => start + i * step).filter((d) => d < 30);
const CAL_PRESETS: Record<string, C.DayMark[]> = {
  episodic: makeMonth([], [2, 3, 9, 15, 16, 24], [2, 9, 15, 24], [3, 16], []),
  cmMoh: makeMonth(every(0, 2, 15).concat([1, 5, 9, 13]), every(0, 3, 10), every(0, 3, 10).concat([1]), every(1, 4, 8), []),
  cmOnly: makeMonth(every(0, 2, 15), every(0, 3, 10), [0, 6, 12, 18, 24], [2, 8], []),
};
const PAINT_COLOR: Record<Exclude<Paint, 'erase'>, string> = { headache: AMBER, migrainous: RED, triptan: BLUE, simple: TEAL, opioid: VIOLET };
function CalendarTool() {
  const [days, setDays] = useState<C.DayMark[]>(CAL_PRESETS.cmMoh);
  const [paint, setPaint] = useState<Paint>('headache');
  const [months, setMonths] = useState(4);
  const s = C.calendarSummary(days);
  const tap = (i: number) => setDays((d) => d.map((x, j) => {
    if (j !== i) return x;
    if (paint === 'erase') return EMPTY_DAY;
    const next = { ...x, [paint]: !x[paint] };
    if (paint === 'migrainous' && next.migrainous) next.headache = true;
    if (paint === 'headache' && !next.headache) next.migrainous = false;
    return next;
  }));
  const long = months > 3;
  return (
    <Frame id="headache-calendar" title="Headache and medication calendar" sub="Paint a 30-day month. Chronic migraine and medication-overuse criteria are evaluated live, by drug class." src={['cc-ichd3']}>
      <Chips label="Months" onPick={(k) => setDays(CAL_PRESETS[k])} items={[{ v: 'episodic', l: 'Episodic migraine' }, { v: 'cmMoh', l: 'Chronic + overuse' }, { v: 'cmOnly', l: 'Chronic, no overuse' }]} />
      <div className="mt-3">
        <Segmented label="Paint" value={paint} onChange={setPaint} options={[{ v: 'headache', l: 'Headache' }, { v: 'migrainous', l: 'Migrainous' }, { v: 'triptan', l: 'Triptan' }, { v: 'simple', l: 'NSAID/APAP' }, { v: 'opioid', l: 'Opioid/combo' }, { v: 'erase', l: 'Erase' }]} />
      </div>
      <div className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-10" aria-label="30-day calendar">
        {days.map((d, i) => (
          <button key={`day${i + 1}`} type="button" onClick={() => tap(i)} aria-label={`Day ${i + 1}: ${[d.migrainous ? 'migrainous headache' : d.headache ? 'headache' : 'no headache', d.triptan && 'triptan', d.simple && 'simple analgesic', d.opioid && 'opioid or combination'].filter(Boolean).join(', ')}`}
            className="relative flex aspect-square min-w-0 flex-col items-center justify-center rounded-lg border text-xs transition hover:border-primary"
            style={{ background: d.migrainous ? 'hsl(0 70% 52% / .25)' : d.headache ? 'hsl(38 92% 50% / .25)' : undefined }}>
            <span className="tabular-nums">{i + 1}</span>
            <span className="flex h-1.5 gap-0.5">
              {d.triptan && <span className="h-1.5 w-1.5 rounded-full" style={{ background: PAINT_COLOR.triptan }} />}
              {d.simple && <span className="h-1.5 w-1.5 rounded-full" style={{ background: PAINT_COLOR.simple }} />}
              {d.opioid && <span className="h-1.5 w-1.5 rounded-full" style={{ background: PAINT_COLOR.opioid }} />}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {(['headache', 'migrainous', 'triptan', 'simple', 'opioid'] as const).map((k) => <span key={k} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: PAINT_COLOR[k] }} />{k === 'simple' ? 'NSAID/acetaminophen' : k === 'opioid' ? 'opioid/combination' : k}</span>)}
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setDays(Array.from({ length: 30 }, () => EMPTY_DAY))}><RotateCcw className="h-3 w-3" /> Clear</Button>
      </div>
      <div className="mt-3"><Slider label="This pattern has lasted" value={months} min={1} max={12} unit=" months" onChange={setMonths} hint="Both diagnoses need more than 3 months" /></div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Headache days" value={s.hd} tone={s.hd >= 15 ? RED : undefined} />
        <Stat label="Migrainous days" value={s.mig} tone={s.mig >= 8 ? RED : undefined} />
        <Stat label="Triptan days" value={s.trip} tone={s.tripOver ? RED : undefined} />
        <Stat label="Simple / opioid days" value={`${s.simple} / ${s.opi}`} tone={s.simpleOver || s.opiOver ? RED : undefined} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Chronic migraine (1.3)</div><ul className="space-y-0.5">
          <Crit ok={s.hd >= 15}>Headache 15 or more days/month ({s.hd})</Crit><Crit ok={s.mig >= 8}>Migrainous 8 or more days/month ({s.mig})</Crit><Crit ok={long}>For more than 3 months ({months})</Crit></ul></div>
        <div className="rounded-xl border p-2"><div className="mb-1 text-sm font-semibold">Medication-overuse headache (8.2)</div><ul className="space-y-0.5">
          <Crit ok={s.hd >= 15}>Headache 15 or more days/month</Crit><Crit ok={s.tripOver}>Triptan 10 or more days ({s.trip})</Crit><Crit ok={s.simpleOver}>Simple analgesic 15 or more days ({s.simple})</Crit><Crit ok={s.opiOver}>Opioid or combination 10 or more days ({s.opi})</Crit><Crit ok={s.multiOver}>Several classes, 10 or more days in total</Crit><Crit ok={long}>Overuse for more than 3 months</Crit></ul></div>
      </div>
      <div className="mt-3" aria-live="polite">
        {s.chronicMigraine && s.moh && long ? (
          <Verdict tone="stop" title="Chronic migraine with medication-overuse headache">Code both. Start prevention and cut acute treatment days below the class threshold.</Verdict>
        ) : s.chronicMigraine && long ? (
          <Verdict tone="warn" title="Chronic migraine without overuse">Prevention is indicated; acute treatment days are within limits.</Verdict>
        ) : s.moh && long ? (
          <Verdict tone="warn" title="Medication-overuse headache">Headache on 15 or more days with overuse for more than 3 months, though fewer than 8 migrainous days.</Verdict>
        ) : s.chronicMigraine || s.moh ? (
          <Verdict tone="info" title="Day counts met, duration not yet">Both diagnoses need the pattern for more than 3 months.</Verdict>
        ) : (
          <Verdict tone="ok" title="Not chronic">Fewer than 15 headache days a month, or no overuse. Acute treatment days this month: {s.acuteDays}.</Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ═════════════════════════ INTRACRANIAL PRESSURE */

/* ───────────── Monro-Kellie volume-pressure curve */
type Age = 'adult' | 'child';
const MK_PRESETS: Record<string, { mass: number; edema: number; blood: number; map: number }> = {
  edh: { mass: 35, edema: 5, blood: 3, map: 95 },
  diffuse: { mass: 0, edema: 32, blood: 8, map: 80 },
  early: { mass: 15, edema: 5, blood: 0, map: 85 },
  normal: { mass: 0, edema: 0, blood: 0, map: 85 },
};
function MonroKellieTool() {
  const [age, setAge] = useState<Age>('adult');
  const [p, setP] = useState(MK_PRESETS.diffuse);
  const [headUp, setHeadUp] = useState(false);
  const [drain, setDrain] = useState(false);
  const [osmo, setOsmo] = useState(false);
  const [hv, setHv] = useState(false);
  const [dc, setDc] = useState(false);
  const set = (k: keyof typeof p, v: number) => setP((x) => ({ ...x, [k]: v }));
  const E = dc ? 0.035 : 0.08;
  const raw = p.mass + p.edema + p.blood;
  const removed = (headUp ? 3 : 0) + (drain ? 10 : 0) + (osmo ? Math.min(p.edema, 12) : 0) + (hv ? 6 : 0);
  const dV = raw - removed;
  const icp = C.icpFromVolume(dV, 8, E);
  const icpBefore = C.icpFromVolume(raw, 8, 0.08);
  const slope = C.icpSlope(dV, E);
  const cppV = p.map - icp;
  const thr = age === 'adult' ? 22 : 20;
  const cppLo = age === 'adult' ? 60 : 40;
  const cppHi = age === 'adult' ? 70 : 50;
  const zone = slope < 0.5 ? 'compensated' : slope < 2 ? 'transition' : 'decompensated';
  const curve = (e: number) => Array.from({ length: 91 }, (_, i) => { const v = -20 + i; return [v, Math.min(90, C.icpFromVolume(v, 8, e))] as [number, number]; });
  const why: string[] = [];
  if (headUp) why.push('Head up 30 degrees, midline: improves venous outflow (about 3 mL here).');
  if (drain) why.push('EVD drainage removes CSF, the fastest volume to give back (10 mL here).');
  if (osmo) why.push('Osmotherapy draws water from brain with an intact barrier; it shrinks edema, not a hematoma.');
  if (hv) why.push('Hyperventilation shrinks blood volume by vasoconstriction but lowers cerebral blood flow: a brief bridge only.');
  if (dc) why.push('Craniectomy opens the box: the same volume now costs far less pressure (flatter curve).');
  return (
    <Frame id="monro-kellie" title="Monro-Kellie: the volume-pressure curve" sub="Add volume and watch the operating point climb the exponential curve. Then intervene and see how much pressure each step buys, and what it costs." src={['cc-icp-review2014', 'cc-btf2016', 'cc-btf-peds2019', 'cc-sibicc2019']}>
      <div className="flex flex-wrap items-center gap-3">
        <Chips label="Patients" onPick={(k) => setP(MK_PRESETS[k])} items={[{ v: 'normal', l: 'Normal' }, { v: 'early', l: 'Small contusion' }, { v: 'edh', l: 'Expanding epidural' }, { v: 'diffuse', l: 'Diffuse swelling' }]} />
        <Segmented value={age} onChange={setAge} options={[{ v: 'adult', l: 'Adult' }, { v: 'child', l: 'Child' }]} label="Thresholds" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Slider label="Mass lesion" value={p.mass} min={0} max={60} unit=" mL" onChange={(v) => set('mass', v)} />
        <Slider label="Brain edema" value={p.edema} min={0} max={40} unit=" mL" onChange={(v) => set('edema', v)} />
        <Slider label="Extra blood volume" value={p.blood} min={0} max={20} unit=" mL" hint="fever, high CO2, venous obstruction" onChange={(v) => set('blood', v)} />
        <Slider label="MAP" value={p.map} min={40} max={130} unit=" mmHg" onChange={(v) => set('map', v)} />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0">
          <Plot w={360} h={250} x={[-20, 70]} y={[0, 90]} xLabel="Volume added (mL)" yLabel="ICP (mmHg)" xTicks={[-20, 0, 20, 40, 60]} yTicks={[0, 20, 40, 60, 80]} title="Intracranial volume-pressure curve">
            {(sx, sy) => (
              <g>
                <rect x={sx(-20)} y={sy(90)} width={sx(70) - sx(-20)} height={sy(thr) - sy(90)} fill={RED} fillOpacity={0.07} />
                <line x1={sx(-20)} x2={sx(70)} y1={sy(thr)} y2={sy(thr)} stroke={RED} strokeDasharray="4 3" />
                <text x={sx(68)} y={sy(thr) - 3} fontSize={9} textAnchor="end" fill={RED}>treat {age === 'adult' ? '>22' : '>=20'} mmHg</text>
                {dc && <path d={pathOf(curve(0.08), sx, sy)} fill="none" stroke="currentColor" className="text-muted-foreground" strokeDasharray="3 3" />}
                <path d={pathOf(curve(E), sx, sy)} fill="none" stroke={BLUE} strokeWidth={2.5} />
                <text x={sx(-16)} y={sy(14)} fontSize={9} fill={GREEN}>compensated</text>
                <text x={sx(38)} y={sy(70)} fontSize={9} fill={RED}>decompensated</text>
                {removed > 0 && <circle cx={sx(Math.max(-20, Math.min(70, raw)))} cy={sy(Math.min(90, icpBefore))} r={5} fill="none" stroke="currentColor" className="text-muted-foreground" />}
                <circle cx={sx(Math.max(-20, Math.min(70, dV)))} cy={sy(Math.min(90, icp))} r={7} fill={icp > thr ? RED : GREEN} stroke="white" strokeWidth={1.5} />
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">Schematic exponential model (ICP = baseline + e^(E x volume) - 1); real curves differ by patient. Hollow circle: before interventions.</p>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="ICP" value={`${Math.round(icp)}`} tone={icp > thr ? RED : GREEN} />
            <Stat label="CPP" value={`${Math.round(cppV)}`} tone={cppV < cppLo ? RED : cppV > cppHi + 20 ? AMBER : GREEN} />
            <Stat label="dP/dV" value={slope.toFixed(1)} tone={zone === 'decompensated' ? RED : zone === 'transition' ? AMBER : GREEN} />
          </div>
          <CppBar cpp={cppV} lo={cppLo} hi={cppHi} />
          <div className="grid gap-1.5">
            <Toggle label="Head up 30 degrees, neck midline" on={headUp} onChange={setHeadUp} />
            <Toggle label="Drain CSF (EVD)" on={drain} onChange={setDrain} />
            <Toggle label="Hyperosmolar bolus" on={osmo} onChange={setOsmo} />
            <Toggle label="Hyperventilate (bridge only)" on={hv} onChange={setHv} />
            <Toggle label="Decompressive craniectomy" on={dc} onChange={setDc} />
          </div>
        </div>
      </div>
      <div className="mt-3" aria-live="polite">
        <Verdict tone={icp > thr || cppV < cppLo ? 'stop' : zone !== 'compensated' ? 'warn' : 'ok'}
          title={`${zone === 'compensated' ? 'On the flat part' : zone === 'transition' ? 'At the knee of the curve' : 'On the steep part'}: each extra mL now adds ${slope.toFixed(1)} mmHg`}>
          {icp > thr ? `ICP ${Math.round(icp)} mmHg is above the ${age === 'adult' ? 'BTF 22' : 'pediatric 20'} mmHg threshold. ` : `ICP ${Math.round(icp)} mmHg is below threshold. `}
          {cppV < cppLo ? `CPP ${Math.round(cppV)} mmHg is below ${cppLo}: lower ICP and support MAP. ` : cppV > cppHi + 20 ? `CPP ${Math.round(cppV)} is high; avoid pushing CPP above ${cppHi} with fluids and pressors. ` : `CPP ${Math.round(cppV)} mmHg is acceptable (target ${cppLo}-${cppHi}). `}
          {zone !== 'compensated' && 'Reserve is gone: a small bleed, a cough or a rise in CO2 can now cause a large pressure spike.'}
          {why.length > 0 && <ul className="mt-1 list-disc pl-4">{why.map((w) => <li key={w}>{w}</li>)}</ul>}
        </Verdict>
      </div>
    </Frame>
  );
}

function CppBar({ cpp, lo, hi }: { cpp: number; lo: number; hi: number }) {
  const w = 300, pad = 10, max = 130;
  const sx = (v: number) => pad + (Math.max(0, Math.min(max, v)) / max) * (w - 2 * pad);
  return (
    <svg viewBox={`0 0 ${w} 44`} className="h-auto w-full" role="img" aria-label={`CPP ${Math.round(cpp)} mmHg, target ${lo}-${hi}`}>
      <rect x={sx(0)} y={14} width={sx(lo) - sx(0)} height={10} fill={RED} fillOpacity={0.35} />
      <rect x={sx(lo)} y={14} width={sx(hi) - sx(lo)} height={10} fill={GREEN} fillOpacity={0.5} />
      <rect x={sx(hi)} y={14} width={sx(max) - sx(hi)} height={10} fill={AMBER} fillOpacity={0.3} />
      {[0, lo, hi, max].map((t) => <text key={t} x={sx(t)} y={38} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t}</text>)}
      <polygon points={`${sx(cpp) - 5},6 ${sx(cpp) + 5},6 ${sx(cpp)},14`} fill="currentColor" />
      <text x={sx(cpp)} y={5} fontSize={8} textAnchor="middle" fill="currentColor">CPP</text>
    </svg>
  );
}

/* ───────────── ICP waveform generator */
function IcpWaveTool() {
  const [comp, setComp] = useState(80);
  const [mean, setMean] = useState(14);
  const [hr, setHr] = useState(80);
  const [slow, setSlow] = useState<'none' | 'B' | 'A'>('none');
  const c = comp / 100;
  const { t, playing, setPlaying } = useClock(6, 1);
  const beat = useMemo(() => Array.from({ length: 101 }, (_, i) => [i / 100, C.icpPulse(i / 100, c)] as [number, number]), [c]);
  const trace = useMemo(() => C.icpTrace(12, 1200, mean, c, hr, 'none'), [mean, c, hr]);
  const trend = useMemo(() => C.icpTrend(20, 400, mean, slow), [mean, slow]);
  const pk = C.pulsePeaks(c);
  const winStart = t;
  const visible = trace.filter(([x]) => x >= winStart && x <= winStart + 6).map(([x, y]) => [x - winStart, y] as [number, number]);
  const yMax = Math.max(40, Math.ceil((mean + 16) / 10) * 10);
  return (
    <Frame id="icp-waveform" title="ICP waveform: pulse shape and slow waves" sub="Lower the compliance and watch P2 overtake P1 before the mean pressure moves. Switch on Lundberg waves for the 20-minute trend." src={['cc-waveform2021', 'cc-icp-review2014']}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Slider label="Intracranial compliance" value={comp} min={0} max={100} unit="%" onChange={setComp} hint="100 = normal reserve" />
        <Slider label="Mean ICP" value={mean} min={5} max={40} unit=" mmHg" onChange={setMean} />
        <Slider label="Heart rate" value={hr} min={40} max={150} unit="/min" onChange={setHr} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="min-w-0">
          <Plot w={320} h={200} x={[0, 1]} y={[-0.3, 1.6]} xLabel="One cardiac cycle" yLabel="Relative pressure" xTicks={[0, 0.5, 1]} yTicks={[0, 0.5, 1, 1.5]} title="Single ICP pulse with P1, P2 and P3">
            {(sx, sy) => (
              <g>
                <path d={pathOf(beat, sx, sy)} fill="none" stroke={pk.p2 > pk.p1 ? RED : BLUE} strokeWidth={2.5} />
                {[{ l: 'P1', x: 0.12 }, { l: 'P2', x: 0.3 }, { l: 'P3', x: 0.52 }].map((m) => (
                  <text key={m.l} x={sx(m.x)} y={sy(C.icpPulse(m.x, c)) - 6} fontSize={11} fontWeight={700} textAnchor="middle" fill="currentColor">{m.l}</text>
                ))}
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">P2/P1 ratio {(pk.p2 / pk.p1).toFixed(2)}{pk.p2 > pk.p1 ? ': P2 exceeds P1, compliance is exhausted.' : ': P1 dominant, normal shape.'}</p>
        </div>
        <div className="min-w-0">
          <div className="overflow-x-auto">
            <Plot w={320} h={200} x={[0, 6]} y={[0, yMax]} xLabel="Seconds" yLabel="ICP (mmHg)" xTicks={[0, 2, 4, 6]} yTicks={[0, 10, 20, 30, 40].filter((v) => v <= yMax)} title="ICP monitor trace">
              {(sx, sy) => (
                <g>
                  <line x1={sx(0)} x2={sx(6)} y1={sy(22)} y2={sy(22)} stroke={RED} strokeDasharray="4 3" />
                  <path d={pathOf(visible, sx, sy)} fill="none" stroke={TEAL} strokeWidth={1.8} />
                </g>
              )}
            </Plot>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Pulse amplitude grows as compliance falls. Dashed line: 22 mmHg.</span>
            <PlayButton playing={playing} onToggle={() => setPlaying(!playing)} />
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Segmented label="Slow waves (20-minute trend)" value={slow} onChange={setSlow} options={[{ v: 'none', l: 'None' }, { v: 'B', l: 'Lundberg B' }, { v: 'A', l: 'Lundberg A (plateau)' }]} />
        <div className="mt-2 overflow-x-auto">
          <Plot w={360} h={180} x={[0, 20]} y={[0, 70]} xLabel="Minutes" yLabel="Mean ICP (mmHg)" xTicks={[0, 5, 10, 15, 20]} yTicks={[0, 20, 40, 60]} title="ICP trend">
            {(sx, sy) => (
              <g>
                <line x1={sx(0)} x2={sx(20)} y1={sy(50)} y2={sy(50)} stroke={AMBER} strokeDasharray="3 3" />
                <text x={sx(19.5)} y={sy(50) - 3} fontSize={9} textAnchor="end" fill={AMBER}>50 mmHg</text>
                <path d={pathOf(trend, sx, sy)} fill="none" stroke={slow === 'A' ? RED : BLUE} strokeWidth={2} />
              </g>
            )}
          </Plot>
        </div>
        <p className="mt-1 text-sm" aria-live="polite">
          {slow === 'A' ? 'A (plateau) wave: a steep rise to 50 mmHg or more lasting 5-20 minutes. It signals exhausted compliance and threatens perfusion; treat now.'
            : slow === 'B' ? 'B waves: rhythmic oscillations about 0.5-2 per minute, 20-30 mmHg above baseline, without sustained hypertension; they hint at reduced reserve.'
              : 'C waves (not shown) are small and follow arterial Traube-Hering waves; they are not considered harmful.'}
        </p>
      </div>
    </Frame>
  );
}

/* ───────────── Herniation syndromes on a coronal brain */
type Hern = 'subfalcine' | 'uncal' | 'kernohan' | 'central' | 'upward' | 'tonsillar';
const HERN: Record<Hern, { name: string; mass: [number, number, number]; arrows: [number, number, number, number][]; hi: string[]; displaced: string; compressed: string; pupil: string; motor: string; breathing: string }> = {
  subfalcine: { name: 'Subfalcine (cingulate)', mass: [108, 78, 22], arrows: [[140, 95, 200, 98]], hi: ['falx', 'aca'], displaced: 'Cingulate gyrus pushed under the falx by a high hemispheric mass.', compressed: 'Anterior cerebral artery (one or both).', pupil: 'Usually normal at this stage.', motor: 'Contralateral leg weakness from ACA-territory infarction.', breathing: 'Normal at first; it can progress to transtentorial herniation.' },
  uncal: { name: 'Uncal (lateral transtentorial)', mass: [86, 135, 24], arrows: [[118, 160, 158, 178]], hi: ['cn3L', 'pedL', 'pca'], displaced: 'Medial temporal lobe (uncus) squeezed over the tentorial edge.', compressed: 'Ipsilateral third nerve first, ipsilateral cerebral peduncle, posterior cerebral artery.', pupil: 'Ipsilateral dilated, then fixed pupil with oculomotor palsy.', motor: 'Contralateral hemiparesis (ipsilateral peduncle); contralateral hemianopia from PCA compression.', breathing: 'Late: abnormal breathing and loss of brainstem reflexes.' },
  kernohan: { name: 'Kernohan notch (false localizing)', mass: [86, 135, 24], arrows: [[118, 160, 158, 178], [176, 182, 206, 182]], hi: ['cn3L', 'pedR'], displaced: 'Uncal herniation shifts the midbrain sideways.', compressed: 'The OPPOSITE cerebral peduncle against the far tentorial edge.', pupil: 'Dilated pupil on the side of the mass (the reliable sign).', motor: 'Hemiparesis on the SAME side as the mass: a false localizing sign.', breathing: 'As for uncal herniation.' },
  central: { name: 'Central (downward)', mass: [180, 110, 0], arrows: [[150, 120, 165, 165], [210, 120, 195, 165], [180, 150, 180, 200]], hi: ['mid', 'pons'], displaced: 'Both temporal lobes or diffuse swelling push the diencephalon and midbrain down through the notch.', compressed: 'Diencephalon and midbrain, symmetrically.', pupil: 'Small, then midposition fixed pupils.', motor: 'Decorticate then decerebrate posturing.', breathing: 'Cheyne-Stokes (diencephalon) then central neurogenic hyperventilation (midbrain/upper pons), then apnea.' },
  upward: { name: 'Upward (cerebellar)', mass: [140, 232, 18], arrows: [[160, 222, 176, 192]], hi: ['mid', 'aq', 'sca'], displaced: 'A posterior fossa mass pushes the cerebellum and brainstem up through the notch.', compressed: 'Midbrain, cerebral aqueduct and posterior third ventricle (hydrocephalus), superior cerebellar arteries.', pupil: 'Patchy loss of brainstem reflexes.', motor: 'Ataxia and dysarthria early; somnolence later.', breathing: 'Breathing irregularities as it progresses.' },
  tonsillar: { name: 'Tonsillar (foramen magnum)', mass: [140, 232, 18], arrows: [[168, 250, 175, 282], [192, 250, 185, 282]], hi: ['med'], displaced: 'Cerebellar tonsils forced through the foramen magnum.', compressed: 'Medulla; CSF outflow (acute hydrocephalus).', pupil: 'Dysconjugate eye movements, nystagmus.', motor: 'Neck stiffness, decreasing consciousness.', breathing: 'Abrupt respiratory and cardiac arrest.' },
};
function HerniationTool() {
  const [h, setH] = useState<Hern>('uncal');
  const d = HERN[h];
  const on = (k: string) => d.hi.includes(k);
  const hiFill = 'hsl(0 75% 55% / .55)';
  return (
    <Frame id="herniation" title="Herniation syndromes" sub="Pick a syndrome. The coronal sketch shows the mass, the direction of shift and the structures compressed; the panel lists the pupil, motor and breathing signs." src={['cc-msd-herniation', 'cc-msd-coma']}>
      <Segmented value={h} onChange={setH} label="Syndrome" options={[{ v: 'subfalcine', l: 'Subfalcine' }, { v: 'uncal', l: 'Uncal' }, { v: 'kernohan', l: 'Kernohan' }, { v: 'central', l: 'Central' }, { v: 'upward', l: 'Upward' }, { v: 'tonsillar', l: 'Tonsillar' }]} />
      <div className="mt-3 grid gap-3 md:grid-cols-[1.1fr_1fr]">
        <svg viewBox="0 0 360 300" className="h-auto w-full" role="img" aria-label={`Coronal brain diagram: ${d.name}`}>
          <defs>
            <marker id="cc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={RED} /></marker>
          </defs>
          <g className="text-muted-foreground" stroke="currentColor" fill="none">
            <ellipse cx={180} cy={150} rx={160} ry={140} strokeWidth={3} />
            <path d="M40,105 Q60,40 175,32 L175,150 Q120,175 70,165 Q40,150 40,105 Z" fill="hsl(var(--muted))" />
            <path d="M320,105 Q300,40 185,32 L185,150 Q240,175 290,165 Q320,150 320,105 Z" fill="hsl(var(--muted))" />
            <line x1={180} y1={14} x2={180} y2={112} strokeWidth={on('falx') ? 3 : 2} stroke={on('falx') ? RED : 'currentColor'} />
            <path d="M28,175 L160,172 M200,172 L332,175" strokeWidth={3} />
            <path d="M118,98 q20,-14 40,0 q-6,18 -20,22 q-14,-4 -20,-22 Z M202,98 q20,-14 40,0 q-6,18 -20,22 q-14,-4 -20,-22 Z" fill="hsl(var(--background))" />
            <path d="M150,195 Q135,250 175,258 L185,258 Q225,250 210,195 Z" fill="hsl(var(--muted))" />
            <path d="M60,200 Q120,190 150,215 Q140,262 100,262 Q55,250 60,200 Z M300,200 Q240,190 210,215 Q220,262 260,262 Q305,250 300,200 Z" fill="hsl(var(--muted))" />
            <line x1={150} y1={292} x2={160} y2={268} strokeWidth={3} /><line x1={210} y1={292} x2={200} y2={268} strokeWidth={3} />
          </g>
          <rect x={164} y={150} width={32} height={42} rx={8} fill={on('mid') ? hiFill : 'hsl(var(--card))'} stroke="currentColor" className="text-muted-foreground" />
          <rect x={160} y={158} width={10} height={30} rx={4} fill={on('pedL') ? hiFill : 'transparent'} />
          <rect x={190} y={158} width={10} height={30} rx={4} fill={on('pedR') ? hiFill : 'transparent'} />
          {on('aq') && <circle cx={180} cy={172} r={4} fill={RED} />}
          <rect x={168} y={195} width={24} height={30} rx={6} fill={on('pons') ? hiFill : 'hsl(var(--card))'} stroke="currentColor" className="text-muted-foreground" />
          <rect x={171} y={228} width={18} height={42} rx={6} fill={on('med') ? hiFill : 'hsl(var(--card))'} stroke="currentColor" className="text-muted-foreground" />
          {on('cn3L') && <g><line x1={160} y1={168} x2={128} y2={190} stroke={RED} strokeWidth={2.5} /><text x={104} y={204} fontSize={10} fill={RED}>CN III</text></g>}
          {on('aca') && <text x={186} y={58} fontSize={10} fill={RED}>ACA</text>}
          {on('pca') && <text x={126} y={150} fontSize={10} fill={RED}>PCA</text>}
          {on('sca') && <text x={214} y={206} fontSize={10} fill={RED}>SCA</text>}
          {d.mass[2] > 0 && <circle cx={d.mass[0]} cy={d.mass[1]} r={d.mass[2]} fill="hsl(265 60% 58% / .45)" stroke={VIOLET} />}
          {d.mass[2] > 0 && <text x={d.mass[0]} y={d.mass[1] + 4} fontSize={10} textAnchor="middle" fill="currentColor">mass</text>}
          {d.arrows.map(([x1, y1, x2, y2]) => <line key={`${x1}-${y1}-${x2}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={RED} strokeWidth={3} markerEnd="url(#cc-arrow)" />)}
          <g fontSize={9} fill="currentColor" className="text-muted-foreground">
            <text x={184} y={24}>falx</text><text x={34} y={188}>tentorium</text><text x={214} y={290}>foramen magnum</text><text x={232} y={240}>cerebellum</text><text x={200} y={166}>midbrain</text>
          </g>
        </svg>
        <div className="min-w-0 space-y-2 text-sm" aria-live="polite">
          <div className="text-base font-semibold">{d.name}</div>
          <Step tone="info" title="What moves">{d.displaced}</Step>
          <Step tone="warn" title="What is compressed">{d.compressed}</Step>
          <Step tone="stop" title="Pupils and eyes">{d.pupil}</Step>
          <Step tone="stop" title="Motor">{d.motor}</Step>
          <Step tone="info" title="Breathing and course">{d.breathing}</Step>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Original schematic, not to scale. Late in any syndrome: Cushing reflex (systolic hypertension with wide pulse pressure, bradycardia, irregular breathing).</p>
    </Frame>
  );
}

/* ───────────── Osmotherapy dose calculator */
function OsmoTool() {
  const [child, setChild] = useState(false);
  const [wt, setWt] = useState(70);
  const [na, setNa] = useState(142);
  const [osm, setOsm] = useState(318);
  const [glu, setGlu] = useState(126);
  const [bun, setBun] = useState(14);
  const [gkg, setGkg] = useState(1);
  const [mlkg, setMlkg] = useState(3);
  const m = C.mannitol(wt, gkg);
  const s3 = C.saline3(wt, mlkg, true);
  const s23 = C.saline234(wt, child);
  const calc = C.calcOsm(na, glu, bun);
  const gap = osm - calc;
  const naHi = child ? 160 : 155;
  const naStop = child ? 170 : 160;
  const naTone: Tone = na >= naStop ? 'stop' : na >= naHi ? 'warn' : 'ok';
  const load = (ml: number, pct: number) => Math.round(ml * C.naPerMl(pct));
  return (
    <Frame id="osmo-dose" title="Hyperosmolar therapy calculator" sub="Weight and labs in; mannitol and hypertonic saline doses out, with sodium load, caps and the osmolar gap." src={['cc-btf2016', 'cc-btf-peds2019', 'cc-ncs-edema2020']}>
      <div className="flex flex-wrap items-center gap-3">
        <Chips label="Patients" onPick={(k) => { if (k === 'adult') { setChild(false); setWt(70); setNa(142); setOsm(318); setGlu(126); setBun(14); } else { setChild(true); setWt(14); setNa(146); setOsm(300); setGlu(110); setBun(10); } }} items={[{ v: 'adult', l: 'Adult 70 kg' }, { v: 'child', l: 'Child 14 kg' }]} />
        <Toggle label="Child (pediatric BTF doses)" on={child} onChange={setChild} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Weight" value={wt} min={3} max={150} unit=" kg" onChange={setWt} />
        <Slider label="Serum sodium" value={na} min={125} max={175} unit=" mmol/L" onChange={setNa} />
        <Slider label="Measured osmolality" value={osm} min={260} max={360} unit=" mOsm/kg" onChange={setOsm} />
        <Slider label="Glucose" value={glu} min={40} max={600} unit=" mg/dL" onChange={setGlu} />
        <Slider label="BUN" value={bun} min={2} max={120} unit=" mg/dL" onChange={setBun} />
        <Slider label="Mannitol" value={gkg} min={0.25} max={1} step={0.05} unit=" g/kg" onChange={setGkg} hint="BTF range 0.25-1 g/kg" />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Agent</th><th>Dose rule</th><th>Dose</th><th>Volume</th><th>Na load</th></tr></thead>
          <tbody>
            <tr className="border-t"><td className="py-1 font-medium">Mannitol 20%</td><td>{m.gPerKg} g/kg bolus</td><td className="tabular-nums">{m.grams} g</td><td className="tabular-nums">{m.ml20} mL</td><td>none (osmotic diuretic)</td></tr>
            {child ? (
              <tr className="border-t"><td className="py-1 font-medium">3% NaCl bolus</td><td>{mlkg} mL/kg over 10-20 min</td><td>-</td><td className="tabular-nums">{s3.value} mL</td><td className="tabular-nums">{load(s3.value, 3)} mmol</td></tr>
            ) : (
              <tr className="border-t"><td className="py-1 font-medium">3% NaCl</td><td colSpan={4} className="text-xs text-muted-foreground">Adult bolus volumes vary by protocol; NCS 2020 gives no single dose.</td></tr>
            )}
            {child && <tr className="border-t"><td className="py-1 font-medium">3% NaCl infusion</td><td>0.1-1.0 mL/kg/h</td><td>-</td><td className="tabular-nums">{Math.round(wt * 0.1 * 10) / 10}-{Math.round(wt * 10) / 10} mL/h</td><td>-</td></tr>}
            <tr className="border-t"><td className="py-1 font-medium">23.4% NaCl</td><td>{s23.note}</td><td>-</td><td className="tabular-nums">{s23.value} mL{s23.capped ? ' (capped)' : ''}</td><td className="tabular-nums">{load(s23.value, 23.4)} mmol</td></tr>
          </tbody>
        </table>
      </div>
      {child && <div className="mt-2"><Slider label="3% bolus" value={mlkg} min={2} max={5} step={0.5} unit=" mL/kg" onChange={setMlkg} /></div>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Calculated osm" value={Math.round(calc)} />
        <Stat label="Osmolar gap" value={Math.round(gap)} tone={gap >= 20 ? AMBER : undefined} />
        <Stat label="Sodium" value={na} tone={naTone === 'ok' ? GREEN : naTone === 'warn' ? AMBER : RED} />
      </div>
      <div className="mt-3 grid gap-2" aria-live="polite">
        <Verdict tone={naTone} title={naTone === 'ok' ? 'Sodium allows more hypertonic saline' : naTone === 'warn' ? `Sodium at the ${naHi} mmol/L caution line` : `Sodium at or above ${naStop} mmol/L`}>
          {child ? 'Pediatric BTF: avoid sustained Na above 160 (deep vein thrombosis) and above 170 for more than 72 h (thrombocytopenia, anemia).' : 'NCS 2020: an upper sodium of 155-160 mEq/L and chloride of 110-115 mEq/L may be reasonable to limit kidney injury.'}
        </Verdict>
        <Verdict tone={gap >= 20 ? 'warn' : 'info'} title={`Osmolar gap ${Math.round(gap)} mOsm/kg`}>
          Gap = measured - (2 x Na + glucose/18 + BUN/2.8). A high gap means unmeasured osmoles, often mannitol still circulating. NCS prefers the gap over osmolality to time the next mannitol dose, but the common 20 mOsm/kg cut-off has no supporting evidence.
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">23.4% saline goes through a central line. Concentrations: 3% = {Math.round(C.naPerMl(3) * 1000)} mmol/L; 23.4% = {C.naPerMl(23.4).toFixed(1)} mmol/mL. Give boluses for raised ICP; SIBICC advises against mannitol infusions and scheduled dosing.</p>
    </Frame>
  );
}

/* ═════════════════════════ COMA AND BRAIN DEATH */

/* ───────────── GCS and FOUR in one panel */
const GCS_E = ['None', 'To pressure', 'To sound', 'Spontaneous'];
const GCS_V = ['None', 'Sounds', 'Words', 'Confused', 'Orientated'];
const GCS_M = ['None', 'Extension', 'Abnormal flexion', 'Normal flexion', 'Localising', 'Obeys commands'];
const FOUR_E = ['Eyelids stay closed with pain', 'Eyelids closed, open to pain', 'Eyelids closed, open to loud voice', 'Eyelids open, not tracking', 'Eyelids open or opened, tracking or blinking to command'];
const FOUR_M = ['No response to pain or generalized myoclonus status', 'Extension to pain', 'Flexion to pain', 'Localizing to pain', 'Thumbs-up, fist or peace sign'];
const FOUR_B = ['Absent pupil, corneal and cough reflexes', 'Pupil and corneal reflexes absent', 'Pupil or corneal reflexes absent', 'One pupil wide and fixed', 'Pupil and corneal reflexes present'];
const FOUR_R = ['Breathes at ventilator rate or apnea', 'Breathes above ventilator rate', 'Not intubated, irregular breathing', 'Not intubated, Cheyne-Stokes pattern', 'Not intubated, regular breathing'];
interface GfState { e: number; v: number; vNT: boolean; m: number; prs: number; fe: number; fm: number; fb: number; fr: number }
const GF_PRESETS: Record<string, GfState> = {
  tbi: { e: 2, v: 1, vNT: true, m: 4, prs: 0, fe: 1, fm: 3, fb: 4, fr: 1 },
  herniating: { e: 1, v: 1, vNT: true, m: 2, prs: 1, fe: 0, fm: 1, fb: 3, fr: 1 },
  lockedin: { e: 4, v: 1, vNT: false, m: 1, prs: 0, fe: 4, fm: 0, fb: 4, fr: 4 },
  confused: { e: 4, v: 4, vNT: false, m: 6, prs: 0, fe: 4, fm: 4, fb: 4, fr: 4 },
};
function ScoreRow({ label, names, value, onChange, base }: { label: string; names: string[]; value: number; onChange: (v: number) => void; base: number }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-semibold">{label}</legend>
      <div className="mt-1 grid gap-1">
        {names.map((n, i) => {
          const pts = i + base;
          return (
            <button key={n} type="button" aria-pressed={value === pts} onClick={() => onChange(pts)}
              className={cn('flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-left text-xs transition', value === pts ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
              <span className="min-w-0">{n}</span><span className="shrink-0 font-bold tabular-nums">{pts}</span>
            </button>
          );
        }).reverse()}
      </div>
    </fieldset>
  );
}
function GcsFourTool() {
  const [s, setS] = useState<GfState>(GF_PRESETS.tbi);
  const set = (k: keyof GfState) => (v: number | boolean) => setS((o) => ({ ...o, [k]: v }));
  const gcs = C.gcsTotal(s.e, s.v, s.m);
  const gcsShown = s.vNT ? `E${s.e} VNT M${s.m}` : `E${s.e} V${s.v} M${s.m} = ${gcs}`;
  const gp = C.gcsP(gcs, s.prs);
  const four = C.fourTotal(s.fe, s.fm, s.fb, s.fr);
  const sev = C.tbiSeverity(gcs);
  const bars: [string, number, number, string][] = [['E', s.fe, 4, BLUE], ['M', s.fm, 4, VIOLET], ['B', s.fb, 4, AMBER], ['R', s.fr, 4, TEAL]];
  return (
    <Frame id="gcs-four" title="GCS, GCS-Pupils and FOUR score" sub="Score the same patient on both scales. GCS records eyes, verbal and motor; FOUR adds brainstem reflexes and breathing and works in intubated patients." src={['cc-gcs', 'cc-gcsp2018', 'cc-four2005', 'cc-four2009']}>
      <Chips label="Patients" onPick={(k) => setS(GF_PRESETS[k])} items={[{ v: 'tbi', l: 'Intubated TBI' }, { v: 'herniating', l: 'Herniating' }, { v: 'lockedin', l: 'Locked-in' }, { v: 'confused', l: 'Confused, talking' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">Glasgow Coma Scale</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <ScoreRow label="Eyes (E)" names={GCS_E} value={s.e} onChange={set('e')} base={1} />
            <div className="min-w-0">
              <ScoreRow label="Verbal (V)" names={GCS_V} value={s.v} onChange={set('v')} base={1} />
              <div className="mt-1"><Toggle label="Not testable (intubated)" on={s.vNT} onChange={set('vNT')} /></div>
            </div>
            <ScoreRow label="Motor (M)" names={GCS_M} value={s.m} onChange={set('m')} base={1} />
          </div>
          <Segmented label="Pupils unreactive to light" value={String(s.prs) as '0' | '1' | '2'} onChange={(v) => set('prs')(Number(v))} options={[{ v: '0', l: 'Neither (0)' }, { v: '1', l: 'One (1)' }, { v: '2', l: 'Both (2)' }]} />
        </div>
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">FOUR score (Full Outline of UnResponsiveness)</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <ScoreRow label="Eye response" names={FOUR_E} value={s.fe} onChange={set('fe')} base={0} />
            <ScoreRow label="Motor response" names={FOUR_M} value={s.fm} onChange={set('fm')} base={0} />
            <ScoreRow label="Brainstem reflexes" names={FOUR_B} value={s.fb} onChange={set('fb')} base={0} />
            <ScoreRow label="Respiration" names={FOUR_R} value={s.fr} onChange={set('fr')} base={0} />
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="GCS" value={s.vNT ? `${s.e + s.m}+NT` : gcs} />
        <Stat label="Record as" value={<span className="text-sm">{gcsShown}</span>} />
        <Stat label="GCS-P (GCS - pupil score)" value={s.vNT ? 'needs V' : gp} />
        <Stat label="FOUR" value={`${four}/16`} />
      </div>
      <svg viewBox="0 0 360 70" className="mt-2 h-auto w-full" role="img" aria-label={`FOUR components: eye ${s.fe}, motor ${s.fm}, brainstem ${s.fb}, respiration ${s.fr}`}>
        {bars.map(([l, v, max, col], i) => (
          <g key={l}>
            <text x={i * 90 + 4} y={14} fontSize={11} fill="currentColor">{l} {v}/{max}</text>
            <rect x={i * 90 + 4} y={22} width={80} height={14} rx={4} fill="currentColor" opacity={0.12} />
            <rect x={i * 90 + 4} y={22} width={(80 * v) / max} height={14} rx={4} fill={col} />
          </g>
        ))}
        <text x={4} y={60} fontSize={10} fill="currentColor" className="text-muted-foreground">FOUR 0 with absent brainstem reflexes and apnea is the clinical picture that prompts a formal BD/DNC evaluation.</text>
      </svg>
      <div className="mt-2 grid gap-2">
        {!s.vNT && <Verdict tone={sev === 'severe' ? 'stop' : sev === 'moderate' ? 'warn' : 'ok'} title={`GCS ${gcs}: ${sev} band if this is a head injury after resuscitation`}>Mild 13-15, moderate 9-12, severe 3-8. Report E, V and M separately: the motor score carries most of the prognostic weight.</Verdict>}
        {s.vNT && <Verdict tone="info" title="Verbal not testable">Write VNT and report E and M; do not invent a verbal score or a total. FOUR needs no verbal response, which is why it suits intubated patients.</Verdict>}
        {s.fe === 4 && s.fm <= 1 && <Verdict tone="warn" title="Eyes track or blink to command but limbs barely move">This mismatch suggests locked-in syndrome (ventral pons). GCS would read low; FOUR E4 captures the preserved awareness.</Verdict>}
        {s.fb <= 3 && s.fb >= 2 && <Verdict tone="stop" title="Brainstem signs on FOUR">A wide fixed pupil or lost pupil/corneal reflexes points to herniation or brainstem injury, which GCS does not record.</Verdict>}
      </div>
    </Frame>
  );
}

/* ───────────── Coma localizer on a brainstem ladder */
const CL_PRESETS: Record<string, C.ComaIn> = {
  metabolic: { pupils: 'small-reactive', occ: 'intact', corneal: true, motor: 'localizes', breathing: 'cheyne-stokes' },
  uncal: { pupils: 'unilateral-dilated', occ: 'dysconjugate', corneal: true, motor: 'decerebrate', breathing: 'cnh' },
  pontine: { pupils: 'pinpoint', occ: 'absent', corneal: false, motor: 'decerebrate', breathing: 'apneustic' },
  medullary: { pupils: 'midposition-fixed', occ: 'absent', corneal: false, motor: 'none', breathing: 'ataxic' },
};
const LEVEL_NAME: Record<C.Level, string> = { metabolic: 'Toxic-metabolic pattern', hemispheres: 'Both hemispheres', diencephalon: 'Diencephalon (thalamus, hypothalamus)', midbrain: 'Midbrain', pons: 'Pons', medulla: 'Medulla' };
function ComaLocalizerTool() {
  const [x, setX] = useState<C.ComaIn>(CL_PRESETS.uncal);
  const r = C.comaLevel(x);
  const set = <K extends keyof C.ComaIn>(k: K) => (v: C.ComaIn[K]) => setX((o) => ({ ...o, [k]: v }));
  const rungs: { k: C.Level; y: number; h: number }[] = [
    { k: 'hemispheres', y: 10, h: 50 }, { k: 'diencephalon', y: 66, h: 34 }, { k: 'midbrain', y: 106, h: 34 }, { k: 'pons', y: 146, h: 44 }, { k: 'medulla', y: 196, h: 40 },
  ];
  const hitLevels = new Set(r.hits.map((h) => h.level));
  return (
    <Frame id="coma-localizer" title="Coma localizer" sub="Enter the bedside findings. Each finding lights the level it implies; the deepest level involved is the working localization." src={['cc-msd-coma', 'cc-msd-herniation']}>
      <Chips label="Patterns" onPick={(k) => setX(CL_PRESETS[k])} items={[{ v: 'metabolic', l: 'Metabolic' }, { v: 'uncal', l: 'Uncal herniation' }, { v: 'pontine', l: 'Pontine bleed' }, { v: 'medullary', l: 'Medullary failure' }]} />
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr]">
        <div className="min-w-0 space-y-2">
          <Segmented label="Pupils" value={x.pupils} onChange={set('pupils')} options={[{ v: 'normal-reactive', l: 'Normal, reactive' }, { v: 'small-reactive', l: 'Small, reactive' }, { v: 'midposition-fixed', l: 'Midposition fixed' }, { v: 'pinpoint', l: 'Pinpoint' }, { v: 'unilateral-dilated', l: 'One dilated, fixed' }]} />
          <Segmented label="Oculocephalic (doll's eyes)" value={x.occ} onChange={set('occ')} options={[{ v: 'intact', l: 'Full, conjugate' }, { v: 'dysconjugate', l: 'Dysconjugate' }, { v: 'absent', l: 'Absent' }]} />
          <Toggle label="Corneal reflex present" on={x.corneal} onChange={set('corneal')} />
          <Segmented label="Best motor response" value={x.motor} onChange={set('motor')} options={[{ v: 'localizes', l: 'Localizes' }, { v: 'decorticate', l: 'Decorticate' }, { v: 'decerebrate', l: 'Decerebrate' }, { v: 'none', l: 'None' }]} />
          <Segmented label="Breathing" value={x.breathing} onChange={set('breathing')} options={[{ v: 'normal', l: 'Regular' }, { v: 'cheyne-stokes', l: 'Cheyne-Stokes' }, { v: 'cnh', l: 'Hyperventilation' }, { v: 'apneustic', l: 'Apneustic' }, { v: 'ataxic', l: 'Ataxic' }, { v: 'apnea', l: 'Apnea' }]} />
        </div>
        <svg viewBox="0 0 300 250" className="h-auto w-full" role="img" aria-label={`Brainstem ladder; deepest level ${LEVEL_NAME[r.level]}`}>
          {rungs.map((g, i) => {
            const w = 200 - i * 26;
            const deep = g.k === r.level;
            const hit = hitLevels.has(g.k);
            return (
              <g key={g.k}>
                <rect x={150 - w / 2} y={g.y} width={w} height={g.h} rx={12} fill={deep ? 'hsl(0 70% 52% / .45)' : hit ? 'hsl(38 92% 50% / .35)' : 'hsl(var(--muted))'} stroke="currentColor" className="text-muted-foreground" />
                <text x={150} y={g.y + g.h / 2 + 4} textAnchor="middle" fontSize={11} fill="currentColor" fontWeight={deep ? 700 : 400}>{g.k === 'hemispheres' ? 'Cerebral hemispheres' : LEVEL_NAME[g.k]}</text>
              </g>
            );
          })}
          <text x={8} y={246} fontSize={9} fill="currentColor" className="text-muted-foreground">red = deepest level; amber = other levels implied</text>
        </svg>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        <Verdict tone={r.index >= 4 ? 'stop' : r.index >= 3 ? 'warn' : 'info'} title={`Working localization: ${LEVEL_NAME[r.level]}`}>
          {r.metabolicHint && r.index <= 2 ? 'Reactive pupils with intact oculocephalic and corneal reflexes favor toxic-metabolic or bihemispheric coma: the pupillary light reflex survives until late in metabolic coma. Check glucose, sodium, drugs, CO2, ammonia and an EEG for nonconvulsive status.' : 'A structural lesion at or above this level is likely. Image now; a falling level over time means herniation is progressing.'}
        </Verdict>
        <ul className="space-y-1 text-xs">
          {r.hits.map((h) => <li key={h.why} className="rounded-lg bg-muted/50 px-2 py-1"><span className="font-semibold">{LEVEL_NAME[h.level]}:</span> {h.why}</li>)}
        </ul>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Teaching model: sedatives, neuromuscular blockers, hypothermia and orbital trauma all distort these signs.</p>
    </Frame>
  );
}

/* ───────────── Brain death / DNC checklist engine (2023 guideline) */
type BdAge = 'adult' | 'child' | 'infant';
const BD_EXAM = [
  { k: 'coma', l: 'Coma: unresponsive to visual, auditory and tactile stimuli' },
  { k: 'motor', l: 'No motor response other than spinally mediated reflexes' },
  { k: 'pupils', l: 'Pupils nonreactive to bright light' },
  { k: 'occ', l: 'No oculocephalic reflex (only if cervical spine is cleared)' },
  { k: 'ovr', l: 'No oculovestibular reflex, both ears (when OCR is absent or untestable)' },
  { k: 'corneal', l: 'No corneal reflex' },
  { k: 'gag', l: 'No gag reflex' },
  { k: 'cough', l: 'No cough to tracheal suctioning' },
] as const;
function BdChecklistTool() {
  const [age, setAge] = useState<BdAge>('adult');
  const [hours, setHours] = useState(30);
  const [cause, setCause] = useState(true);
  const [temp, setTemp] = useState(36.5);
  const [bp, setBp] = useState(true);
  const [drugs, setDrugs] = useState(true);
  const [metab, setMetab] = useState(true);
  const [tof, setTof] = useState(true);
  const [exam, setExam] = useState<Record<string, boolean>>(() => Object.fromEntries(BD_EXAM.map((e) => [e.k, true])));
  const [apnea, setApnea] = useState<'positive' | 'breathed' | 'aborted' | 'not-done'>('positive');
  const [exams, setExams] = useState(1);
  const minH = age === 'infant' ? 48 : 24;
  const pre = [
    { ok: cause, l: 'Known, irreversible cause of brain injury explains the exam' },
    { ok: hours >= minH, l: `At least ${minH} h since the acute ${age === 'infant' ? 'brain injury (under 24 months)' : 'hypoxic-ischemic injury'}: now ${hours} h` },
    { ok: temp >= 36, l: `Core temperature at least 36 C: now ${temp.toFixed(1)} C` },
    { ok: bp, l: age === 'adult' ? 'SBP at least 100 and MAP at least 75 mmHg' : 'SBP and MAP at or above the 5th percentile for age' },
    { ok: drugs, l: 'CNS-depressant drugs cleared: at least 5 half-lives or low levels (pentobarbital under 5 µg/mL; alcohol 80 mg/dL or less)' },
    { ok: metab, l: 'No severe metabolic, endocrine or acid-base confounder' },
    { ok: tof, l: 'Neuromuscular blockade excluded (train-of-four)' },
  ];
  const preOk = pre.every((p) => p.ok);
  const examOk = BD_EXAM.every((e) => exam[e.k]);
  const needExams = age === 'adult' ? 1 : 2;
  let tone: Tone = 'info'; let title = ''; let body: ReactNode = '';
  if (!preOk) { tone = 'warn'; title = 'Prerequisites not met: do not start the examination'; body = 'Correct what can be corrected (warm, support blood pressure, wait for drugs to clear, reverse blockade) and wait the minimum time. If a confounder cannot be removed, the evaluation cannot proceed on the exam alone.'; }
  else if (!examOk) { tone = 'ok'; title = 'A brainstem function is present: the patient does not meet BD/DNC'; body = 'Any preserved brainstem reflex or motor response from the brain ends the evaluation. Continue care and re-evaluate if the picture changes.'; }
  else if (apnea === 'breathed') { tone = 'ok'; title = 'Respiratory effort seen: not BD/DNC'; body = 'Any breath during the apnea test means the medulla works.'; }
  else if (apnea === 'aborted' || apnea === 'not-done') { tone = 'warn'; title = 'Exam consistent, apnea test not completed: use an ancillary test'; body = <>Acceptable: 4-vessel catheter angiography, radionuclide perfusion scintigraphy, or transcranial Doppler (adults only). Not acceptable: EEG, SSEP, CT angiography, MRI/MRA. A test showing flow means the patient is not declared.</>; }
  else if (exams < needExams) { tone = 'warn'; title = `${age === 'adult' ? '' : 'Children need a second examination'}`; body = 'A second clinician repeats the full examination and a second apnea test at least 12 h after the first.'; }
  else { tone = 'stop'; title = 'Criteria met: death by neurologic criteria'; body = `Time of death is when the final apnea test blood gas result is reported. ${age === 'adult' ? 'One examination suffices in adults; a second is optional.' : 'Two examinations by two clinicians at least 12 h apart, each with an apnea test.'}`; }
  return (
    <Frame id="bd-checklist" title="Death by neurologic criteria: checklist" sub="2023 AAN/AAP/CNS/SCCM consensus guideline. Work down: prerequisites, examination, apnea test, then the ancillary-test branch." src={['cc-greer2023']}>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Age" value={age} onChange={(v) => { setAge(v); setExams(1); }} options={[{ v: 'adult', l: 'Adult' }, { v: 'child', l: 'Child 24 mo to <18 y' }, { v: 'infant', l: 'Infant 37 wk CGA to 24 mo' }]} />
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">1. Prerequisites</div>
          <Slider label="Hours since injury" value={hours} min={0} max={96} unit=" h" onChange={setHours} />
          <Slider label="Core temperature" value={temp} min={33} max={38.5} step={0.1} unit=" C" onChange={setTemp} />
          <Toggle label="Known irreversible cause" on={cause} onChange={setCause} />
          <Toggle label="Blood pressure at goal" on={bp} onChange={setBp} />
          <Toggle label="Drugs cleared" on={drugs} onChange={setDrugs} />
          <Toggle label="No metabolic confounder" on={metab} onChange={setMetab} />
          <Toggle label="No neuromuscular blockade" on={tof} onChange={setTof} />
          <ul className="space-y-1">{pre.map((p) => <Crit key={p.l} ok={p.ok}>{p.l}</Crit>)}</ul>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">2. Examination (all must be absent)</div>
          {BD_EXAM.map((e) => <Item key={e.k} label={e.l} on={exam[e.k]} onChange={(v) => setExam((o) => ({ ...o, [e.k]: v }))} pts={exam[e.k] ? 'absent' : 'present'} />)}
          {age === 'infant' && <p className="text-xs text-muted-foreground">Infants under 6 months: also no sucking or rooting reflex.</p>}
        </div>
        <div className="min-w-0 space-y-2">
          <div className="text-sm font-semibold">3. Apnea test</div>
          <Segmented label="Result" value={apnea} onChange={setApnea} options={[{ v: 'positive', l: 'No breaths, targets met' }, { v: 'breathed', l: 'Breath seen' }, { v: 'aborted', l: 'Aborted' }, { v: 'not-done', l: 'Cannot be done' }]} />
          <p className="text-xs text-muted-foreground">Positive: no respiratory effort with pH under 7.30 and PaCO2 at least 60 mmHg and at least 20 mmHg above baseline.</p>
          {age !== 'adult' && <Segmented label="Examinations completed" value={String(exams) as '1' | '2'} onChange={(v) => setExams(Number(v))} options={[{ v: '1', l: 'First' }, { v: '2', l: 'Second (12 h later)' }]} />}
        </div>
      </div>
      <div className="mt-3" aria-live="polite"><Verdict tone={tone} title={title || 'Second examination needed'}>{body}</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Do not evaluate infants under 37 weeks corrected gestational age. After rewarming from 35.5 C or below, wait at least 24 h.</p>
    </Frame>
  );
}

/* ───────────── Apnea test simulator */
function ApneaTool() {
  const [base, setBase] = useState(40);
  const [ph0, setPh0] = useState(7.4);
  const [rate, setRate] = useState(3);
  const [preox, setPreox] = useState(true);
  const [o2, setO2] = useState<'cpap' | 'catheter' | 'none'>('cpap');
  const [sbp0, setSbp0] = useState(125);
  const [sbpDrop, setSbpDrop] = useState(2);
  const [tEnd, setTEnd] = useState(8);
  const hco3 = 0.03 * base * 10 ** (ph0 - 6.1);
  const target = C.apneaTarget(base);
  const spo2At = (m: number) => {
    const k = o2 === 'cpap' ? 0.3 : o2 === 'catheter' ? 0.6 : 2.2;
    const lag = preox ? 3 : 0.5;
    return Math.max(50, 100 - Math.max(0, m - lag) * k * (preox ? 1 : 2));
  };
  const sbpAt = (m: number) => Math.max(40, sbp0 - sbpDrop * m);
  const pts: [number, number][] = Array.from({ length: 61 }, (_, i) => { const m = i * 0.25; return [m, C.apneaPaco2(base, rate, m)]; });
  const abortAt = pts.find(([m]) => spo2At(m) < 85 || sbpAt(m) < 100)?.[0];
  const end = Math.min(tEnd, abortAt ?? tEnd);
  const pEnd = C.apneaPaco2(base, rate, end);
  const phEnd = C.phFrom(pEnd, hco3);
  const met = pEnd >= target && phEnd < 7.3;
  const preBad = base < 35 || base > 45 || ph0 < 7.35 || ph0 > 7.45;
  const yMax = Math.max(80, Math.ceil(C.apneaPaco2(base, rate, 15) / 10) * 10);
  return (
    <Frame id="apnea-test" title="Apnea test simulator" sub="Disconnect from the ventilator, deliver oxygen, and watch PaCO2 climb toward 60 mmHg and baseline + 20. Abort rules run live." src={['cc-greer2023', 'cc-apnea2020']}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Slider label="Baseline PaCO2" value={base} min={28} max={55} unit=" mmHg" onChange={setBase} hint="Guideline start: 35-45" />
        <Slider label="Baseline pH" value={ph0} min={7.25} max={7.55} step={0.01} onChange={setPh0} hint="Guideline start: 7.35-7.45" />
        <Slider label="PaCO2 rise" value={rate} min={0.5} max={10.5} step={0.5} unit=" mmHg/min" onChange={setRate} hint="Observed 0.5-10.5; first minute modeled faster" />
        <Slider label="Starting SBP" value={sbp0} min={90} max={180} unit=" mmHg" onChange={setSbp0} />
        <Slider label="SBP fall" value={sbpDrop} min={0} max={10} unit=" mmHg/min" onChange={setSbpDrop} />
        <Slider label="Planned duration" value={tEnd} min={2} max={15} unit=" min" onChange={setTEnd} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Toggle label="Preoxygenated with 100% O2 for 10 min" on={preox} onChange={setPreox} />
        <Segmented label="Oxygen during test" value={o2} onChange={setO2} options={[{ v: 'cpap', l: 'CPAP / T-piece' }, { v: 'catheter', l: 'Tracheal catheter' }, { v: 'none', l: 'None' }]} />
      </div>
      <div className="mt-3 overflow-x-auto">
        <Plot w={380} h={230} x={[0, 15]} y={[20, yMax]} xLabel="minutes of apnea" yLabel="PaCO2 (mmHg)" xTicks={[0, 3, 6, 9, 12, 15]} yTicks={[20, 40, 60, 80, ...(yMax > 80 ? [yMax] : [])]} title="PaCO2 during the apnea test">
          {(sx, sy) => (
            <g>
              <line x1={sx(0)} x2={sx(15)} y1={sy(60)} y2={sy(60)} stroke={RED} strokeDasharray="5 4" />
              <text x={sx(15) - 2} y={sy(60) - 3} fontSize={9} textAnchor="end" fill={RED}>60 mmHg</text>
              {target > 60 && <><line x1={sx(0)} x2={sx(15)} y1={sy(target)} y2={sy(target)} stroke={AMBER} strokeDasharray="2 3" /><text x={sx(15) - 2} y={sy(target) - 3} fontSize={9} textAnchor="end" fill={AMBER}>baseline + 20</text></>}
              <path d={pathOf(pts, sx, sy)} fill="none" stroke={BLUE} strokeWidth={2.5} />
              {abortAt !== undefined && abortAt < tEnd && <line x1={sx(abortAt)} x2={sx(abortAt)} y1={sy(20)} y2={sy(yMax)} stroke={RED} strokeWidth={2} />}
              <circle cx={sx(end)} cy={sy(Math.min(yMax, pEnd))} r={5} fill={met ? RED : AMBER} />
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="End PaCO2" value={`${Math.round(pEnd)}`} tone={pEnd >= target ? RED : undefined} />
        <Stat label="End pH" value={phEnd.toFixed(2)} tone={phEnd < 7.3 ? RED : undefined} />
        <Stat label="SpO2 at end" value={`${Math.round(spo2At(end))}%`} tone={spo2At(end) < 85 ? RED : undefined} />
        <Stat label="Minutes to target" value={C.apneaMinutes(base, rate).toFixed(1)} />
      </div>
      <div className="mt-2 grid gap-2">
        {preBad && <Verdict tone="warn" title="Baseline out of range">Start with PaCO2 35-45 mmHg and pH 7.35-7.45. Correct a chronic CO2 retainer's baseline or use an ancillary test.</Verdict>}
        {abortAt !== undefined && abortAt < tEnd ? (
          <Verdict tone="warn" title={`Abort at ${abortAt.toFixed(1)} min`}>{spo2At(abortAt) < 85 ? 'SpO2 falling below 85%.' : 'SBP below 100 mmHg (adult limit).'} Draw an arterial gas and reconnect the ventilator. If the gas does not show the targets, the apnea test is incomplete: use an acceptable ancillary test.</Verdict>
        ) : met ? (
          <Verdict tone="stop" title="Targets met with no breaths: apnea test positive">PaCO2 {Math.round(pEnd)} mmHg (at least 60 and at least 20 above {base}) and pH {phEnd.toFixed(2)} under 7.30.</Verdict>
        ) : (
          <Verdict tone="info" title="Targets not yet reached">Extend the test while the patient is stable, or recheck a gas. The rise of PaCO2 is not linear or predictable; draw gases rather than assume a rate.</Verdict>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Teaching model only: oxygen and blood pressure curves are schematic. Complications in reports: hypotension 7-39%, hypoxemia 4-6%, arrhythmia about 1%.</p>
    </Frame>
  );
}

/* ═════════════════════════ HEAD INJURY */

/* ───────────── Canadian CT Head Rule, New Orleans and NICE from shared inputs */
interface CtIn {
  age: number; gcs0: number; gcs2: number; loc: boolean; amnesia: boolean; disoriented: boolean;
  anticoag: boolean; seizure: boolean; focal: boolean; unstable: boolean; pregnant: boolean;
  openDep: boolean; basal: boolean; vomits: number; retro30: boolean; dangerous: boolean;
  headache: boolean; intox: boolean; stm: boolean; aboveClav: boolean;
}
const CT_BASE: CtIn = { age: 40, gcs0: 15, gcs2: 15, loc: true, amnesia: false, disoriented: false, anticoag: false, seizure: false, focal: false, unstable: false, pregnant: false, openDep: false, basal: false, vomits: 0, retro30: false, dangerous: false, headache: false, intox: false, stm: false, aboveClav: false };
const CT_PRESETS: Record<string, Partial<CtIn>> = {
  low: { age: 28, headache: false },
  elderly: { age: 72 },
  drunk: { age: 24, intox: true, aboveClav: true },
  anticoag: { age: 58, anticoag: true, loc: false, amnesia: true },
  fall: { age: 41, dangerous: true, retro30: false, headache: true },
};
function RuleCol({ title, status, tone, fired, children }: { title: string; status: string; tone: Tone; fired: string[]; children?: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="text-sm font-semibold">{title}</div>
      <Step tone={tone} title={status}>{fired.length > 0 ? fired.join('; ') : children}</Step>
    </div>
  );
}
function CtHeadRulesTool() {
  const [x, setX] = useState<CtIn>(CT_BASE);
  const set = <K extends keyof CtIn>(k: K) => (v: CtIn[K]) => setX((o) => ({ ...o, [k]: v }));
  const event = x.loc || x.amnesia || x.disoriented;
  const excl = [x.age < 16 && 'age under 16', x.anticoag && 'anticoagulant or bleeding disorder', x.seizure && 'seizure', x.focal && 'focal deficit', x.unstable && 'unstable vital signs', x.pregnant && 'pregnancy', !event && 'no loss of consciousness, amnesia or disorientation', x.gcs0 < 13 && 'GCS under 13'].filter(Boolean) as string[];
  const cc = C.cchr({ gcs2h15: x.gcs2 >= 15, openDepressed: x.openDep, basal: x.basal, vomit2: x.vomits >= 2, age65: x.age >= 65, amnesia30: x.retro30, dangerous: x.dangerous });
  const nocApplies = x.gcs0 === 15 && x.loc && !x.focal;
  const no = C.noc({ headache: x.headache, vomiting: x.vomits >= 1, age60: x.age > 60, intox: x.intox, stm: x.stm, trauma: x.aboveClav, seizure: x.seizure });
  const nice1 = [x.gcs0 <= 12 && 'GCS 12 or less on arrival', x.gcs2 < 15 && 'GCS under 15 at 2 h', x.openDep && 'suspected open or depressed fracture', x.basal && 'sign of basal skull fracture', x.seizure && 'post-traumatic seizure', x.focal && 'focal deficit', x.vomits > 1 && 'more than 1 vomit'].filter(Boolean) as string[];
  const nice8 = event ? [x.age >= 65 && 'age 65 or older', x.anticoag && 'bleeding or clotting disorder', x.dangerous && 'dangerous mechanism', x.retro30 && 'retrograde amnesia over 30 min'].filter(Boolean) as string[] : [];
  const niceConsider = x.anticoag && nice1.length === 0 && nice8.length === 0;
  const child = x.age < 16;
  return (
    <Frame id="ct-head-rules" title="CT after head injury: three rules side by side" sub="One set of findings, three rules. Each rule first checks whether it applies, then names the item that fired." src={['cc-cchr2001', 'cc-noc2000', 'cc-stiell2005', 'cc-nice2023']}>
      <Chips label="Patients" onPick={(k) => setX({ ...CT_BASE, ...CT_PRESETS[k] })} items={[{ v: 'low', l: 'Low risk, 28 y' }, { v: 'elderly', l: '72 y, GCS 15' }, { v: 'drunk', l: 'Intoxicated' }, { v: 'anticoag', l: 'On apixaban' }, { v: 'fall', l: 'Fall down stairs' }]} />
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div className="min-w-0 space-y-2">
          <Slider label="Age" value={x.age} min={1} max={100} unit=" y" onChange={set('age')} />
          <Slider label="GCS on arrival" value={x.gcs0} min={3} max={15} onChange={set('gcs0')} />
          <Slider label="GCS at 2 h" value={x.gcs2} min={3} max={15} onChange={set('gcs2')} />
          <Slider label="Episodes of vomiting" value={x.vomits} min={0} max={5} onChange={set('vomits')} />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-semibold text-muted-foreground">Event and exclusions</div>
          <Item label="Loss of consciousness (witnessed)" on={x.loc} onChange={set('loc')} />
          <Item label="Amnesia" on={x.amnesia} onChange={set('amnesia')} />
          <Item label="Witnessed disorientation" on={x.disoriented} onChange={set('disoriented')} />
          <Item label="Anticoagulant or bleeding disorder" on={x.anticoag} onChange={set('anticoag')} />
          <Item label="Post-traumatic seizure" on={x.seizure} onChange={set('seizure')} />
          <Item label="Focal neurological deficit" on={x.focal} onChange={set('focal')} />
          <Item label="Unstable vital signs" on={x.unstable} onChange={set('unstable')} />
          <Item label="Pregnant" on={x.pregnant} onChange={set('pregnant')} />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-semibold text-muted-foreground">Findings</div>
          <Item label="Suspected open or depressed fracture" on={x.openDep} onChange={set('openDep')} />
          <Item label="Sign of basal skull fracture" hint="Hemotympanum, raccoon eyes, CSF leak, Battle sign" on={x.basal} onChange={set('basal')} />
          <Item label="Retrograde amnesia over 30 min" on={x.retro30} onChange={set('retro30')} />
          <Item label="Dangerous mechanism" hint="Pedestrian struck, ejection, fall from height or 5 stairs" on={x.dangerous} onChange={set('dangerous')} />
          <Item label="Headache" on={x.headache} onChange={set('headache')} />
          <Item label="Drug or alcohol intoxication" on={x.intox} onChange={set('intox')} />
          <Item label="Short-term memory deficit" on={x.stm} onChange={set('stm')} />
          <Item label="Visible trauma above the clavicles" on={x.aboveClav} onChange={set('aboveClav')} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3" aria-live="polite">
        {excl.length > 0 ? (
          <RuleCol title="Canadian CT Head Rule" tone="info" status="Rule does not apply" fired={[]}>Excluded by: {excl.join('; ')}. Use clinical judgment or NICE.</RuleCol>
        ) : (
          <RuleCol title="Canadian CT Head Rule" tone={cc.high.length ? 'stop' : cc.medium.length ? 'warn' : 'ok'} status={cc.high.length ? 'CT: high risk (neurosurgery)' : cc.medium.length ? 'CT: medium risk (brain injury on CT)' : 'No CT needed by the rule'} fired={[...cc.high, ...cc.medium]}>None of the 7 factors present.</RuleCol>
        )}
        {nocApplies ? (
          <RuleCol title="New Orleans Criteria" tone={no.ct ? 'warn' : 'ok'} status={no.ct ? 'CT indicated' : 'No CT needed by the rule'} fired={no.fired}>None of the 7 findings present.</RuleCol>
        ) : (
          <RuleCol title="New Orleans Criteria" tone="info" status="Rule does not apply" fired={[]}>Needs GCS 15, loss of consciousness and a normal neurological exam.</RuleCol>
        )}
        {child ? (
          <RuleCol title="NICE NG232" tone="info" status="Use the NICE child criteria" fired={[]}>Under 16: non-accidental injury, seizure, GCS under 14 (under 15 below 1 year), tense fontanelle, scalp swelling over 5 cm under 1 year. See the topic facts.</RuleCol>
        ) : (
          <RuleCol title="NICE NG232 (adults)" tone={nice1.length ? 'stop' : nice8.length ? 'warn' : niceConsider ? 'warn' : 'ok'} status={nice1.length ? 'CT within 1 h' : nice8.length ? 'CT within 8 h' : niceConsider ? 'Consider CT within 8 h (anticoagulant)' : 'No CT indication'} fired={nice1.length ? nice1 : nice8}>{niceConsider ? 'Anticoagulant or non-aspirin antiplatelet with no other indication.' : 'No 1 h or 8 h criterion met.'}</RuleCol>
        )}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-xs">
          <thead><tr className="text-left text-muted-foreground"><th className="py-1">Stiell 2005, GCS 15 (n = 1822)</th><th>Canadian</th><th>New Orleans</th></tr></thead>
          <tbody>
            <tr className="border-t"><td className="py-1">Sensitivity, neurosurgical intervention</td><td>100%</td><td>100%</td></tr>
            <tr className="border-t"><td className="py-1">Specificity, neurosurgical intervention</td><td>76.3%</td><td>12.1%</td></tr>
            <tr className="border-t"><td className="py-1">Specificity, clinically important brain injury</td><td>50.6%</td><td>12.7%</td></tr>
            <tr className="border-t"><td className="py-1">Patients sent to CT</td><td>52.1%</td><td>88.0%</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Dangerous mechanism thresholds differ: Canadian rule fall over 3 ft or 5 stairs; NICE fall over 1 m or 5 stairs.</p>
    </Frame>
  );
}

/* ───────────── Severe TBI targets panel */
interface TtIn { age: number; sbp: number; map: number; icp: number; paco2: number; spo2: number; temp: number; na: number; monitored: boolean }
const TT_PRESETS: Record<string, TtIn> = {
  young: { age: 24, sbp: 104, map: 76, icp: 26, paco2: 41, spo2: 96, temp: 38.4, na: 141, monitored: true },
  older: { age: 58, sbp: 118, map: 85, icp: 18, paco2: 29, spo2: 97, temp: 37.2, na: 147, monitored: true },
  child: { age: 6, sbp: 98, map: 60, icp: 23, paco2: 38, spo2: 98, temp: 37, na: 152, monitored: true },
  field: { age: 72, sbp: 96, map: 70, icp: 15, paco2: 52, spo2: 86, temp: 36.6, na: 139, monitored: false },
};
function TbiTargetsTool() {
  const [x, setX] = useState<TtIn>(TT_PRESETS.young);
  const set = <K extends keyof TtIn>(k: K) => (v: TtIn[K]) => setX((o) => ({ ...o, [k]: v }));
  const peds = x.age < 15;
  const sbpFloor = C.btfSbp(x.age);
  const icpMax = peds ? 20 : 22;
  const cppNow = C.cpp(x.map, x.icp);
  const cppLo = peds ? 40 : 60;
  const checks: { ok: boolean; label: string; fix: string; src: string }[] = [];
  if (!peds) checks.push({ ok: x.sbp >= sbpFloor, label: `SBP ${x.sbp} mmHg (floor ${sbpFloor} at age ${x.age})`, fix: 'Fluids and vasopressors to the age-based SBP floor; look for bleeding elsewhere.', src: 'BTF 2016' });
  checks.push({ ok: x.spo2 >= 90, label: `SpO2 ${x.spo2}%`, fix: 'Oxygen, airway and ventilation: hypoxia is a secondary insult (SpO2 under 90% is the classic definition).', src: 'convention' });
  checks.push({ ok: x.paco2 >= 35 && x.paco2 <= 45, label: `PaCO2 ${x.paco2} mmHg`, fix: x.paco2 < 35 ? 'Hypocapnia lowers cerebral blood flow: no prophylactic hyperventilation; mild hypocapnia 32-35 only as a Tier 2 step.' : 'Hypercapnia dilates vessels and raises ICP: adjust ventilation.', src: 'BTF 2016, SIBICC' });
  checks.push({ ok: x.temp <= 38, label: `Temperature ${x.temp.toFixed(1)} C`, fix: 'Treat fever (above 38 C) as a Tier 0 measure; no prophylactic hypothermia.', src: 'SIBICC' });
  checks.push({ ok: x.na <= (peds ? 160 : 155), label: `Sodium ${x.na} mmol/L`, fix: peds ? 'Avoid sustained Na above 160 (DVT risk) and above 170 for over 72 h.' : 'NCS: upper Na 155-160 mEq/L may be reasonable; reassess hypertonic saline.', src: peds ? 'BTF peds 2019' : 'NCS 2020' });
  if (x.monitored) {
    checks.push({ ok: x.icp < icpMax || (!peds && x.icp <= 22), label: `ICP ${x.icp} mmHg (treat ${peds ? 'at or above 20' : 'above 22'})`, fix: 'Tier 1: head up, sedation, CSF drainage by EVD, hyperosmolar bolus; consider EEG.', src: peds ? 'BTF peds 2019' : 'BTF 2016, SIBICC' });
    checks.push({ ok: peds ? cppNow >= 40 : cppNow >= 60 && cppNow <= 70, label: `CPP ${cppNow} mmHg (target ${peds ? 'at least 40; 40-50 by age' : '60-70'})`, fix: cppNow < cppLo ? 'Lower ICP and/or raise MAP.' : 'CPP above 70: avoid pushing it higher with fluids and pressors (ARDS risk).', src: peds ? 'BTF peds 2019' : 'BTF 2016' });
  }
  const off = checks.filter((c) => !c.ok);
  return (
    <Frame id="tbi-targets" title="Severe TBI: what is off target?" sub="Enter the bedside numbers. Each value is checked against the age-appropriate target, with the first fix." src={['cc-btf2016', 'cc-btf-peds2019', 'cc-sibicc2019', 'cc-ncs-edema2020']}>
      <Chips label="Patients" onPick={(k) => setX(TT_PRESETS[k])} items={[{ v: 'young', l: '24 y, ICU' }, { v: 'older', l: '58 y, overventilated' }, { v: 'child', l: '6 y' }, { v: 'field', l: '72 y, arriving' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Age" value={x.age} min={1} max={95} unit=" y" onChange={set('age')} />
        <Slider label="SBP" value={x.sbp} min={50} max={200} unit=" mmHg" onChange={set('sbp')} />
        <Slider label="MAP" value={x.map} min={30} max={140} unit=" mmHg" onChange={set('map')} />
        <Slider label="ICP" value={x.icp} min={0} max={60} unit=" mmHg" onChange={set('icp')} />
        <Slider label="PaCO2" value={x.paco2} min={20} max={70} unit=" mmHg" onChange={set('paco2')} />
        <Slider label="SpO2" value={x.spo2} min={70} max={100} unit="%" onChange={set('spo2')} />
        <Slider label="Temperature" value={x.temp} min={34} max={41} step={0.1} unit=" C" onChange={set('temp')} />
        <Slider label="Sodium" value={x.na} min={125} max={175} unit=" mmol/L" onChange={set('na')} />
        <Toggle label="ICP monitor in place" on={x.monitored} onChange={set('monitored')} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label={peds ? 'Pediatric targets' : 'SBP floor'} value={peds ? 'ICP <20' : `${sbpFloor}`} />
        <Stat label="CPP" value={x.monitored ? cppNow : '-'} tone={x.monitored && cppNow < cppLo ? RED : undefined} />
        <Stat label="Off target" value={off.length} tone={off.length ? AMBER : GREEN} />
      </div>
      <ul className="mt-3 space-y-1.5" aria-live="polite">
        {checks.map((c) => (
          <li key={c.label} className={cn('rounded-xl border p-2 text-sm', c.ok ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-rose-500/50 bg-rose-500/10')}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-medium">{c.ok ? 'On target' : 'Off target'}: {c.label}</span><span className="text-xs text-muted-foreground">{c.src}</span></div>
            {!c.ok && <div className="mt-0.5 text-xs">{c.fix}</div>}
          </li>
        ))}
      </ul>
      {peds && <p className="mt-2 text-xs text-muted-foreground">The pediatric guideline gives no SBP floor; keep blood pressure normal for age. Adult SBP floors apply from 15 years.</p>}
      <p className="mt-1 text-xs text-muted-foreground">The BTF 4th edition sets no SpO2 or glucose number; the SpO2 line uses the classic hypoxia definition.</p>
    </Frame>
  );
}

/* ───────────── Return to learn and return to sport */
const RTS_INFO = [
  { s: '1', name: 'Symptom-limited activity', act: 'Daily activities that do not worsen symptoms, such as walking.' },
  { s: '2A', name: 'Light aerobic', act: 'Stationary cycling or walking, up to about 55% of maximum heart rate.' },
  { s: '2B', name: 'Moderate aerobic', act: 'Up to about 70% of maximum heart rate; light resistance training.' },
  { s: '3', name: 'Individual sport-specific', act: 'Running, change of direction, solo drills; no head-impact risk.' },
  { s: '4', name: 'Non-contact training drills', act: 'Higher-intensity, multiplayer drills. Needs symptom resolution with exertion and medical clearance for contact risk.' },
  { s: '5', name: 'Full-contact practice', act: 'Normal training activities.' },
  { s: '6', name: 'Return to sport', act: 'Normal game play; written clearance where rules require.' },
];
const RTL_INFO = ['Daily activities, 5-15 min at a time, less screen time', 'School work outside class (homework, reading)', 'Part-time school, rest breaks', 'Full-time school'];
function ReturnToPlayTool() {
  const [step, setStep] = useState(0);
  const [rtl, setRtl] = useState(0);
  const [log, setLog] = useState<{ day: number; at: string; resp: string; to: string }[]>([]);
  const day = log.length + 1;
  const log1 = (resp: 'none' | 'mild' | 'more') => {
    let next = C.rtsNext(step, resp);
    let note = '';
    if (next === 6 && rtl < 3) { next = 5; note = ' (held: finish return to learn first)'; }
    setLog((l) => [...l, { day, at: RTS_INFO[step].s, resp: resp === 'none' ? 'no symptoms' : resp === 'mild' ? 'mild, brief rise' : 'more than mild', to: RTS_INFO[next].s + note }].slice(-12));
    setStep(next);
  };
  const reset = () => { setStep(0); setRtl(0); setLog([]); };
  return (
    <Frame id="return-to-play" title="Return to learn and return to sport" sub="Amsterdam 2022 ladders. Each day, log how the athlete tolerated the step; the ladder moves up, holds, or steps back by the consensus rules." src={['cc-amsterdam2023']}>
      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <svg viewBox="0 0 320 250" className="h-auto w-full" role="img" aria-label={`Return-to-sport ladder at step ${RTS_INFO[step].s}; return-to-learn at step ${rtl + 1}`}>
          {RTS_INFO.map((r, i) => {
            const y = 220 - i * 32;
            const on = i === step;
            return (
              <g key={r.s}>
                <rect x={10 + i * 8} y={y} width={190 - i * 8} height={26} rx={6} fill={on ? 'hsl(35 85% 55% / .55)' : i < step ? 'hsl(150 60% 40% / .25)' : 'hsl(var(--muted))'} stroke="currentColor" className="text-muted-foreground" />
                <text x={18 + i * 8} y={y + 17} fontSize={11} fill="currentColor" fontWeight={on ? 700 : 400}>{r.s}. {r.name}</text>
              </g>
            );
          })}
          <text x={10} y={14} fontSize={10} fill="currentColor" className="text-muted-foreground">Return to sport</text>
          <text x={222} y={14} fontSize={10} fill="currentColor" className="text-muted-foreground">Return to learn</text>
          {RTL_INFO.map((_, i) => {
            const y = 220 - i * 52;
            return (
              <g key={`rtl${i}`}>
                <rect x={222} y={y - 20} width={88} height={44} rx={6} fill={i === rtl ? 'hsl(215 75% 55% / .45)' : i < rtl ? 'hsl(150 60% 40% / .25)' : 'hsl(var(--muted))'} stroke="currentColor" className="text-muted-foreground" />
                <text x={230} y={y + 5} fontSize={11} fill="currentColor" fontWeight={i === rtl ? 700 : 400}>RTL {i + 1}</text>
              </g>
            );
          })}
        </svg>
        <div className="min-w-0 space-y-2">
          <Step tone="info" title={`Day ${day}: sport step ${RTS_INFO[step].s}, ${RTS_INFO[step].name}`}>{RTS_INFO[step].act}</Step>
          <div className="grid gap-1.5">
            <Button variant="outline" onClick={() => log1('none')}>No symptoms today</Button>
            <Button variant="outline" onClick={() => log1('mild')}>Mild, brief rise (2 points or less, under 1 h)</Button>
            <Button variant="outline" onClick={() => log1('more')}>More than mild worsening</Button>
          </div>
          <Step tone="info" title={`Learning: RTL ${rtl + 1}`}>{RTL_INFO[rtl]}</Step>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" onClick={() => setRtl((r) => Math.min(3, r + 1))} aria-label="Advance return to learn">Learning tolerated: next</Button>
            <Button variant="outline" onClick={() => setRtl((r) => Math.max(0, r - 1))} aria-label="Step back return to learn">Step back</Button>
            <Button variant="outline" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset</Button>
          </div>
        </div>
      </div>
      <div className="mt-3" aria-live="polite">
        {step === 6 ? <Verdict tone="ok" title="Return to sport">Minimum 6 days of progression with each step at least 24 h; return usually comes within 1 month. Symptoms beyond 4 weeks are persisting symptoms that need multidisciplinary care.</Verdict>
          : <Verdict tone="info" title="Rules in play">Steps 1-3: more than mild worsening means stop and retry the same step next day. Steps 4-6: any symptoms send the athlete back to step 3. Full return to learn comes before unrestricted return to sport.</Verdict>}
        {log.length > 0 && (
          <ol className="mt-2 max-h-40 space-y-0.5 overflow-y-auto text-xs">
            {log.map((l, i) => <li key={`${i}-${l.day}`} className="rounded bg-muted/50 px-2 py-0.5">Day {l.day}: step {l.at}, {l.resp} → step {l.to}</li>)}
          </ol>
        )}
      </div>
    </Frame>
  );
}

/* ───────────── Chronic subdural hematoma pathway */
function ChronicSdhTool() {
  return (
    <Tree id="chronic-sdh" title="Chronic subdural hematoma: managing the patient in front of you" sub="Walk the decision; each end point carries the trial evidence behind it." src={['cc-dexcsdh2020', 'cc-embolise2024', 'cc-magicmt2024', 'cc-stem2025']}
      start="sym" nodes={{
        sym: { q: 'Is the patient symptomatic (headache, confusion, gait change, weakness, falling consciousness)?', help: 'Typical patient: older adult, often on antithrombotics, minor or forgotten trauma weeks ago.', options: [{ label: 'Yes, symptoms or deficits', next: 'mass' }, { label: 'No, incidental small collection', result: { tone: 'ok', title: 'Observe with repeat imaging', body: <>Review antithrombotic need, repeat CT for growth, and return for new symptoms. STEM randomized nonsurgical patients too: embolization lowered treatment failure at 180 days (16% vs 36% overall), so ask whether embolization fits as a standalone option.</>, src: ['cc-stem2025'] } }] },
        mass: { q: 'Is there significant mass effect or a deficit that needs evacuation?', options: [{ label: 'Yes: evacuate', next: 'adj' }, { label: 'Mild symptoms, small collection', result: { tone: 'warn', title: 'Consider embolization alone or close observation', body: <>STEM included a nonsurgical stratum and showed fewer treatment failures with embolization; MAGIC-MT (mostly surgical) did not show a significant drop in recurrence (6.7% vs 9.9%). Discuss with neurosurgery and neurointervention.</>, src: ['cc-stem2025', 'cc-magicmt2024'] } }] },
        adj: { q: 'Burr-hole drainage planned. Which adjunct do you consider?', options: [
          { label: 'Dexamethasone taper', result: { tone: 'stop', title: 'Do not add dexamethasone', body: <>Dex-CSDH (748 patients, 94% operated): favorable mRS 0-3 at 6 months 83.9% vs 90.3% with placebo, and more adverse events, despite fewer repeat operations (1.7% vs 7.1%).</>, src: ['cc-dexcsdh2020'] } },
          { label: 'Middle meningeal artery embolization', result: { tone: 'ok', title: 'Reasonable adjunct to cut recurrence', body: <>EMBOLISE: reoperation for recurrence or progression at 90 days 4.1% vs 11.3% with surgery alone (RR 0.36), function noninferior; 2 disabling strokes among procedures. MAGIC-MT: 6.7% vs 9.9% (not significant) with fewer serious adverse events.</>, src: ['cc-embolise2024', 'cc-magicmt2024'] } },
          { label: 'Surgery alone', result: { tone: 'info', title: 'Standard care', body: <>Surgery alone remains standard; recurrence needing reoperation was 11.3% in the EMBOLISE control arm. Restart antithrombotics by individual bleeding and clotting risk.</>, src: ['cc-embolise2024'] } },
        ] },
      }} />
  );
}

export const TOOLS_CRITICAL: Record<string, () => ReactElement> = {
  'ichd-classifier': () => <IchdTool />,
  'red-flags': () => <RedFlagsTool />,
  'migraine-ladder': () => <LadderTool />,
  'headache-calendar': () => <CalendarTool />,
  'monro-kellie': () => <MonroKellieTool />,
  'icp-waveform': () => <IcpWaveTool />,
  'herniation': () => <HerniationTool />,
  'osmo-dose': () => <OsmoTool />,
  'gcs-four': () => <GcsFourTool />,
  'coma-localizer': () => <ComaLocalizerTool />,
  'bd-checklist': () => <BdChecklistTool />,
  'apnea-test': () => <ApneaTool />,
  'ct-head-rules': () => <CtHeadRulesTool />,
  'tbi-targets': () => <TbiTargetsTool />,
  'return-to-play': () => <ReturnToPlayTool />,
  'chronic-sdh': () => <ChronicSdhTool />,
};

