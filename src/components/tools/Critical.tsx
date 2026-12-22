/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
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

/*__COMA__*/
export const TOOLS_CRITICAL: Record<string, () => ReactElement> = {
  'ichd-classifier': () => <IchdTool />,
  'red-flags': () => <RedFlagsTool />,
  'migraine-ladder': () => <LadderTool />,
  'headache-calendar': () => <CalendarTool />,
  'monro-kellie': () => <MonroKellieTool />,
  'icp-waveform': () => <IcpWaveTool />,
  'herniation': () => <HerniationTool />,
  'osmo-dose': () => <OsmoTool />,
};

