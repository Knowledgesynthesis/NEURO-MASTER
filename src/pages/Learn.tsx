import { Link } from 'react-router-dom';
import { PILLARS, PILLAR_ORDER, TOPICS } from '@/content/topics';
import type { Pillar } from '@/content/types';
import { useProgress } from '@/store/progress';
import { topicMastery } from '@/lib/mastery';
import { Card } from '@/components/ui/Card';
import { Ring } from '@/components/ui/Ring';
import { TopicIcon } from '@/components/ui/TopicIcon';

const ORDER: Pillar[] = PILLAR_ORDER;

export default function Learn() {
  const p = useProgress();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Learn</h1>
        <p className="text-muted-foreground">Eighteen topics. Each has the ideas to keep, tools to play with, the rules with sources, the classic traps, and questions.</p>
      </div>
      {ORDER.map((pid) => (
        <section key={pid}>
          <h2 className="mb-2 font-semibold" style={{ color: `hsl(${PILLARS[pid].hue} 60% 42%)` }}>{PILLARS[pid].name}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.filter((t) => t.pillar === pid).map((t) => {
              const v = topicMastery(t.id, p);
              return (
                <Link key={t.id} to={`/learn/${t.id}`}>
                  <Card className="flex h-full gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `hsl(${t.hue} 70% 50% / .15)` }}><TopicIcon name={t.icon} className="h-5 w-5" style={{ color: `hsl(${t.hue} 65% 40%)` }} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{t.name}</span>
                      <span className="block text-sm text-muted-foreground">{t.oneLiner}</span>
                    </span>
                    <Ring value={v} size={38} stroke={4} color={`hsl(${t.hue} 65% 45%)`} label={`${Math.round(v * 100)}%`} />
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
