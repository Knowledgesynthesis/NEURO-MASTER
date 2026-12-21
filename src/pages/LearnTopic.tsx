import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Lightbulb } from 'lucide-react';
import { TOPIC, TOPICS } from '@/content/topics';
import { QUESTIONS } from '@/content/questions';
import { CASES } from '@/content/cases';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';
import { Card } from '@/components/ui/Card';
import { FactCard } from '@/components/ui/FactCard';
import { TopicIcon } from '@/components/ui/TopicIcon';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import NotFound from './NotFound';

export default function LearnTopic() {
  const { id = '' } = useParams();
  const t = TOPIC[id];
  const visit = useProgress((s) => s.visit);
  const solved = useProgress((s) => s.cases);
  useEffect(() => { if (t) visit(t.id); }, [t, visit]);
  if (!t) return <NotFound />;
  const qs = QUESTIONS.filter((q) => q.topic === t.id);
  const cases = CASES.filter((c) => c.topic === t.id);
  const i = TOPICS.findIndex((x) => x.id === t.id);
  const next = TOPICS[i + 1];
  const accent = `hsl(${t.hue} 65% 45%)`;
  return (
    <div className="space-y-7">
      <Link to="/learn" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All topics</Link>
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: `hsl(${t.hue} 70% 50% / .15)` }}>
          <TopicIcon name={t.icon} className="h-7 w-7" style={{ color: accent }} />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t.name}</h1>
          <p className="text-muted-foreground">{t.oneLiner}</p>
        </div>
      </div>

      <Card className="p-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold"><Lightbulb className="h-4 w-4 text-amber-500" /> The ideas to keep</h2>
        <ol className="space-y-2">
          {t.bigIdeas.map((b, n) => (
            <li key={b} className="flex gap-3 text-sm"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: accent }}>{n + 1}</span><span className="pt-0.5">{b}</span></li>
          ))}
        </ol>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Try it</h2>
        {t.tools.map((k) => <div key={k}>{TOOLS[k]?.()}</div>)}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">The rules</h2>
        <div className="grid gap-3 md:grid-cols-2">{t.facts.map((f) => <FactCard key={f.title} f={f} hue={t.hue} />)}</div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold"><AlertTriangle className="h-5 w-5 text-rose-500" /> Traps</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {t.traps.map((x) => <li key={x} className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-sm">{x}</li>)}
        </ul>
      </section>

      {qs.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Check yourself</h2>
          <Card className="p-4 sm:p-5"><QuizRunner key={t.id} questions={qs} /></Card>
        </section>
      )}

      {cases.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Cases</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {cases.map((c) => (
              <Link key={c.id} to={`/cases/${c.id}`}>
                <Card className="p-3 transition hover:shadow-md">
                  <div className="font-medium">{c.title} {solved[c.id] && <span className="text-emerald-600">✓</span>}</div>
                  <div className="line-clamp-2 text-sm text-muted-foreground">{c.setting}</div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {next ? (
        <Link to={`/learn/${next.id}`} className="flex items-center justify-end gap-2 font-medium text-primary">Next: {next.name} <ArrowRight className="h-4 w-4" /></Link>
      ) : (
        <Link to="/practice" className="flex items-center justify-end gap-2 font-medium text-primary">Next: mixed practice <ArrowRight className="h-4 w-4" /></Link>
      )}
    </div>
  );
}
