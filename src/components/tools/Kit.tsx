import { useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';
import { Frame } from './Frame';

/* ───────────── Sorter: put each item in its bucket, with feedback */
export interface SortItem { text: string; bucket: string; why: string }
export function Sorter({ id, title, sub, src, buckets, items }: {
  id: string; title: string; sub?: string; src?: string[];
  buckets: { id: string; label: string; hue: number; hint?: string }[]; items: SortItem[];
}) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const done = i >= items.length;
  const it = items[i];
  const B = Object.fromEntries(buckets.map((b) => [b.id, b]));
  const choose = (b: string) => { if (pick) return; setPick(b); if (b === it.bucket) setScore((s) => s + 1); };
  return (
    <Frame id={id} title={title} sub={sub} src={src}>
      {done ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <div className="text-lg font-semibold">{score} / {items.length} sorted right</div>
          <Button variant="outline" onClick={() => { setI(0); setPick(null); setScore(0); }}><RotateCcw className="h-4 w-4" /> Again</Button>
        </div>
      ) : (
        <>
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground"><span>Item {i + 1} of {items.length}</span><span>{score} right</span></div>
          <div className="rounded-xl border-2 border-dashed p-3 font-medium">{it.text}</div>
          <div className={cn('mt-3 grid gap-2', buckets.length > 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3')}>
            {buckets.map((b) => {
              const right = pick && b.id === it.bucket;
              const wrong = pick === b.id && b.id !== it.bucket;
              return (
                <button key={b.id} type="button" disabled={!!pick} onClick={() => choose(b.id)}
                  className={cn('rounded-xl border p-2 text-left text-sm transition', !pick && 'hover:shadow', right && 'ring-2 ring-emerald-500', wrong && 'ring-2 ring-rose-500 opacity-80')}
                  style={{ background: `hsl(${b.hue} 70% 50% / .12)`, borderColor: `hsl(${b.hue} 60% 50% / .5)` }}>
                  <span className="font-semibold">{b.label}</span>
                  {b.hint && <span className="block text-xs text-muted-foreground">{b.hint}</span>}
                </button>
              );
            })}
          </div>
          {pick && (
            <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm">
              <span className="font-semibold">{pick === it.bucket ? 'Right: ' : `It's ${B[it.bucket].label}: `}</span>{it.why}
              <div className="mt-2 flex justify-end"><Button onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 === items.length ? 'Score' : 'Next'}</Button></div>
            </div>
          )}
        </>
      )}
    </Frame>
  );
}

/* ───────────── Decision tree: answer questions, get a reasoned result */
export type Tone = 'ok' | 'warn' | 'stop' | 'info';
export interface TreeNode { q: string; help?: string; options: { label: string; next?: string; result?: TreeResult }[] }
export interface TreeResult { tone: Tone; title: string; body: ReactNode; src?: string[] }
const toneCls: Record<Tone, string> = {
  ok: 'border-emerald-500/50 bg-emerald-500/10',
  warn: 'border-amber-500/50 bg-amber-500/10',
  stop: 'border-rose-500/50 bg-rose-500/10',
  info: 'border-sky-500/50 bg-sky-500/10',
};
export function Tree({ id, title, sub, src, start, nodes }: { id: string; title: string; sub?: string; src?: string[]; start: string; nodes: Record<string, TreeNode> }) {
  const [path, setPath] = useState<{ node: string; choice: number }[]>([]);
  const cur = useMemo(() => {
    let n = start;
    let result: TreeResult | undefined;
    for (const p of path) {
      const o = nodes[n].options[p.choice];
      if (o.result) { result = o.result; break; }
      n = o.next!;
    }
    return { n, result };
  }, [path, nodes, start]);
  const node = nodes[cur.n];
  return (
    <Frame id={id} title={title} sub={sub} src={src}>
      {path.length > 0 && (
        <ol className="mb-3 space-y-1 text-sm">
          {path.map((p, k) => (
            <li key={k} className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-muted-foreground">{nodes[p.node].q}</span>
              <button type="button" onClick={() => setPath(path.slice(0, k))} className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold hover:bg-muted/70" title="Change this answer">{nodes[p.node].options[p.choice].label}</button>
            </li>
          ))}
        </ol>
      )}
      {cur.result ? (
        <div className={cn('fade-in rounded-xl border p-3', toneCls[cur.result.tone])} aria-live="polite">
          <div className="font-semibold">{cur.result.title}</div>
          <div className="mt-1 text-sm">{cur.result.body}</div>
          <Cite ids={cur.result.src} className="mt-2" />
          <div className="mt-3"><Button variant="outline" onClick={() => setPath([])}><RotateCcw className="h-4 w-4" /> Start over</Button></div>
        </div>
      ) : (
        <div className="fade-in">
          <div className="font-medium">{node.q}</div>
          {node.help && <div className="mt-0.5 text-sm text-muted-foreground">{node.help}</div>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {node.options.map((o, k) => (
              <button key={o.label} type="button" onClick={() => setPath([...path, { node: cur.n, choice: k }])} className="rounded-xl border p-2.5 text-left text-sm transition hover:border-primary hover:bg-primary/5">{o.label}</button>
            ))}
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ───────────── Order: tap the steps in the right order */
export function Order({ id, title, sub, src, steps, seed = 7 }: { id: string; title: string; sub?: string; src?: string[]; steps: { label: string; detail: string }[]; seed?: number }) {
  const shuffled = useMemo(() => {
    const idx = steps.map((_, k) => k);
    let s = seed;
    for (let i = idx.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx;
  }, [steps, seed]);
  const [placed, setPlaced] = useState<number[]>([]);
  const [miss, setMiss] = useState<number | null>(null);
  const [errors, setErrors] = useState(0);
  const tap = (k: number) => {
    if (k === placed.length) { setPlaced([...placed, k]); setMiss(null); }
    else { setMiss(k); setErrors((e) => e + 1); }
  };
  const done = placed.length === steps.length;
  return (
    <Frame id={id} title={title} sub={sub} src={src}>
      <ol className="space-y-1.5">
        {placed.map((k) => (
          <li key={k} className="fade-in flex gap-2 rounded-xl bg-emerald-500/10 p-2 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">{k + 1}</span>
            <span><b>{steps[k].label}.</b> <span className="text-muted-foreground">{steps[k].detail}</span></span>
          </li>
        ))}
      </ol>
      {!done ? (
        <>
          <div className="mb-2 mt-3 text-sm text-muted-foreground">Tap step {placed.length + 1}:</div>
          <div className="flex flex-wrap gap-2">
            {shuffled.filter((k) => !placed.includes(k)).map((k) => (
              <button key={k} type="button" onClick={() => tap(k)} className={cn('rounded-xl border px-3 py-1.5 text-sm transition hover:border-primary', miss === k && 'animate-[shake_.3s] border-rose-500 bg-rose-500/10')}>{steps[k].label}</button>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-1 font-semibold">{errors === 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-amber-500" />} Done with {errors} wrong tap{errors === 1 ? '' : 's'}.</span>
          <Button variant="outline" onClick={() => { setPlaced([]); setErrors(0); setMiss(null); }}><RotateCcw className="h-4 w-4" /> Again</Button>
        </div>
      )}
    </Frame>
  );
}
