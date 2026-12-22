import { QUESTIONS } from '@/content/questions';
import { CASES } from '@/content/cases';

interface P { answers: Record<string, boolean>; cases: Record<string, boolean>; visited: Record<string, boolean> }

/** 0–1 for a topic: page opened 10%, questions right 60%, cases solved 30%. */
export function topicMastery(id: string, p: P) {
  const qs = QUESTIONS.filter((q) => q.topic === id);
  const cs = CASES.filter((c) => c.topic === id);
  const q = qs.length ? qs.filter((x) => p.answers[x.id]).length / qs.length : 0;
  const c = cs.length ? cs.filter((x) => p.cases[x.id]).length / cs.length : q;
  return (p.visited[id] ? 0.1 : 0) + q * 0.6 + c * 0.3;
}
