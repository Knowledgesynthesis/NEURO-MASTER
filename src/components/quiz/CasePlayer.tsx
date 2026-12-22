import { useState } from 'react';
import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import type { CaseFile } from '@/content/types';
import { useProgress } from '@/store/progress';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { cn } from '@/lib/utils';

/** Branching case: wrong choices explain themselves and you try again; the right one unlocks the next step. */
export function CasePlayer({ c }: { c: CaseFile }) {
  const finish = useProgress((s) => s.finishCase);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [solved, setSolved] = useState(false);
  const [firstTry, setFirstTry] = useState(0);
  const done = step >= c.steps.length;

  if (done) {
    return (
      <div className="fade-in rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
        <div className="flex items-center gap-2 font-semibold"><Lightbulb className="h-5 w-5 text-amber-500" /> Takeaway</div>
        <p className="mt-1">{c.takeaway}</p>
        <p className="mt-2 text-sm text-muted-foreground">Right on the first try: {firstTry} of {c.steps.length} steps.</p>
        <Cite ids={c.src} className="mt-2" />
        <div className="mt-3"><Button variant="outline" onClick={() => { setStep(0); setTried([]); setSolved(false); setFirstTry(0); }}>Play again</Button></div>
      </div>
    );
  }

  const s = c.steps[step];
  const pick = (k: number) => {
    if (solved || tried.includes(k)) return;
    const nt = [...tried, k];
    setTried(nt);
    if (s.choices[k].correct) {
      setSolved(true);
      if (nt.length === 1) setFirstTry((f) => f + 1);
    }
  };
  const next = () => {
    const n = step + 1;
    setStep(n);
    setTried([]);
    setSolved(false);
    if (n >= c.steps.length) finish(c.id);
  };

  return (
    <div>
      <div className="mb-4 flex gap-1.5" aria-label={`Step ${step + 1} of ${c.steps.length}`}>
        {c.steps.map((_, k) => (
          <span key={k} className={cn('h-1.5 flex-1 rounded-full', k < step ? 'bg-emerald-500' : k === step ? 'bg-primary' : 'bg-muted')} />
        ))}
      </div>
      <p className="font-medium leading-relaxed">{s.prompt}</p>
      {s.data && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {s.data.map((d) => (
            <div key={d.label} className={cn('rounded-xl border p-2', d.flag === 'high' && 'border-rose-500/50 bg-rose-500/5', d.flag === 'low' && 'border-sky-500/50 bg-sky-500/5')}>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{d.label}</div>
              <div className="font-semibold tabular-nums">{d.value} {d.flag === 'high' ? '↑' : d.flag === 'low' ? '↓' : ''}</div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-2">
        {s.choices.map((ch, k) => {
          const was = tried.includes(k);
          return (
            <div key={k}>
              <button
                type="button"
                onClick={() => pick(k)}
                disabled={solved || was}
                className={cn('flex w-full items-center gap-2 rounded-xl border p-3 text-left text-sm transition', !solved && !was && 'hover:border-primary hover:bg-primary/5', was && ch.correct && 'border-emerald-500 bg-emerald-500/10', was && !ch.correct && 'border-rose-500/60 bg-rose-500/5 opacity-80')}
              >
                <span className="min-w-0 flex-1">{ch.text}</span>
                {was && (ch.correct ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <XCircle className="h-5 w-5 text-rose-500" />)}
              </button>
              {was && <p className={cn('fade-in mt-1 px-3 text-sm', ch.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>{ch.feedback}</p>}
            </div>
          );
        })}
      </div>
      {solved && (
        <div className="mt-4 flex justify-end">
          <Button onClick={next}>{step + 1 === c.steps.length ? 'Finish case' : 'Next step'}</Button>
        </div>
      )}
    </div>
  );
}
