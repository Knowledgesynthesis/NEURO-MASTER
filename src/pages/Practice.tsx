import { useMemo, useState } from 'react';
import { QUESTIONS } from '@/content/questions';
import { TOPICS } from '@/content/topics';
import { useProgress } from '@/store/progress';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export default function Practice() {
  const answers = useProgress((s) => s.answers);
  const [pick, setPick] = useState<string[]>([]);
  const [mode, setMode] = useState<'all' | 'missed' | 'new'>('all');
  const [n, setN] = useState(10);
  const [run, setRun] = useState(0);

  const pool = useMemo(() => {
    let q = QUESTIONS.filter((x) => !pick.length || pick.includes(x.topic));
    if (mode === 'missed') q = q.filter((x) => answers[x.id] === false);
    if (mode === 'new') q = q.filter((x) => answers[x.id] === undefined);
    return q;
  }, [pick, mode, answers]);
  const [set, setSet] = useState<typeof QUESTIONS | null>(null);

  if (set) {
    return (
      <div className="mx-auto max-w-2xl">
        <button className="mb-3 text-sm text-muted-foreground hover:text-foreground" onClick={() => setSet(null)}>← Change settings</button>
        <Card className="p-4 sm:p-6"><QuizRunner key={run} questions={set} showTopic onDone={() => setSet(null)} /></Card>
      </div>
    );
  }

  const missed = QUESTIONS.filter((x) => answers[x.id] === false).length;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Practice</h1>
        <p className="text-muted-foreground">Mixed questions across all eighteen topics, with the reason and source after each answer. Retry what you missed until it sticks.</p>
      </div>
      <div>
        <div className="mb-2 text-sm font-semibold">Topics <span className="font-normal text-muted-foreground">(none selected = all)</span></div>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => { const id = t.id;
            const on = pick.includes(id);
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => setPick(on ? pick.filter((x) => x !== id) : [...pick, id])} className={cn('rounded-full border px-3 py-1 text-sm transition', on ? 'text-white' : 'hover:bg-muted')} style={on ? { background: `hsl(${t.hue} 70% 45%)`, borderColor: 'transparent' } : undefined}>
                {t.short}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {([['all', 'All'], ['new', 'Not yet answered'], ['missed', `Missed (${missed})`]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={cn('rounded-xl border px-3 py-1.5 text-sm', mode === k ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{l}</button>
        ))}
      </div>
      <label className="flex items-center gap-3 text-sm">
        Questions
        <input type="range" min={5} max={Math.max(5, Math.min(30, pool.length))} value={Math.min(n, Math.max(5, pool.length))} onChange={(e) => setN(Number(e.target.value))} aria-label="Number of questions" />
        <b className="tabular-nums">{Math.min(n, pool.length)}</b>
      </label>
      <Button disabled={!pool.length} onClick={() => { setSet(shuffle(pool).slice(0, n)); setRun((r) => r + 1); }}>
        {pool.length ? `Start ${Math.min(n, pool.length)} questions` : 'Nothing in this filter'}
      </Button>
    </div>
  );
}
