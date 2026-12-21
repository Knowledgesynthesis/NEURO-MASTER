import { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type { Question } from '@/content/types';
import { useProgress } from '@/store/progress';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { Ring } from '@/components/ui/Ring';
import { TOPIC } from '@/content/topics';
import { cn } from '@/lib/utils';

/** One question at a time; instant feedback with the reason and the source. */
export function QuizRunner({ questions, showTopic = false, onDone }: { questions: Question[]; showTopic?: boolean; onDone?: () => void }) {
  const answer = useProgress((s) => s.answer);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<Question[]>([]);
  const [run, setRun] = useState(questions);
  const done = i >= run.length;
  const q = run[i];

  const order = useMemo(() => (q ? q.choices.map((_, k) => k) : []), [q]);

  if (!run.length) return <p className="text-sm text-muted-foreground">No questions here yet.</p>;

  if (done) {
    const pct = score / run.length;
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <Ring value={pct} size={96} stroke={9} color={pct >= 0.8 ? 'rgb(16 185 129)' : pct >= 0.5 ? 'rgb(245 158 11)' : 'rgb(244 63 94)'} />
        <div className="text-lg font-semibold">{score} / {run.length} correct</div>
        <p className="max-w-sm text-sm text-muted-foreground">{pct >= 0.8 ? 'Solid. Try a case to apply it.' : 'Reread the fact cards and traps, then retry the ones you missed.'}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {missed.length > 0 && (
            <Button onClick={() => { setRun(missed); setMissed([]); setI(0); setScore(0); setPicked(null); }}>
              <RotateCcw className="h-4 w-4" /> Retry {missed.length} missed
            </Button>
          )}
          <Button variant="outline" onClick={() => { setRun(questions); setMissed([]); setI(0); setScore(0); setPicked(null); onDone?.(); }}>Start over</Button>
        </div>
      </div>
    );
  }

  const choose = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    answer(q.id, ok);
    if (ok) setScore((s) => s + 1);
    else setMissed((m) => [...m, q]);
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(i / run.length) * 100}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{i + 1}/{run.length}</span>
      </div>
      {showTopic && TOPIC[q.topic] && <div className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: `hsl(${TOPIC[q.topic].hue} 65% 45%)` }}>{TOPIC[q.topic].name}</div>}
      <p className="font-medium leading-relaxed">{q.stem}</p>
      <div className="mt-3 grid gap-2">
        {order.map((k) => {
          const isAns = k === q.answer;
          const isPicked = k === picked;
          return (
            <button
              key={k}
              type="button"
              disabled={picked !== null}
              onClick={() => choose(k)}
              className={cn(
                'flex items-center gap-2 rounded-xl border p-3 text-left text-sm transition',
                picked === null && 'hover:border-primary hover:bg-primary/5',
                picked !== null && isAns && 'border-emerald-500 bg-emerald-500/10',
                isPicked && !isAns && 'border-rose-500 bg-rose-500/10',
              )}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">{String.fromCharCode(65 + k)}</span>
              <span className="min-w-0 flex-1">{q.choices[k]}</span>
              {picked !== null && isAns && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
              {isPicked && !isAns && <XCircle className="h-5 w-5 text-rose-500" />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="fade-in mt-3 rounded-xl bg-muted/60 p-3 text-sm">
          <span className="font-semibold">{picked === q.answer ? 'Correct. ' : 'Not quite. '}</span>
          {q.why} <Cite ids={q.src} />
          <div className="mt-3 flex justify-end">
            <Button onClick={() => { setI(i + 1); setPicked(null); }}>{i + 1 === run.length ? 'See score' : 'Next'}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
